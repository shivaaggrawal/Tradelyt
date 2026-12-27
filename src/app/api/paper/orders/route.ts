import { NextRequest, NextResponse } from "next/server";
import { computeIntradayExecution, getLeverage, round2 } from "@/lib/margin";
import { ensureWallet, loadPortfolio } from "@/lib/paperPortfolio";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { OrderAction, OrderSide, PositionDirection, ProductType } from "@/types/market";

interface OrderRequestBody {
  sessionId?: string;
  symbol?: string;
  tradingDate?: string;
  productType?: ProductType;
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
    const productType: ProductType = body.productType ?? "DELIVERY";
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

    if (productType !== "DELIVERY" && productType !== "INTRADAY") {
      return NextResponse.json(
        { error: "Invalid 'productType'. Expected 'DELIVERY' or 'INTRADAY'." },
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
      .select("session_id, symbol, product_type, direction, quantity, avg_price, margin_used")
      .eq("session_id", sessionId)
      .eq("symbol", symbol)
      .eq("product_type", productType)
      .maybeSingle();

    if (posErr) {
      return NextResponse.json({ error: `Failed to check position: ${posErr.message}` }, { status: 500 });
    }

    let nextCash = wallet.cash_balance;
    let realizedPnl = 0;
    let orderAction: OrderAction = side;
    const leverage = getLeverage(productType);

    if (productType === "INTRADAY") {
      const exec = computeIntradayExecution({
        availableCash: wallet.cash_balance,
        side,
        quantity,
        price,
        existing: existingPos
          ? {
              direction: (existingPos.direction ?? "LONG") as PositionDirection,
              quantity: Number(existingPos.quantity),
              avg_price: Number(existingPos.avg_price),
              margin_used: Number(existingPos.margin_used ?? 0),
            }
          : null,
      });

      if (exec.error) {
        return NextResponse.json({ error: exec.error }, { status: 400 });
      }

      nextCash = exec.nextCash;
      realizedPnl = exec.realizedPnl;
      orderAction = exec.orderAction;

      if (!exec.nextPosition) {
        const { error: delErr } = await admin
          .from("paper_positions")
          .delete()
          .eq("session_id", sessionId)
          .eq("symbol", symbol)
          .eq("product_type", "INTRADAY");

        if (delErr) {
          return NextResponse.json(
            { error: `Failed to close intraday position: ${delErr.message}` },
            { status: 500 }
          );
        }
      } else {
        const { error: upsertPosErr } = await admin.from("paper_positions").upsert(
          {
            session_id: sessionId,
            symbol,
            product_type: "INTRADAY",
            direction: exec.nextPosition.direction,
            quantity: exec.nextPosition.quantity,
            avg_price: exec.nextPosition.avg_price,
            margin_used: exec.nextPosition.margin_used,
          },
          { onConflict: "session_id,symbol,product_type" }
        );

        if (upsertPosErr) {
          return NextResponse.json(
            { error: `Failed to update intraday position: ${upsertPosErr.message}` },
            { status: 500 }
          );
        }
      }
    } else {
      // DELIVERY (CNC): 1x leverage, long-only
      const orderValue = round2(quantity * price);

      if (side === "BUY") {
        if (orderValue > wallet.cash_balance) {
          return NextResponse.json(
            {
              error: `Insufficient cash balance. Required ₹${orderValue.toFixed(2)}, available ₹${wallet.cash_balance.toFixed(2)}.`,
            },
            { status: 400 }
          );
        }

        nextCash = round2(wallet.cash_balance - orderValue);
        const prevQty = existingPos ? Number(existingPos.quantity) : 0;
        const prevAvg = existingPos ? Number(existingPos.avg_price) : 0;
        const newQty = prevQty + quantity;
        const newAvg = round2((prevQty * prevAvg + orderValue) / newQty);

        const { error: upsertPosErr } = await admin.from("paper_positions").upsert(
          {
            session_id: sessionId,
            symbol,
            product_type: "DELIVERY",
            direction: "LONG",
            quantity: newQty,
            avg_price: newAvg,
            margin_used: 0,
          },
          { onConflict: "session_id,symbol,product_type" }
        );

        if (upsertPosErr) {
          return NextResponse.json(
            { error: `Failed to update position: ${upsertPosErr.message}` },
            { status: 500 }
          );
        }
      } else {
        const heldQty = existingPos ? Number(existingPos.quantity) : 0;
        const heldAvg = existingPos ? Number(existingPos.avg_price) : 0;

        if (heldQty === 0 || quantity > heldQty) {
          return NextResponse.json(
            {
              error: `Delivery (CNC) is long-only: cannot sell ${quantity} shares of ${symbol}. Held quantity is ${heldQty}. Switch to Intraday (MIS 4×) to short sell.`,
            },
            { status: 400 }
          );
        }

        nextCash = round2(wallet.cash_balance + orderValue);
        realizedPnl = round2((price - heldAvg) * quantity);
        const remainingQty = heldQty - quantity;

        if (remainingQty === 0) {
          const { error: delErr } = await admin
            .from("paper_positions")
            .delete()
            .eq("session_id", sessionId)
            .eq("symbol", symbol)
            .eq("product_type", "DELIVERY");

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
            .eq("symbol", symbol)
            .eq("product_type", "DELIVERY");

          if (updErr) {
            return NextResponse.json(
              { error: `Failed to reduce position: ${updErr.message}` },
              { status: 500 }
            );
          }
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
      product_type: productType,
      side,
      order_action: orderAction,
      leverage,
      quantity,
      price: round2(price),
      realized_pnl: realizedPnl,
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
      orderAction,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Order execution failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
