import { NextResponse } from "next/server";
import { getSupabasePublic } from "@/lib/supabase";

export async function GET() {
  try {
    const supabase = getSupabasePublic();

    const { data: stocks, error: stocksError } = await supabase
      .from("stocks")
      .select("symbol, name, exchange")
      .order("symbol", { ascending: true });

    if (stocksError) {
      return NextResponse.json(
        { error: `Failed to fetch stocks: ${stocksError.message}` },
        { status: 500 }
      );
    }

    let tradingDates: string[] = [];

    const { data: rpcDates, error: rpcError } = await supabase.rpc(
      "get_available_trading_dates"
    );

    if (!rpcError && Array.isArray(rpcDates)) {
      tradingDates = rpcDates
        .map((row: { trading_date: string }) => row.trading_date)
        .filter(Boolean);
    } else {
      // Fallback if RPC is not yet installed
      const { data: dateRows, error: dateError } = await supabase
        .from("candles")
        .select("trading_date")
        .eq("timeframe", "1m")
        .order("trading_date", { ascending: false })
        .limit(10000);

      if (!dateError && dateRows) {
        const unique = new Set<string>();
        for (const row of dateRows) {
          if (row.trading_date) unique.add(row.trading_date);
        }
        tradingDates = Array.from(unique).sort((a, b) => b.localeCompare(a));
      }
    }

    return NextResponse.json({
      stocks: stocks ?? [],
      tradingDates,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
