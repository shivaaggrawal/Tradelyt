import { NextRequest, NextResponse } from "next/server";
import { computeIntradayExecution, getLeverage, round2 } from "@/lib/margin";
import { ensureWallet, getAuthenticatedUser, loadPortfolio } from "@/lib/paperPortfolio";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { OrderAction, OrderSide, PositionDirection, ProductType } from "@/types/market";

interface OrderRequestBody {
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
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required to execute server-persisted orders." },
        { status: 401 }
      );
    }

    const userId = user.id;
    const body = (await request.json()) as OrderRequestBody;
    const symbol = body.symbol?.trim();
    const tradingDate = body.tradingDate?.trim();
    const productType: ProductType = body.productType ?? "DELIVERY";
    const side = body.side;
    const quantity = Number(body.quantity);
    const requestedPrice = Number(body.price);
    const candleTimestamp = Math.trunc(Number(body.candleTimestamp));

    if (!symbol || !tradingDate) {
      return NextResponse.json(
        { error: "Missing required fields: symbol, tradingDate." },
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
      return NextResponse.json(
        { error: "Invalid 'side'. Expected 'BUY' or 'SELL'." },
        { status: 400 }
      );
    }

    if (!Number.isInteger(quantity) || quantity <= 0) {
      return NextResponse.json(
        { error: "Quantity must be a positive integer." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(requestedPrice) || requestedPrice <= 0 || !Number.isFinite(candleTimestamp)) {
      return NextResponse.json(
        { error: "Invalid price or candleTimestamp." },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdmin();

    // Server-side price validation against actual candle data in Supabase
    const { data: candle, error: candleErr } = await admin
      .from("candles")
      .select("low, high, close")
      .eq("symbol", symbol)
      .eq("timeframe", "1m")
      .eq("timestamp", candleTimestamp)
      .maybeSingle();

    if (candleErr) {
      return NextResponse.json(
        { error: `Failed to validate market price: ${candleErr.message}` },
        { status: 500 }
      );
    }

    if (!candle) {
      return NextResponse.json(
        { error: `Candle not found for ${symbol} at timestamp ${candleTimestamp}.` },
        { status: 400 }
      );
    }

    const candleLow = Number(candle.low);
    const candleHigh = Number(candle.high);
    // Allow slight floating-point tolerance (0.05) for simulated limit/SL fills inside the candle range
    if (requestedPrice < candleLow - 0.05 || requestedPrice > candleHigh + 0.05) {
      return NextResponse.json(
        {
          error: `Execution price ₹${requestedPrice.toFixed(2)} is outside the valid candle range (₹${candleLow.toFixed(2)} – ₹${candleHigh.toFixed(2)}).`,
        },
        { status: 400 }
      );
    }

    const price = round2(requestedPrice);
    const wallet = await ensureWallet(userId);

    const { data: existingPos, error: posErr } = await admin
      .from("paper_positions")
      .select("id, user_id, symbol, product_type, direction, quantity, avg_price, margin_used")
      .eq("user_id", userId)
      .eq("symbol", symbol)
      .eq("product_type", productType)
      .maybeSingle();

    if (posErr) {
      return NextResponse.json(
        { error: `Failed to check position: ${posErr.message}` },
        { status: 500 }
      );
    }

    let nextCash = wallet.cash_balance;
    let realizedPnl = 0;
    let orderAction: OrderAction = side;
    const leverage = getLeverage(productType);

    const upsertUserPosition = async (pos: {
      direction: PositionDirection;
      quantity: number;
      avg_price: number;
      margin_used: number;
    }) => {
      if (existingPos) {
        const { error: updErr } = await admin
          .from("paper_positions")
          .update(pos)
          .eq("id", existingPos.id);
        return updErr;
      }
      const { error: insErr } = await admin.from("paper_positions").insert({
        user_id: userId,
        symbol,
        product_type: productType,
        ...pos,
      });
      return insErr;
    };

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
        if (existingPos) {
          const { error: delErr } = await admin
            .from("paper_positions")
            .delete()
            .eq("id", existingPos.id);

          if (delErr) {
            return NextResponse.json(
              { error: `Failed to close intraday position: ${delErr.message}` },
              { status: 500 }
            );
          }
        }
      } else {
        const saveErr = await upsertUserPosition(exec.nextPosition);
        if (saveErr) {
          return NextResponse.json(
            { error: `Failed to update intraday position: ${saveErr.message}` },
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

        const saveErr = await upsertUserPosition({
          direction: "LONG",
          quantity: newQty,
          avg_price: newAvg,
          margin_used: 0,
        });

        if (saveErr) {
          return NextResponse.json(
            { error: `Failed to update position: ${saveErr.message}` },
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

        if (remainingQty === 0 && existingPos) {
          const { error: delErr } = await admin
            .from("paper_positions")
            .delete()
            .eq("id", existingPos.id);

          if (delErr) {
            return NextResponse.json(
              { error: `Failed to close position: ${delErr.message}` },
              { status: 500 }
            );
          }
        } else if (existingPos) {
          const { error: updErr } = await admin
            .from("paper_positions")
            .update({ quantity: remainingQty })
            .eq("id", existingPos.id);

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
      .eq("user_id", userId);

    if (walletErr) {
      return NextResponse.json(
        { error: `Failed to update wallet: ${walletErr.message}` },
        { status: 500 }
      );
    }

    const { error: orderErr } = await admin.from("paper_orders").insert({
      user_id: userId,
      symbol,
      trading_date: tradingDate,
      product_type: productType,
      side,
      order_action: orderAction,
      leverage,
      quantity,
      price,
      realized_pnl: realizedPnl,
      candle_timestamp: candleTimestamp,
    });

    if (orderErr) {
      return NextResponse.json(
        { error: `Failed to record order: ${orderErr.message}` },
        { status: 500 }
      );
    }

    const portfolio = await loadPortfolio(userId);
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
