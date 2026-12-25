import { NextRequest, NextResponse } from "next/server";
import { INITIAL_CASH_BALANCE, loadPortfolio } from "@/lib/paperPortfolio";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { sessionId?: string };
    const sessionId = body.sessionId?.trim();

    if (!sessionId) {
      return NextResponse.json({ error: "Missing 'sessionId'." }, { status: 400 });
    }

    const admin = getSupabaseAdmin();

    const [{ error: posErr }, { error: ordErr }, { error: walErr }] = await Promise.all([
      admin.from("paper_positions").delete().eq("session_id", sessionId),
      admin.from("paper_orders").delete().eq("session_id", sessionId),
      admin
        .from("paper_wallets")
        .upsert(
          {
            session_id: sessionId,
            cash_balance: INITIAL_CASH_BALANCE,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "session_id" }
        ),
    ]);

    if (posErr || ordErr || walErr) {
      const msg = posErr?.message || ordErr?.message || walErr?.message || "Reset failed";
      return NextResponse.json({ error: msg }, { status: 500 });
    }

    const portfolio = await loadPortfolio(sessionId);
    return NextResponse.json(portfolio);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to reset portfolio";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
