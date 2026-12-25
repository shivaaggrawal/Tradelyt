import { NextRequest, NextResponse } from "next/server";
import { ensureWallet, loadPortfolio } from "@/lib/paperPortfolio";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { OrderSide } from "@/types/market";

interface OrderRequestBody {
  sessionId?: string;
  symbol?: string;
  tradingDate?: string;
  side?: OrderSide;
  quantity?: number;
  price?: number;
  candleTimestamp?: number;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as OrderRequestBody;
    const sessionId = body.sessionId?.trim();
    const symbol = body.symbol?.trim();
    const tradingDate = body.tradingDate?.trim();
    const side = body.side;
    const quantity = Number(body.quantity);
    const price = Number(body.price);
    const candleTimestamp = Number(body.candleTimestamp);

    if (!sessionId || !symbol || !tradingDate) {
      return NextResponse.json(
        { error: "Missing required fields: sessionId, symbol, tradingDate." },
        { status: 400 }
      );
    }

    if (side !== "BUY" && side !== "SELL") {
      return NextResponse.json({ error: "Invalid 'side'. Expected 'BUY' or 'SELL'." }, { status: 400 });
    }

    if (!Number.isInteger(quantity) || quantity <= 0) {
      return NextResponse.json(
        { error: "Quantity must be a positive integer." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(candleTimestamp)) {
      return NextResponse.json(
        { error: "Invalid price or candleTimestamp." },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdmin();
    const wallet = await ensureWallet(sessionId);

    const { data: existingPos, error: posErr } = await admin
      .from("paper_positions")
      .select("session_id, symbol, quantity, avg_price")
      .eq("session_id", sessionId)
      .eq("symbol", symbol)
      .maybeSingle();

    if (posErr) {
      return NextResponse.json({ error: `Failed to check position: ${posErr.message}` }, { status: 500 });
    }

    const orderValue = Number((quantity * price).toFixed(2));
    let nextCash = wallet.cash_balance;
    let realizedPnl = 0;

    if (side === "BUY") {
      if (orderValue > wallet.cash_balance) {
        return NextResponse.json(
          {
            error: `Insufficient cash balance. Required ₹${orderValue.toFixed(2)}, available ₹${wallet.cash_balance.toFixed(2)}.`,
          },
          { status: 400 }
        );
      }

      nextCash = Number((wallet.cash_balance - orderValue).toFixed(2));
      const prevQty = existingPos ? Number(existingPos.quantity) : 0;
      const prevAvg = existingPos ? Number(existingPos.avg_price) : 0;
      const newQty = prevQty + quantity;
      const newAvg = Number((((prevQty * prevAvg) + orderValue) / newQty).toFixed(2));

      const { error: upsertPosErr } = await admin.from("paper_positions").upsert(
        {
          session_id: sessionId,
          symbol,
          quantity: newQty,
          avg_price: newAvg,
        },
        { onConflict: "session_id,symbol" }
      );

      if (upsertPosErr) {
        return NextResponse.json(
          { error: `Failed to update position: ${upsertPosErr.message}` },
          { status: 500 }
        );
      }
    } else {
      // Long-only Phase 2 rule: SELL is restricted to existing open long positions
      const heldQty = existingPos ? Number(existingPos.quantity) : 0;
      const heldAvg = existingPos ? Number(existingPos.avg_price) : 0;

      if (heldQty === 0 || quantity > heldQty) {
        return NextResponse.json(
          {
            error: `Long-only mode: cannot sell ${quantity} shares of ${symbol}. Held quantity is ${heldQty}.`,
          },
          { status: 400 }
        );
      }

      nextCash = Number((wallet.cash_balance + orderValue).toFixed(2));
      realizedPnl = Number(((price - heldAvg) * quantity).toFixed(2));
      const remainingQty = heldQty - quantity;

      if (remainingQty === 0) {
        const { error: delErr } = await admin
          .from("paper_positions")
          .delete()
          .eq("session_id", sessionId)
          .eq("symbol", symbol);

        if (delErr) {
          return NextResponse.json(
            { error: `Failed to close position: ${delErr.message}` },
            { status: 500 }
          );
        }
      } else {
        const { error: updErr } = await admin
          .from("paper_positions")
          .update({ quantity: remainingQty })
          .eq("session_id", sessionId)
          .eq("symbol", symbol);

        if (updErr) {
          return NextResponse.json(
            { error: `Failed to reduce position: ${updErr.message}` },
            { status: 500 }
          );
        }
      }
    }

    const { error: walletErr } = await admin
      .from("paper_wallets")
      .update({ cash_balance: nextCash, updated_at: new Date().toISOString() })
      .eq("session_id", sessionId);

    if (walletErr) {
      return NextResponse.json(
        { error: `Failed to update wallet: ${walletErr.message}` },
        { status: 500 }
      );
    }

    const { error: orderErr } = await admin.from("paper_orders").insert({
      session_id: sessionId,
      symbol,
      trading_date: tradingDate,
      side,
      quantity,
      price: Number(price.toFixed(2)),
      candle_timestamp: Math.trunc(candleTimestamp),
    });

    if (orderErr) {
      return NextResponse.json(
        { error: `Failed to record order: ${orderErr.message}` },
        { status: 500 }
      );
    }

    const portfolio = await loadPortfolio(sessionId);
    return NextResponse.json({
      ...portfolio,
      realizedPnl,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Order execution failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
