import { NextRequest, NextResponse } from "next/server";
import { getSupabasePublic } from "@/lib/supabase";
import type { Candle, Timeframe } from "@/types/market";

const VALID_TIMEFRAMES = new Set<Timeframe>(["1m", "5m", "1d"]);

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const symbol = searchParams.get("symbol")?.trim();
    const timeframeParam = (searchParams.get("timeframe")?.trim() ?? "1m") as Timeframe;
    const date = searchParams.get("date")?.trim();

    if (!symbol) {
      return NextResponse.json({ error: "Missing 'symbol' query parameter." }, { status: 400 });
    }

    if (!VALID_TIMEFRAMES.has(timeframeParam)) {
      return NextResponse.json(
        { error: "Invalid 'timeframe'. Expected '1m', '5m', or '1d'." },
        { status: 400 }
      );
    }

    if (timeframeParam !== "1d" && !date) {
      return NextResponse.json(
        { error: "Missing 'date' query parameter (YYYY-MM-DD) for intraday timeframe." },
        { status: 400 }
      );
    }

    const supabase = getSupabasePublic();
    let query = supabase
      .from("candles")
      .select("timestamp, trading_date, open, high, low, close, volume")
      .eq("symbol", symbol)
      .eq("timeframe", timeframeParam)
      .order("timestamp", { ascending: true });

    if (timeframeParam !== "1d" && date) {
      query = query.eq("trading_date", date);
    } else {
      query = query.limit(2000);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json(
        { error: `Failed to fetch candles: ${error.message}` },
        { status: 500 }
      );
    }

    const candles: Candle[] = (data ?? []).map((row) => ({
      time: Number(row.timestamp),
      open: Number(row.open),
      high: Number(row.high),
      low: Number(row.low),
      close: Number(row.close),
      volume: Number(row.volume ?? 0),
      trading_date: row.trading_date,
    }));

    return NextResponse.json({ candles });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
