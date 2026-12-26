import { NextRequest, NextResponse } from "next/server";
import { getSupabasePublic } from "@/lib/supabase";

const PAGE_SIZE = 1000;

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const symbolFilter = searchParams.get("symbol")?.trim();
    const supabase = getSupabasePublic();

    // If a specific symbol is requested, fetch only its distinct 1m trading dates
    if (symbolFilter) {
      const uniqueDates = new Set<string>();
      let from = 0;

      while (true) {
        const { data: dateRows, error: dateError } = await supabase
          .from("candles")
          .select("trading_date")
          .eq("symbol", symbolFilter)
          .eq("timeframe", "1m")
          .order("trading_date", { ascending: false })
          .range(from, from + PAGE_SIZE - 1);

        if (dateError) {
          return NextResponse.json(
            { error: `Failed to fetch trading dates: ${dateError.message}` },
            { status: 500 }
          );
        }

        const batch = dateRows ?? [];
        for (const row of batch) {
          if (row.trading_date) uniqueDates.add(row.trading_date);
        }

        if (batch.length < PAGE_SIZE) break;
        from += PAGE_SIZE;
      }

      const tradingDates = Array.from(uniqueDates).sort((a, b) => b.localeCompare(a));
      return NextResponse.json(
        { tradingDates },
        {
          headers: {
            "Cache-Control": "private, max-age=120, stale-while-revalidate=300",
          },
        }
      );
    }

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
