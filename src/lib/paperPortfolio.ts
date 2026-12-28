import type { User } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabase";
import { createClient as createServerSupabaseClient } from "@/lib/supabase/server";
import { round2 } from "@/lib/margin";
import type { PaperOrder, PaperPosition, PaperWallet } from "@/types/market";

export const INITIAL_CASH_BALANCE = 100000;

/**
 * Resolves the currently authenticated Supabase user on the server.
 * Returns null if the request is unauthenticated.
 */
export async function getAuthenticatedUser(): Promise<User | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;
  return user;
}

export async function ensureWallet(userId: string): Promise<PaperWallet> {
  const admin = getSupabaseAdmin();

  const { data: existing, error: fetchError } = await admin
    .from("paper_wallets")
    .select("id, user_id, cash_balance, updated_at")
    .eq("user_id", userId)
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
    .insert({ user_id: userId, cash_balance: INITIAL_CASH_BALANCE })
    .select("id, user_id, cash_balance, updated_at")
    .single();

  if (insertError || !created) {
    // Handle concurrent first-load race condition safely
    const { data: retry } = await admin
      .from("paper_wallets")
      .select("id, user_id, cash_balance, updated_at")
      .eq("user_id", userId)
      .maybeSingle();

    if (retry) {
      return {
        ...retry,
        cash_balance: Number(retry.cash_balance),
      };
    }

    throw new Error(`Failed to initialize wallet: ${insertError?.message ?? "unknown error"}`);
  }

  return {
    ...created,
    cash_balance: Number(created.cash_balance),
  };
}

export async function loadPortfolio(userId: string): Promise<{
  wallet: PaperWallet;
  positions: PaperPosition[];
  orders: PaperOrder[];
  totalRealizedPnl: number;
  totalMarginUsed: number;
}> {
  const admin = getSupabaseAdmin();
  const wallet = await ensureWallet(userId);

  const [{ data: posRows, error: posErr }, { data: ordRows, error: ordErr }] = await Promise.all([
    admin
      .from("paper_positions")
      .select("user_id, symbol, product_type, direction, quantity, avg_price, margin_used")
      .eq("user_id", userId)
      .order("symbol", { ascending: true }),
    admin
      .from("paper_orders")
      .select(
        "id, user_id, symbol, trading_date, product_type, side, order_action, leverage, quantity, price, realized_pnl, candle_timestamp, created_at"
      )
      .eq("user_id", userId)
      .order("id", { ascending: false })
      .limit(200),
  ]);

  if (posErr) throw new Error(`Failed to load positions: ${posErr.message}`);
  if (ordErr) throw new Error(`Failed to load orders: ${ordErr.message}`);

  const positions: PaperPosition[] = (posRows ?? []).map((p) => ({
    user_id: p.user_id,
    symbol: p.symbol,
    product_type: p.product_type ?? "DELIVERY",
    direction: p.direction ?? "LONG",
    quantity: Number(p.quantity),
    avg_price: Number(p.avg_price),
    margin_used: Number(p.margin_used ?? 0),
  }));

  const orders: PaperOrder[] = (ordRows ?? []).map((o) => ({
    id: Number(o.id),
    user_id: o.user_id,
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
  const totalMarginUsed = round2(positions.reduce((sum, p) => sum + p.margin_used, 0));

  return { wallet, positions, orders, totalRealizedPnl, totalMarginUsed };
}

export async function resetPortfolio(userId: string) {
  const admin = getSupabaseAdmin();
  await ensureWallet(userId);

  const [{ error: delPosErr }, { error: delOrdErr }] = await Promise.all([
    admin.from("paper_positions").delete().eq("user_id", userId),
    admin.from("paper_orders").delete().eq("user_id", userId),
  ]);

  if (delPosErr) throw new Error(`Failed to clear positions: ${delPosErr.message}`);
  if (delOrdErr) throw new Error(`Failed to clear orders: ${delOrdErr.message}`);

  const { error: resetWalletErr } = await admin
    .from("paper_wallets")
    .update({
      cash_balance: INITIAL_CASH_BALANCE,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId);

  if (resetWalletErr) throw new Error(`Failed to reset wallet: ${resetWalletErr.message}`);

  return loadPortfolio(userId);
}
