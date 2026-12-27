import {
  INTRADAY_LEVERAGE,
  type OrderAction,
  type OrderSide,
  type PaperPosition,
  type PositionDirection,
  type ProductType,
} from "@/types/market";

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function getLeverage(productType: ProductType): number {
  return productType === "INTRADAY" ? INTRADAY_LEVERAGE : 1;
}

export function calculateMarginPerShare(price: number, productType: ProductType): number {
  if (!Number.isFinite(price) || price <= 0) return 0;
  return round2(price / getLeverage(productType));
}

export function calculateRequiredMargin(
  quantity: number,
  price: number,
  productType: ProductType
): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(price) || quantity <= 0 || price <= 0) {
    return 0;
  }
  return round2((quantity * price) / getLeverage(productType));
}

export function calculateMaxQuantity(
  availableCash: number,
  price: number,
  productType: ProductType
): number {
  if (!Number.isFinite(availableCash) || !Number.isFinite(price) || availableCash <= 0 || price <= 0) {
    return 0;
  }
  return Math.floor((availableCash * getLeverage(productType)) / price);
}

export function calculateUnrealizedPnl(
  position: Pick<PaperPosition, "direction" | "avg_price" | "quantity">,
  ltp: number
): number {
  if (!Number.isFinite(ltp) || ltp <= 0 || position.quantity <= 0) return 0;
  const diff =
    position.direction === "SHORT"
      ? position.avg_price - ltp
      : ltp - position.avg_price;
  return round2(diff * position.quantity);
}

export function resolveOrderAction(
  productType: ProductType,
  side: OrderSide,
  existing?: Pick<PaperPosition, "direction" | "quantity">
): OrderAction {
  if (productType === "DELIVERY") {
    return side;
  }

  const prevQty = existing?.quantity ?? 0;
  const prevDir = existing?.direction;

  if (prevQty === 0) {
    return side === "SELL" ? "SHORT_SELL" : "BUY";
  }

  if (prevDir === "SHORT") {
    return side === "BUY" ? "SHORT_BUY" : "SHORT_SELL";
  }

  // prevDir === "LONG"
  return side === "SELL" ? "SELL" : "BUY";
}

export interface IntradayExecutionInput {
  availableCash: number;
  side: OrderSide;
  quantity: number;
  price: number;
  existing: Pick<PaperPosition, "direction" | "quantity" | "avg_price" | "margin_used"> | null;
}

export interface IntradayExecutionResult {
  nextCash: number;
  realizedPnl: number;
  orderAction: OrderAction;
  requiredMargin: number;
  nextPosition: {
    direction: PositionDirection;
    quantity: number;
    avg_price: number;
    margin_used: number;
  } | null;
  error?: string;
}

function formatInrSimple(val: number): string {
  return val.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function computeIntradayExecution({
  availableCash,
  side,
  quantity,
  price,
  existing,
}: IntradayExecutionInput): IntradayExecutionResult {
  const orderValue = round2(quantity * price);
  const fullOrderMargin = round2(orderValue / INTRADAY_LEVERAGE);
  const orderAction = resolveOrderAction("INTRADAY", side, existing ?? undefined);
  const sideDirection: PositionDirection = side === "BUY" ? "LONG" : "SHORT";

  // Case 1: No existing intraday position — open new LONG or SHORT
  if (!existing || existing.quantity === 0) {
    if (fullOrderMargin > availableCash) {
      return {
        nextCash: availableCash,
        realizedPnl: 0,
        orderAction,
        requiredMargin: fullOrderMargin,
        nextPosition: null,
        error: `Insufficient margin for 4× intraday order. Required ₹${formatInrSimple(fullOrderMargin)} (25% of ₹${formatInrSimple(orderValue)}), available ₹${formatInrSimple(availableCash)}.`,
      };
    }

    return {
      nextCash: round2(availableCash - fullOrderMargin),
      realizedPnl: 0,
      orderAction,
      requiredMargin: fullOrderMargin,
      nextPosition: {
        direction: sideDirection,
        quantity,
        avg_price: round2(price),
        margin_used: fullOrderMargin,
      },
    };
  }

  // Case 2: Same direction — add to existing LONG or SHORT
  if (existing.direction === sideDirection) {
    if (fullOrderMargin > availableCash) {
      return {
        nextCash: availableCash,
        realizedPnl: 0,
        orderAction,
        requiredMargin: fullOrderMargin,
        nextPosition: null,
        error: `Insufficient margin for 4× intraday order. Required ₹${formatInrSimple(fullOrderMargin)} (25% of ₹${formatInrSimple(orderValue)}), available ₹${formatInrSimple(availableCash)}.`,
      };
    }

    const newQty = existing.quantity + quantity;
    const newAvg = round2((existing.quantity * existing.avg_price + orderValue) / newQty);
    const newMargin = round2(existing.margin_used + fullOrderMargin);

    return {
      nextCash: round2(availableCash - fullOrderMargin),
      realizedPnl: 0,
      orderAction,
      requiredMargin: fullOrderMargin,
      nextPosition: {
        direction: existing.direction,
        quantity: newQty,
        avg_price: newAvg,
        margin_used: newMargin,
      },
    };
  }

  // Case 3: Opposite direction — reduce, close, or flip
  const closeQty = Math.min(quantity, existing.quantity);
  const openQty = quantity - closeQty;
  const pnlPerShare =
    existing.direction === "LONG" ? price - existing.avg_price : existing.avg_price - price;
  const realizedPnl = round2(pnlPerShare * closeQty);
  const releasedMargin =
    closeQty === existing.quantity
      ? round2(existing.margin_used)
      : round2(existing.margin_used * (closeQty / existing.quantity));

  const cashAfterClose = round2(availableCash + releasedMargin + realizedPnl);

  // 3a. Full close
  if (closeQty === existing.quantity && openQty === 0) {
    return {
      nextCash: cashAfterClose,
      realizedPnl,
      orderAction,
      requiredMargin: 0,
      nextPosition: null,
    };
  }

  // 3b. Partial close
  if (openQty === 0) {
    const remainingQty = existing.quantity - closeQty;
    const remainingMargin = round2(Math.max(0, existing.margin_used - releasedMargin));
    return {
      nextCash: cashAfterClose,
      realizedPnl,
      orderAction,
      requiredMargin: 0,
      nextPosition: {
        direction: existing.direction,
        quantity: remainingQty,
        avg_price: round2(existing.avg_price),
        margin_used: remainingMargin,
      },
    };
  }

  // 3c. Flip across zero (close existing leg, open excess on opposite side)
  const flipOrderValue = round2(openQty * price);
  const flipMargin = round2(flipOrderValue / INTRADAY_LEVERAGE);

  if (flipMargin > cashAfterClose) {
    return {
      nextCash: availableCash,
      realizedPnl: 0,
      orderAction,
      requiredMargin: flipMargin,
      nextPosition: null,
      error: `Insufficient margin to flip to ${openQty} ${sideDirection}. Required ₹${formatInrSimple(flipMargin)} (25% of ₹${formatInrSimple(flipOrderValue)}), available after close ₹${formatInrSimple(cashAfterClose)}.`,
    };
  }

  return {
    nextCash: round2(cashAfterClose - flipMargin),
    realizedPnl,
    orderAction,
    requiredMargin: flipMargin,
    nextPosition: {
      direction: sideDirection,
      quantity: openQty,
      avg_price: round2(price),
      margin_used: flipMargin,
    },
  };
}
