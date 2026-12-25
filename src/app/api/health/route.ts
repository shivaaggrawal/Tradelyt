import { NextResponse } from "next/server";
import { getSupabasePublic } from "@/lib/supabase";

/**
 * Lightweight keep-alive endpoint to prevent Supabase free-tier
 * 7-day inactivity pause when pinged periodically (e.g., every 4-5 days).
 */
export async function GET() {
  try {
    const supabase = getSupabasePublic();
    const { count, error } = await supabase
      .from("stocks")
      .select("symbol", { count: "exact", head: true });

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, stocksCount: count ?? 0, ts: new Date().toISOString() });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
