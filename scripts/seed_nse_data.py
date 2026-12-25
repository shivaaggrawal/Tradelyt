"""
Seed NSE historical 1d and 1m OHLCV candles into Supabase PostgreSQL.

Decoupled from the Next.js frontend and database schema so the data provider
(currently yfinance) can be swapped later (e.g. ICICIdirect Breeze API)
without modifying the frontend or DB schema.

Usage:
  1. Ensure .env.local contains NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
  2. pip install -r scripts/requirements.txt
  3. python scripts/seed_nse_data.py
"""

from __future__ import annotations

import os
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import pandas as pd
import yfinance as yf
from dotenv import load_dotenv
from supabase import Client, create_client

IST = ZoneInfo("Asia/Kolkata")

# Popular NSE symbols (~16 symbols for MVP, comfortably within Supabase 500 MB free tier)
NSE_STOCKS: list[dict[str, str]] = [
    {"symbol": "^NSEI", "name": "NIFTY 50 Index", "exchange": "NSE"},
    {"symbol": "RELIANCE.NS", "name": "Reliance Industries Ltd", "exchange": "NSE"},
    {"symbol": "TCS.NS", "name": "Tata Consultancy Services Ltd", "exchange": "NSE"},
    {"symbol": "HDFCBANK.NS", "name": "HDFC Bank Ltd", "exchange": "NSE"},
    {"symbol": "INFY.NS", "name": "Infosys Ltd", "exchange": "NSE"},
    {"symbol": "ICICIBANK.NS", "name": "ICICI Bank Ltd", "exchange": "NSE"},
    {"symbol": "SBIN.NS", "name": "State Bank of India", "exchange": "NSE"},
    {"symbol": "BHARTIARTL.NS", "name": "Bharti Airtel Ltd", "exchange": "NSE"},
    {"symbol": "ITC.NS", "name": "ITC Ltd", "exchange": "NSE"},
    {"symbol": "LT.NS", "name": "Larsen & Toubro Ltd", "exchange": "NSE"},
    {"symbol": "KOTAKBANK.NS", "name": "Kotak Mahindra Bank Ltd", "exchange": "NSE"},
    {"symbol": "AXISBANK.NS", "name": "Axis Bank Ltd", "exchange": "NSE"},
    {"symbol": "HINDUNILVR.NS", "name": "Hindustan Unilever Ltd", "exchange": "NSE"},
    {"symbol": "BAJFINANCE.NS", "name": "Bajaj Finance Ltd", "exchange": "NSE"},
    {"symbol": "MARUTI.NS", "name": "Maruti Suzuki India Ltd", "exchange": "NSE"},
    {"symbol": "SUNPHARMA.NS", "name": "Sun Pharmaceutical Industries Ltd", "exchange": "NSE"},
]

BATCH_SIZE = 500


def load_supabase_client() -> Client:
    project_root = Path(__file__).resolve().parent.parent
    load_dotenv(project_root / ".env.local")
    load_dotenv(project_root / ".env")

    url = os.getenv("NEXT_PUBLIC_SUPABASE_URL")
    service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

    if not url or not service_key:
        print(
            "ERROR: Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local",
            file=sys.stderr,
        )
        sys.exit(1)

    return create_client(url, service_key)


def normalize_dataframe(df: pd.DataFrame, symbol: str, timeframe: str) -> list[dict[str, Any]]:
    if df is None or df.empty:
        return []

    # Flatten MultiIndex columns if yfinance returns them
    if isinstance(df.columns, pd.MultiIndex):
        df = df.copy()
        df.columns = [col[0] for col in df.columns]

    df = df.dropna(subset=["Open", "High", "Low", "Close"]).copy()
    if df.empty:
        return []

    # Ensure index is timezone-aware UTC before converting to IST
    idx = pd.to_datetime(df.index)
    if idx.tz is None:
        idx = idx.tz_localize("UTC")
    else:
        idx = idx.tz_convert("UTC")

    records: list[dict[str, Any]] = []
    seen_ts: set[int] = set()

    for ts_utc, (_, row) in zip(idx, df.iterrows()):
        unix_ts = int(ts_utc.timestamp())
        if unix_ts in seen_ts:
            continue
        seen_ts.add(unix_ts)

        ist_dt = ts_utc.astimezone(IST)
        trading_date = ist_dt.strftime("%Y-%m-%d")

        vol_raw = row.get("Volume", 0)
        volume = 0 if pd.isna(vol_raw) else max(0, int(vol_raw))

        records.append(
            {
                "symbol": symbol,
                "timeframe": timeframe,
                "timestamp": unix_ts,
                "trading_date": trading_date,
                "open": round(float(row["Open"]), 2),
                "high": round(float(row["High"]), 2),
                "low": round(float(row["Low"]), 2),
                "close": round(float(row["Close"]), 2),
                "volume": volume,
            }
        )

    return records


def fetch_daily_candles(symbol: str, years: int = 2) -> list[dict[str, Any]]:
    end = datetime.now(IST)
    start = end - timedelta(days=365 * years)
    df = yf.download(
        symbol,
        start=start.strftime("%Y-%m-%d"),
        end=(end + timedelta(days=1)).strftime("%Y-%m-%d"),
        interval="1d",
        progress=False,
        auto_adjust=False,
    )
    return normalize_dataframe(df, symbol, "1d")


def fetch_intraday_1m_candles(symbol: str, total_days: int = 28) -> list[dict[str, Any]]:
    """
    yfinance restricts 1m data to ~7-8 days per request and ~30 days max lookback.
    Fetch in 7-day chunks and merge.
    """
    now_ist = datetime.now(IST)
    all_records: dict[int, dict[str, Any]] = {}

    chunk_days = 7
    cursor_end = now_ist + timedelta(days=1)
    earliest = now_ist - timedelta(days=total_days)

    while cursor_end > earliest:
        cursor_start = max(earliest, cursor_end - timedelta(days=chunk_days))
        try:
            df = yf.download(
                symbol,
                start=cursor_start.strftime("%Y-%m-%d"),
                end=cursor_end.strftime("%Y-%m-%d"),
                interval="1m",
                progress=False,
                auto_adjust=False,
            )
            for rec in normalize_dataframe(df, symbol, "1m"):
                all_records[rec["timestamp"]] = rec
        except Exception as exc:
            print(f"  [warn] 1m chunk {cursor_start.date()}..{cursor_end.date()} failed for {symbol}: {exc}")

        cursor_end = cursor_start
        time.sleep(0.35)

    return sorted(all_records.values(), key=lambda r: r["timestamp"])


def batch_upsert_candles(supabase: Client, records: list[dict[str, Any]]) -> int:
    total = 0
    for i in range(0, len(records), BATCH_SIZE):
        chunk = records[i : i + BATCH_SIZE]
        supabase.table("candles").upsert(
            chunk,
            on_conflict="symbol,timeframe,timestamp",
        ).execute()
        total += len(chunk)
    return total


def main() -> None:
    supabase = load_supabase_client()

    print(f"Upserting {len(NSE_STOCKS)} NSE stocks...")
    supabase.table("stocks").upsert(NSE_STOCKS, on_conflict="symbol").execute()

    for stock in NSE_STOCKS:
        symbol = stock["symbol"]
        print(f"\n[{symbol}] Fetching 1d & 1m candles...")

        daily_records = fetch_daily_candles(symbol, years=2)
        if daily_records:
            inserted_1d = batch_upsert_candles(supabase, daily_records)
            print(f"  -> Upserted {inserted_1d} daily (1d) candles")
        else:
            print("  -> No 1d candles returned")

        intraday_records = fetch_intraday_1m_candles(symbol, total_days=28)
        if intraday_records:
            inserted_1m = batch_upsert_candles(supabase, intraday_records)
            print(f"  -> Upserted {inserted_1m} intraday (1m) candles")
        else:
            print("  -> No 1m candles returned")

    print("\nSeeding complete!")


if __name__ == "__main__":
    main()
