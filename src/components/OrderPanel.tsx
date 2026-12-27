"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Check, RotateCcw, TrendingDown, TrendingUp, Wallet, Zap } from "lucide-react";
import {
  calculateMarginPerShare,
  calculateMaxQuantity,
  calculateRequiredMargin,
  calculateUnrealizedPnl,
  computeIntradayExecution,
} from "@/lib/margin";
import {
  INTRADAY_LEVERAGE,
  type Candle,
  type OrderSide,
  type PaperPosition,
  type ProductType,
} from "@/types/market";

interface OrderPanelProps {
  symbol: string;
  currentCandle?: Candle;
  isReplayActive: boolean;
  cashBalance: number;
  realizedPnl: number;
  positions: PaperPosition[];
  pendingCount: number;
  submitting: boolean;
  error: string | null;
  onMarketOrder: (side: OrderSide, quantity: number, productType: ProductType) => Promise<void>;
  onPlaceLimitOrder: (
    side: OrderSide,
    quantity: number,
    targetPrice: number,
    productType: ProductType
  ) => void;
  onResetPortfolio: () => Promise<void>;
}

const QTY_PRESETS = [1, 10, 25, 50];

function formatInr(val: number): string {
  return val.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function OrderPanel({
  symbol,
  currentCandle,
  isReplayActive,
  cashBalance,
  realizedPnl,
  positions,
  pendingCount,
  submitting,
  error,
  onMarketOrder,
  onPlaceLimitOrder,
  onResetPortfolio,
}: OrderPanelProps) {
  const [productType, setProductType] = useState<ProductType>("INTRADAY");
  const [orderType, setOrderType] = useState<"MARKET" | "LIMIT">("MARKET");
  const [qtyInput, setQtyInput] = useState<string>("10");
  const [limitPriceInput, setLimitPriceInput] = useState<string>("");
  const [confirmReset, setConfirmReset] = useState<boolean>(false);

  const isIntraday = productType === "INTRADAY";
  const quantity = Math.max(0, Math.floor(Number(qtyInput) || 0));
  const execPrice = currentCandle?.close ?? 0;
  const targetPrice = Number(limitPriceInput) || 0;
  const effectivePrice = orderType === "MARKET" ? execPrice : targetPrice;
  const orderValue = quantity * effectivePrice;
  const marginPerShare = calculateMarginPerShare(effectivePrice, productType);
  const requiredMargin = calculateRequiredMargin(quantity, effectivePrice, productType);
  const maxQty = calculateMaxQuantity(cashBalance, effectivePrice, productType);
  const buyingPower = isIntraday ? cashBalance * INTRADAY_LEVERAGE : cashBalance;

  const limitDistancePct = useMemo(() => {
    if (orderType !== "LIMIT" || execPrice <= 0 || targetPrice <= 0) return null;
    return ((targetPrice - execPrice) / execPrice) * 100;
  }, [orderType, execPrice, targetPrice]);

  const activeDeliveryPos = useMemo(
    () => positions.find((p) => p.symbol === symbol && p.product_type === "DELIVERY"),
    [positions, symbol]
  );
  const activeIntradayPos = useMemo(
    () => positions.find((p) => p.symbol === symbol && p.product_type === "INTRADAY"),
    [positions, symbol]
  );

  const deliveryHeldQty = activeDeliveryPos?.quantity ?? 0;
  const activeModePosition = isIntraday ? activeIntradayPos : activeDeliveryPos;

  const totalMarginUsed = useMemo(
    () =>
      positions
        .filter((p) => p.product_type === "INTRADAY")
        .reduce((sum, p) => sum + p.margin_used, 0),
    [positions]
  );

  const activeUnrealizedPnl = useMemo(() => {
    if (!currentCandle) return 0;
    return positions
      .filter((p) => p.symbol === symbol)
      .reduce((sum, p) => sum + calculateUnrealizedPnl(p, currentCandle.close), 0);
  }, [positions, symbol, currentCandle]);

  const intradayMarginAlert = useMemo(() => {
    if (!activeIntradayPos || !currentCandle || activeIntradayPos.margin_used <= 0) return false;
    const pnl = calculateUnrealizedPnl(activeIntradayPos, currentCandle.close);
    return pnl <= -activeIntradayPos.margin_used;
  }, [activeIntradayPos, currentCandle]);

  const buyPreview = useMemo(() => {
    if (!isIntraday || quantity <= 0 || effectivePrice <= 0) return null;
    return computeIntradayExecution({
      availableCash: cashBalance,
      side: "BUY",
      quantity,
      price: effectivePrice,
      existing: activeIntradayPos ?? null,
    });
  }, [isIntraday, quantity, effectivePrice, cashBalance, activeIntradayPos]);

  const sellPreview = useMemo(() => {
    if (!isIntraday || quantity <= 0 || effectivePrice <= 0) return null;
    return computeIntradayExecution({
      availableCash: cashBalance,
      side: "SELL",
      quantity,
      price: effectivePrice,
      existing: activeIntradayPos ?? null,
    });
  }, [isIntraday, quantity, effectivePrice, cashBalance, activeIntradayPos]);

  const canBuy =
    isReplayActive &&
    !submitting &&
    quantity > 0 &&
    effectivePrice > 0 &&
    (isIntraday ? Boolean(buyPreview && !buyPreview.error) : orderValue <= cashBalance);

  const canSell =
    isReplayActive &&
    !submitting &&
    quantity > 0 &&
    effectivePrice > 0 &&
    (isIntraday ? Boolean(sellPreview && !sellPreview.error) : deliveryHeldQty >= quantity);

  const buyButtonLabel = useMemo(() => {
    if (!isIntraday) {
      return orderType === "MARKET" ? "Buy" : "Limit Buy";
    }
    if (activeIntradayPos?.direction === "SHORT") {
      if (quantity > activeIntradayPos.quantity) return "Cover / Flip";
      return orderType === "MARKET" ? "Short Buy" : "Limit Cover";
    }
    if (activeIntradayPos?.direction === "LONG") {
      return orderType === "MARKET" ? "Buy More" : "Limit Buy";
    }
    return orderType === "MARKET" ? "Buy / Long" : "Limit Buy";
  }, [isIntraday, orderType, activeIntradayPos, quantity]);

  const sellButtonLabel = useMemo(() => {
    if (!isIntraday) {
      return orderType === "MARKET" ? "Sell" : "Limit Sell";
    }
    if (activeIntradayPos?.direction === "LONG") {
      if (quantity > activeIntradayPos.quantity) return "Sell / Flip";
      return orderType === "MARKET" ? "Sell" : "Limit Sell";
    }
    if (activeIntradayPos?.direction === "SHORT") {
      return orderType === "MARKET" ? "Short More" : "Limit Short";
    }
    return orderType === "MARKET" ? "Short Sell" : "Limit Short";
  }, [isIntraday, orderType, activeIntradayPos, quantity]);

  const disabledHint = useMemo(() => {
    if (!isReplayActive) {
      return "Start replay or step +1m to enable order execution.";
    }
    if (!isIntraday && deliveryHeldQty === 0) {
      return "Delivery (CNC) is long-only. Switch to MIS 4× to short sell.";
    }
    if (quantity <= 0) {
      return "Enter a valid quantity of at least 1 share.";
    }
    if (!canBuy && buyPreview?.error) {
      return buyPreview.error;
    }
    if (!canSell && sellPreview?.error) {
      return sellPreview.error;
    }
    return null;
  }, [isReplayActive, isIntraday, deliveryHeldQty, quantity, canBuy, canSell, buyPreview, sellPreview]);

  const handleAction = async (side: OrderSide) => {
    if (orderType === "MARKET") {
      await onMarketOrder(side, quantity, productType);
    } else {
      onPlaceLimitOrder(side, quantity, targetPrice, productType);
    }
  };

  const handleConfirmReset = async () => {
    await onResetPortfolio();
    setConfirmReset(false);
  };

  return (
    <aside className="flex h-full flex-col gap-3 overflow-y-auto bg-surface p-3.5">
      {/* Header & Safe Reset */}
      <div className="flex items-center justify-between border-b border-border-subtle pb-2.5">
        <div className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-brand" aria-hidden="true" />
          <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-text-secondary">
            Order Ticket
          </h2>
        </div>

        {confirmReset ? (
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={handleConfirmReset}
              disabled={submitting}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-bear px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-bear-bright"
            >
              <Check className="h-3 w-3" aria-hidden="true" />
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="cursor-pointer rounded-md border border-border-default bg-inset px-2 py-1 text-[11px] font-medium text-text-muted hover:text-text-primary"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            disabled={submitting}
            title="Reset guest wallet to ₹1,00,000"
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border-default bg-inset px-2 py-1 text-[11px] font-medium text-text-muted transition-colors hover:border-border-strong hover:text-text-primary disabled:opacity-40"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
        )}
      </div>

      {/* Wallet & P&L Grid */}
      <div className="grid grid-cols-2 gap-1.5">
        <div className="rounded-lg border border-border-subtle bg-inset px-2.5 py-2">
          <p className="text-[11px] text-text-muted">Cash Available</p>
          <p
            className={`mt-0.5 font-mono text-xs font-semibold ${
              cashBalance < 0 ? "text-bear-bright" : "text-text-primary"
            }`}
          >
            {cashBalance < 0 ? "-" : ""}₹{formatInr(Math.abs(cashBalance))}
          </p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-inset px-2.5 py-2">
          <p className="text-[11px] text-text-muted">Unrealized</p>
          <p
            className={`mt-0.5 font-mono text-xs font-semibold ${
              activeUnrealizedPnl >= 0 ? "text-bull-bright" : "text-bear-bright"
            }`}
          >
            {activeUnrealizedPnl >= 0 ? "+" : "-"}₹{formatInr(Math.abs(activeUnrealizedPnl))}
          </p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-inset px-2.5 py-2">
          <p className="text-[11px] text-text-muted">Realized P&L</p>
          <p
            className={`mt-0.5 font-mono text-xs font-semibold ${
              realizedPnl >= 0 ? "text-bull-bright" : "text-bear-bright"
            }`}
          >
            {realizedPnl >= 0 ? "+" : "-"}₹{formatInr(Math.abs(realizedPnl))}
          </p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-inset px-2.5 py-2">
          <p className="text-[11px] text-text-muted">MIS Margin</p>
          <p className="mt-0.5 font-mono text-xs font-semibold text-amber">
            ₹{formatInr(totalMarginUsed)}
          </p>
        </div>
      </div>

      {/* Product Mode: Delivery vs Intraday 4× */}
      <div className="grid grid-cols-2 gap-0.5 rounded-lg border border-border-subtle bg-inset p-0.5 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setProductType("DELIVERY")}
          aria-pressed={productType === "DELIVERY"}
          className={`cursor-pointer rounded-md py-1.5 transition-colors ${
            productType === "DELIVERY"
              ? "bg-elevated text-text-primary ring-1 ring-border-default"
              : "text-text-muted hover:text-text-secondary"
          }`}
        >
          CNC (1×)
        </button>
        <button
          type="button"
          onClick={() => setProductType("INTRADAY")}
          aria-pressed={productType === "INTRADAY"}
          className={`inline-flex cursor-pointer items-center justify-center gap-1 rounded-md py-1.5 transition-colors ${
            productType === "INTRADAY"
              ? "bg-amber/15 text-amber ring-1 ring-amber/40"
              : "text-text-muted hover:text-text-secondary"
          }`}
        >
          <Zap className="h-3 w-3" aria-hidden="true" />
          MIS 4×
        </button>
      </div>

      {/* Order Type: Market vs Limit/SL */}
      <div className="grid grid-cols-2 gap-0.5 rounded-lg border border-border-subtle bg-inset p-0.5 text-xs font-semibold">
        {(["MARKET", "LIMIT"] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => {
              setOrderType(mode);
              if (mode === "LIMIT" && !limitPriceInput && execPrice > 0) {
                setLimitPriceInput(execPrice.toFixed(2));
              }
            }}
            aria-pressed={orderType === mode}
            className={`cursor-pointer rounded-md py-1.5 transition-colors ${
              orderType === mode
                ? "bg-elevated text-text-primary ring-1 ring-border-default"
                : "text-text-muted hover:text-text-secondary"
            }`}
          >
            {mode === "MARKET" ? "Market" : "Limit / SL"}
          </button>
        ))}
      </div>

      {/* Quantity Input */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <label htmlFor="order-qty" className="font-medium text-text-muted">
            Quantity{" "}
            <span className="text-text-secondary">
              (
              {activeModePosition
                ? `${activeModePosition.direction} ${activeModePosition.quantity}`
                : "Flat"}
              )
            </span>
          </label>
          <span className="font-mono text-text-secondary">
            LTP ₹{execPrice > 0 ? formatInr(execPrice) : "--"}
          </span>
        </div>

        <input
          id="order-qty"
          type="number"
          min={1}
          step={1}
          value={qtyInput}
          onChange={(e) => setQtyInput(e.target.value)}
          className="h-9 rounded-lg border border-border-default bg-inset px-3 font-mono text-sm font-medium text-text-primary transition-colors focus:border-brand focus:outline-none"
        />

        <div className="flex gap-1">
          {QTY_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setQtyInput(String(preset))}
              className="flex-1 cursor-pointer rounded-md border border-border-subtle bg-inset py-1 font-mono text-[11px] text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
            >
              {preset}
            </button>
          ))}
          {maxQty > 0 && (
            <button
              type="button"
              onClick={() => setQtyInput(String(maxQty))}
              title={`Fill max affordable quantity (${maxQty})`}
              className="flex-1 cursor-pointer rounded-md border border-amber/30 bg-amber/10 py-1 font-mono text-[11px] font-semibold text-amber transition-colors hover:bg-amber/20"
            >
              Max
            </button>
          )}
        </div>
      </div>

      {/* Limit Price Input */}
      {orderType === "LIMIT" && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[11px]">
            <label htmlFor="limit-price" className="font-medium text-text-muted">
              Trigger Price (₹)
            </label>
            {limitDistancePct !== null && (
              <span
                className={`font-mono font-medium ${
                  limitDistancePct >= 0 ? "text-bull-bright" : "text-bear-bright"
                }`}
              >
                {limitDistancePct >= 0 ? "+" : ""}
                {limitDistancePct.toFixed(2)}% vs LTP
              </span>
            )}
          </div>
          <input
            id="limit-price"
            type="number"
            min={0.05}
            step={0.05}
            value={limitPriceInput}
            onChange={(e) => setLimitPriceInput(e.target.value)}
            placeholder={execPrice > 0 ? execPrice.toFixed(2) : "0.00"}
            className="h-9 rounded-lg border border-border-default bg-inset px-3 font-mono text-sm font-medium text-text-primary transition-colors focus:border-brand focus:outline-none"
          />
          <p className="text-[11px] text-text-muted">
            Session-only trigger: fills when candle range touches price.
          </p>
        </div>
      )}

      {/* Margin Breakdown */}
      <div className="flex flex-col gap-1.5 rounded-lg border border-border-subtle bg-inset px-3 py-2.5 text-[11px]">
        <div className="flex items-center justify-between">
          <span className="text-text-muted">Order Value</span>
          <span className="font-mono font-medium text-text-secondary">
            ₹{orderValue > 0 ? formatInr(orderValue) : "0.00"}
          </span>
        </div>
        {isIntraday && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-text-muted">Margin / Share (25%)</span>
              <span className="font-mono text-amber">
                ₹{marginPerShare > 0 ? formatInr(marginPerShare) : "0.00"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-muted">Buying Power (4×)</span>
              <span className="font-mono text-text-secondary">
                ₹{formatInr(Math.max(0, buyingPower))}
              </span>
            </div>
          </>
        )}
        <div className="flex items-center justify-between border-t border-border-subtle pt-1.5">
          <span className="font-medium text-text-secondary">
            {isIntraday ? "Margin Required" : "Cash Required"}
          </span>
          <span className="font-mono font-semibold text-text-primary">
            ₹{requiredMargin > 0 ? formatInr(requiredMargin) : "0.00"}
          </span>
        </div>
      </div>

      {/* Margin Alert */}
      {intradayMarginAlert && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-bear/40 bg-bear/12 px-2.5 py-2 text-[11px] font-medium text-bear-bright"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Unrealized loss has reached locked MIS margin. Consider squaring off.</span>
        </div>
      )}

      {/* Server/Order Error */}
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-bear/35 bg-bear/10 px-2.5 py-2 text-[11px] text-bear-bright"
        >
          {error}
        </p>
      )}

      {/* Action Buttons */}
      <div className="grid grid-cols-2 gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => handleAction("BUY")}
          disabled={!canBuy}
          className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-bull px-2 text-xs font-semibold text-white transition-colors hover:bg-bull-bright disabled:cursor-not-allowed disabled:opacity-40"
        >
          <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{buyButtonLabel}</span>
        </button>
        <button
          type="button"
          onClick={() => handleAction("SELL")}
          disabled={!canSell}
          className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-bear px-2 text-xs font-semibold text-white transition-colors hover:bg-bear-bright disabled:cursor-not-allowed disabled:opacity-40"
        >
          <TrendingDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{sellButtonLabel}</span>
        </button>
      </div>

      {/* Inline contextual disabled hint (accessible on touch/mobile) */}
      {disabledHint && (
        <p className="rounded-lg border border-border-subtle bg-inset/80 px-2.5 py-2 text-[11px] text-text-muted">
          {disabledHint}
        </p>
      )}

      {/* Subtle footer summary */}
      <div className="mt-auto flex items-center justify-between border-t border-border-subtle pt-2.5 text-[11px] text-text-muted">
        <span>Active positions: {positions.length}</span>
        <span>Pending limits: {pendingCount}</span>
      </div>
    </aside>
  );
}
