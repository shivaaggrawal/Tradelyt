"use client";

import { computeIntradayExecution, getLeverage, round2 } from "@/lib/margin";
import type {
  OrderAction,
  OrderSide,
  PaperOrder,
  PaperPosition,
  ProductType,
} from "@/types/market";

export const GUEST_INITIAL_CASH = 100000;
const GUEST_PORTFOLIO_KEY = "traydelyt_guest_portfolio_v1";

export interface GuestPortfolioState {
  cashBalance: number;
  positions: PaperPosition[];
  orders: PaperOrder[];
  totalRealizedPnl: number;
  nextOrderId: number;
}

function emptyGuestPortfolio(): GuestPortfolioState {
  return {
    cashBalance: GUEST_INITIAL_CASH,
    positions: [],
    orders: [],
    totalRealizedPnl: 0,
    nextOrderId: 1,
  };
}

export function loadGuestPortfolio(): GuestPortfolioState {
  if (typeof window === "undefined") return emptyGuestPortfolio();
  try {
    const raw = window.localStorage.getItem(GUEST_PORTFOLIO_KEY);
    if (!raw) return emptyGuestPortfolio();
    const parsed = JSON.parse(raw) as Partial<GuestPortfolioState>;

    const orders = Array.isArray(parsed.orders) ? parsed.orders : [];
    const positions = Array.isArray(parsed.positions) ? parsed.positions : [];
    const cashBalance =
      typeof parsed.cashBalance === "number" && Number.isFinite(parsed.cashBalance)
        ? round2(parsed.cashBalance)
        : GUEST_INITIAL_CASH;
    const totalRealizedPnl = round2(
      orders.reduce((sum, o) => sum + Number(o.realized_pnl ?? 0), 0)
    );
    const maxId = orders.reduce((m, o) => Math.max(m, Number(o.id ?? 0)), 0);
    const nextOrderId =
      typeof parsed.nextOrderId === "number" && parsed.nextOrderId > maxId
        ? parsed.nextOrderId
        : maxId + 1;

    return { cashBalance, positions, orders, totalRealizedPnl, nextOrderId };
  } catch {
    return emptyGuestPortfolio();
  }
}

function saveGuestPortfolio(state: GuestPortfolioState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GUEST_PORTFOLIO_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

export function resetGuestPortfolio(): GuestPortfolioState {
  const empty = emptyGuestPortfolio();
  saveGuestPortfolio(empty);
  return empty;
}

export interface GuestOrderInput {
  symbol: string;
  tradingDate: string;
  productType: ProductType;
  side: OrderSide;
  quantity: number;
  price: number;
  candleTimestamp: number;
}

export interface GuestOrderResult {
  portfolio: GuestPortfolioState;
  realizedPnl: number;
  orderAction?: OrderAction;
  error?: string;
}

export function executeGuestOrder(
  current: GuestPortfolioState,
  input: GuestOrderInput
): GuestOrderResult {
  const { symbol, tradingDate, productType, side, quantity, price, candleTimestamp } = input;

  if (!Number.isInteger(quantity) || quantity <= 0) {
    return {
      portfolio: current,
      realizedPnl: 0,
      error: "Quantity must be a positive integer.",
    };
  }

  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(candleTimestamp)) {
    return {
      portfolio: current,
      realizedPnl: 0,
      error: "Invalid price or candleTimestamp.",
    };
  }

  const existingIndex = current.positions.findIndex(
    (p) => p.symbol === symbol && p.product_type === productType
  );
  const existingPos = existingIndex >= 0 ? current.positions[existingIndex] : null;

  let nextCash = current.cashBalance;
  let realizedPnl = 0;
  let orderAction: OrderAction = side;
  const nextPositions = [...current.positions];
  const leverage = getLeverage(productType);

  if (productType === "INTRADAY") {
    const exec = computeIntradayExecution({
      availableCash: current.cashBalance,
      side,
      quantity,
      price,
      existing: existingPos
        ? {
            direction: existingPos.direction,
            quantity: existingPos.quantity,
            avg_price: existingPos.avg_price,
            margin_used: existingPos.margin_used,
          }
        : null,
    });

    if (exec.error) {
      return { portfolio: current, realizedPnl: 0, error: exec.error };
    }

    nextCash = exec.nextCash;
    realizedPnl = exec.realizedPnl;
    orderAction = exec.orderAction;

    if (!exec.nextPosition) {
      if (existingIndex >= 0) nextPositions.splice(existingIndex, 1);
    } else {
      const updatedPos: PaperPosition = {
        symbol,
        product_type: "INTRADAY",
        direction: exec.nextPosition.direction,
        quantity: exec.nextPosition.quantity,
        avg_price: exec.nextPosition.avg_price,
        margin_used: exec.nextPosition.margin_used,
      };
      if (existingIndex >= 0) {
        nextPositions[existingIndex] = updatedPos;
      } else {
        nextPositions.push(updatedPos);
      }
    }
  } else {
    // DELIVERY (CNC): 1x leverage, long-only
    const orderValue = round2(quantity * price);

    if (side === "BUY") {
      if (orderValue > current.cashBalance) {
        return {
          portfolio: current,
          realizedPnl: 0,
          error: `Insufficient cash balance. Required ₹${orderValue.toFixed(2)}, available ₹${current.cashBalance.toFixed(2)}.`,
        };
      }

      nextCash = round2(current.cashBalance - orderValue);
      const prevQty = existingPos ? existingPos.quantity : 0;
      const prevAvg = existingPos ? existingPos.avg_price : 0;
      const newQty = prevQty + quantity;
      const newAvg = round2((prevQty * prevAvg + orderValue) / newQty);

      const updatedPos: PaperPosition = {
        symbol,
        product_type: "DELIVERY",
        direction: "LONG",
        quantity: newQty,
        avg_price: newAvg,
        margin_used: 0,
      };
      if (existingIndex >= 0) {
        nextPositions[existingIndex] = updatedPos;
      } else {
        nextPositions.push(updatedPos);
      }
    } else {
      const heldQty = existingPos ? existingPos.quantity : 0;
      const heldAvg = existingPos ? existingPos.avg_price : 0;

      if (heldQty === 0 || quantity > heldQty) {
        return {
          portfolio: current,
          realizedPnl: 0,
          error: `Delivery (CNC) is long-only: cannot sell ${quantity} shares of ${symbol}. Held quantity is ${heldQty}. Switch to Intraday (MIS 4×) to short sell.`,
        };
      }

      nextCash = round2(current.cashBalance + orderValue);
      realizedPnl = round2((price - heldAvg) * quantity);
      const remainingQty = heldQty - quantity;

      if (remainingQty === 0) {
        nextPositions.splice(existingIndex, 1);
      } else {
        nextPositions[existingIndex] = {
          ...nextPositions[existingIndex],
          quantity: remainingQty,
        };
      }
    }
  }

  nextPositions.sort((a, b) => a.symbol.localeCompare(b.symbol));

  const newOrder: PaperOrder = {
    id: current.nextOrderId,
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
    created_at: new Date().toISOString(),
  };

  const nextOrders = [newOrder, ...current.orders].slice(0, 200);
  const totalRealizedPnl = round2(
    nextOrders.reduce((sum, o) => sum + Number(o.realized_pnl ?? 0), 0)
  );

  const nextState: GuestPortfolioState = {
    cashBalance: nextCash,
    positions: nextPositions,
    orders: nextOrders,
    totalRealizedPnl,
    nextOrderId: current.nextOrderId + 1,
  };

  saveGuestPortfolio(nextState);
  return { portfolio: nextState, realizedPnl, orderAction };
}
