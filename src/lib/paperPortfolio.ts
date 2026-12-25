import { getSupabaseAdmin } from "@/lib/supabase";
import type { PaperOrder, PaperPosition, PaperWallet } from "@/types/market";

export const INITIAL_CASH_BALANCE = 100000;

export async function ensureWallet(sessionId: string): Promise<PaperWallet> {
  const admin = getSupabaseAdmin();

  const { data: existing, error: fetchError } = await admin
    .from("paper_wallets")
    .select("id, session_id, cash_balance, updated_at")
    .eq("session_id", sessionId)
    .maybeSingle();

  if (fetchError) {
    throw new Error(`Failed to load wallet: ${fetchError.message}`);
  }

  if (existing) {
    return {
      ...existing,
      cash_balance: Number(existing.cash_balance),
    };
  }

  const { data: created, error: insertError } = await admin
    .from("paper_wallets")
    .insert({ session_id: sessionId, cash_balance: INITIAL_CASH_BALANCE })
    .select("id, session_id, cash_balance, updated_at")
    .single();

  if (insertError || !created) {
    throw new Error(`Failed to initialize wallet: ${insertError?.message ?? "unknown error"}`);
  }

  return {
    ...created,
    cash_balance: Number(created.cash_balance),
  };
}

export async function loadPortfolio(sessionId: string): Promise<{
  wallet: PaperWallet;
  positions: PaperPosition[];
  orders: PaperOrder[];
}> {
  const admin = getSupabaseAdmin();
  const wallet = await ensureWallet(sessionId);

  const [{ data: posRows, error: posErr }, { data: ordRows, error: ordErr }] = await Promise.all([
    admin
      .from("paper_positions")
      .select("session_id, symbol, quantity, avg_price")
      .eq("session_id", sessionId)
      .order("symbol", { ascending: true }),
    admin
      .from("paper_orders")
      .select("id, session_id, symbol, trading_date, side, quantity, price, candle_timestamp, created_at")
      .eq("session_id", sessionId)
      .order("id", { ascending: false })
      .limit(200),
  ]);

  if (posErr) throw new Error(`Failed to load positions: ${posErr.message}`);
  if (ordErr) throw new Error(`Failed to load orders: ${ordErr.message}`);

  const positions: PaperPosition[] = (posRows ?? []).map((p) => ({
    session_id: p.session_id,
    symbol: p.symbol,
    quantity: Number(p.quantity),
    avg_price: Number(p.avg_price),
  }));

  const orders: PaperOrder[] = (ordRows ?? []).map((o) => ({
    id: Number(o.id),
    session_id: o.session_id,
    symbol: o.symbol,
    trading_date: o.trading_date,
    side: o.side,
    quantity: Number(o.quantity),
    price: Number(o.price),
    candle_timestamp: Number(o.candle_timestamp),
    created_at: o.created_at,
  }));

  return { wallet, positions, orders };
}
