import { NextRequest, NextResponse } from "next/server";
import { getSupabasePublic } from "@/lib/supabase";
import {
  TIMELINE_OPTIONS,
  TIMELINE_TIMEFRAME_MAP,
  type Candle,
  type Timeframe,
  type TimelineRange,
} from "@/types/market";

const VALID_TIMEFRAMES = new Set<Timeframe>(["1m", "5m", "1d"]);
const VALID_RANGES = new Set<TimelineRange>(TIMELINE_OPTIONS);
const PAGE_SIZE = 1000;

interface CandleRow {
  timestamp: number | string;
  trading_date: string;
  open: number | string;
  high: number | string;
  low: number | string;
  close: number | string;
  volume: number | string | null;
}

function subtractRange(latestDateStr: string, range: TimelineRange): string | null {
  const [y, m, d] = latestDateStr.split("-").map(Number);
  if (!y || !m || !d) return null;

  const date = new Date(Date.UTC(y, m - 1, d));
  switch (range) {
    case "1W":
      date.setUTCDate(date.getUTCDate() - 6);
      break;
    case "1M":
      date.setUTCDate(date.getUTCDate() - 29);
      break;
    case "3M":
      date.setUTCMonth(date.getUTCMonth() - 3);
      break;
    case "6M":
      date.setUTCMonth(date.getUTCMonth() - 6);
      break;
    case "1Y":
      date.setUTCFullYear(date.getUTCFullYear() - 1);
      break;
    default:
      return null;
  }

  return date.toISOString().slice(0, 10);
}

async function fetchAllCandleRows(
  buildPage: (
    from: number,
    to: number
  ) => PromiseLike<{ data: CandleRow[] | null; error: { message: string } | null }>
): Promise<CandleRow[]> {
  const rows: CandleRow[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await buildPage(from, from + PAGE_SIZE - 1);
    if (error) {
      throw new Error(`Failed to fetch candles: ${error.message}`);
    }
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return rows;
}

function mapRowsToCandles(rows: CandleRow[]): Candle[] {
  return rows.map((row) => ({
    time: Number(row.timestamp),
    open: Number(row.open),
    high: Number(row.high),
    low: Number(row.low),
    close: Number(row.close),
    volume: Number(row.volume ?? 0),
    trading_date: row.trading_date,
  }));
}

const IST_OFFSET_SEC = 5.5 * 3600; // UTC+05:30 (India has no DST)
const NSE_OPEN_SEC_OF_DAY = 9 * 3600 + 15 * 60; // 09:15 IST
const BUCKET_30M_SEC = 30 * 60; // 1800 seconds

/**
 * Aggregates ascending 1m candles into 30-minute OHLCV candles anchored to
 * NSE market open (09:15, 09:45, ..., 11:45, 12:15, ..., 15:15 IST).
 */
function aggregateCandlesTo30m(candles: Candle[]): Candle[] {
  if (candles.length === 0) return [];

  const buckets = new Map<number, Candle>();
  for (const c of candles) {
    const istSec = c.time + IST_OFFSET_SEC;
    const secOfDay = ((istSec % 86400) + 86400) % 86400;
    const bucketIndex = Math.floor((secOfDay - NSE_OPEN_SEC_OF_DAY) / BUCKET_30M_SEC);
    const bucketStartSecOfDay = NSE_OPEN_SEC_OF_DAY + bucketIndex * BUCKET_30M_SEC;
    const bucketStartTs = istSec - secOfDay + bucketStartSecOfDay - IST_OFFSET_SEC;

    const existing = buckets.get(bucketStartTs);
    if (!existing) {
      buckets.set(bucketStartTs, {
        time: bucketStartTs,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
        trading_date: c.trading_date,
      });
    } else {
      if (c.high > existing.high) existing.high = c.high;
      if (c.low < existing.low) existing.low = c.low;
      existing.close = c.close;
      existing.volume += c.volume;
    }
  }

  return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const symbol = searchParams.get("symbol")?.trim();
    const rangeParam = searchParams.get("range")?.trim()?.toUpperCase() as
      | TimelineRange
      | undefined;
    const dateParam = searchParams.get("date")?.trim();

    if (!symbol) {
      return NextResponse.json(
        { error: "Missing 'symbol' query parameter." },
        { status: 400 }
      );
    }

    const supabase = getSupabasePublic();

    // New timeline range mode: 1D / 1W / 1M (1m candles), 3M / 6M / 1Y / MAX (1d candles)
    if (rangeParam) {
      if (!VALID_RANGES.has(rangeParam)) {
        return NextResponse.json(
          {
            error: `Invalid 'range'. Expected one of: ${TIMELINE_OPTIONS.join(", ")}.`,
          },
          { status: 400 }
        );
      }

      const timeframe = TIMELINE_TIMEFRAME_MAP[rangeParam];

      // Find the latest available trading_date for this symbol & timeframe
      const { data: latestRow, error: latestError } = await supabase
        .from("candles")
        .select("trading_date")
        .eq("symbol", symbol)
        .eq("timeframe", timeframe)
        .order("trading_date", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latestError) {
        return NextResponse.json(
          { error: `Failed to resolve latest date: ${latestError.message}` },
          { status: 500 }
        );
      }

      const latestDate: string | null = latestRow?.trading_date ?? null;

      if (!latestDate) {
        return NextResponse.json({
          candles: [],
          timeframe,
          range: rangeParam,
          resolvedDate: null,
          latestDate: null,
        });
      }

      if (rangeParam === "1D") {
        const resolvedDate = dateParam || latestDate;
        const rows = await fetchAllCandleRows((from, to) =>
          supabase
            .from("candles")
            .select("timestamp, trading_date, open, high, low, close, volume")
            .eq("symbol", symbol)
            .eq("timeframe", "1m")
            .eq("trading_date", resolvedDate)
            .order("timestamp", { ascending: true })
            .range(from, to)
        );

        return NextResponse.json(
          {
            candles: mapRowsToCandles(rows),
            timeframe,
            range: rangeParam,
            resolvedDate,
            latestDate,
          },
          {
            headers: {
              "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
            },
          }
        );
      }

      const startDate = rangeParam === "MAX" ? null : subtractRange(latestDate, rangeParam);

      const rows = await fetchAllCandleRows((from, to) => {
        let query = supabase
          .from("candles")
          .select("timestamp, trading_date, open, high, low, close, volume")
          .eq("symbol", symbol)
          .eq("timeframe", timeframe)
          .order("timestamp", { ascending: true });

        if (startDate) {
          query = query.gte("trading_date", startDate).lte("trading_date", latestDate);
        }

        return query.range(from, to);
      });

      const mappedCandles = mapRowsToCandles(rows);
      const resultCandles =
        rangeParam === "1M" ? aggregateCandlesTo30m(mappedCandles) : mappedCandles;

      return NextResponse.json(
        {
          candles: resultCandles,
          timeframe,
          range: rangeParam,
          resolvedDate: latestDate,
          latestDate,
        },
        {
          headers: {
            "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
          },
        }
      );
    }

    // Legacy timeframe mode (backwards compatible)
    const timeframeParam = (searchParams.get("timeframe")?.trim() ?? "1m") as Timeframe;
    if (!VALID_TIMEFRAMES.has(timeframeParam)) {
      return NextResponse.json(
        { error: "Invalid 'timeframe'. Expected '1m', '5m', or '1d'." },
        { status: 400 }
      );
    }

    if (timeframeParam !== "1d" && !dateParam) {
      return NextResponse.json(
        { error: "Missing 'date' query parameter (YYYY-MM-DD) for intraday timeframe." },
        { status: 400 }
      );
    }

    const rows = await fetchAllCandleRows((from, to) => {
      let query = supabase
        .from("candles")
        .select("timestamp, trading_date, open, high, low, close, volume")
        .eq("symbol", symbol)
        .eq("timeframe", timeframeParam)
        .order("timestamp", { ascending: true });

      if (timeframeParam !== "1d" && dateParam) {
        query = query.eq("trading_date", dateParam);
      }

      return query.range(from, to);
    });

    return NextResponse.json({
      candles: mapRowsToCandles(rows),
      timeframe: timeframeParam,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
