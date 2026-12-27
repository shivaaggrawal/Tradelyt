import { getSupabaseAdmin } from "@/lib/supabase";
import { round2 } from "@/lib/margin";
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
  totalRealizedPnl: number;
}> {
  const admin = getSupabaseAdmin();
  const wallet = await ensureWallet(sessionId);

  const [{ data: posRows, error: posErr }, { data: ordRows, error: ordErr }] = await Promise.all([
    admin
      .from("paper_positions")
      .select("session_id, symbol, product_type, direction, quantity, avg_price, margin_used")
      .eq("session_id", sessionId)
      .order("symbol", { ascending: true }),
    admin
      .from("paper_orders")
      .select(
        "id, session_id, symbol, trading_date, product_type, side, order_action, leverage, quantity, price, realized_pnl, candle_timestamp, created_at"
      )
      .eq("session_id", sessionId)
      .order("id", { ascending: false })
      .limit(200),
  ]);

  if (posErr) throw new Error(`Failed to load positions: ${posErr.message}`);
  if (ordErr) throw new Error(`Failed to load orders: ${ordErr.message}`);

  const positions: PaperPosition[] = (posRows ?? []).map((p) => ({
    session_id: p.session_id,
    symbol: p.symbol,
    product_type: p.product_type ?? "DELIVERY",
    direction: p.direction ?? "LONG",
    quantity: Number(p.quantity),
    avg_price: Number(p.avg_price),
    margin_used: Number(p.margin_used ?? 0),
  }));

  const orders: PaperOrder[] = (ordRows ?? []).map((o) => ({
    id: Number(o.id),
    session_id: o.session_id,
    symbol: o.symbol,
    trading_date: o.trading_date,
    product_type: o.product_type ?? "DELIVERY",
    side: o.side,
    order_action: o.order_action ?? o.side,
    leverage: Number(o.leverage ?? 1),
    quantity: Number(o.quantity),
    price: Number(o.price),
    realized_pnl: Number(o.realized_pnl ?? 0),
    candle_timestamp: Number(o.candle_timestamp),
    created_at: o.created_at,
  }));

  const totalRealizedPnl = round2(orders.reduce((sum, o) => sum + o.realized_pnl, 0));

  return { wallet, positions, orders, totalRealizedPnl };
}
