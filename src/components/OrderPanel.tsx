"use client";

import { useMemo, useState } from "react";
import { RotateCcw, TrendingDown, TrendingUp, Wallet, X, Zap } from "lucide-react";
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
  type OrderAction,
  type OrderSide,
  type PaperOrder,
  type PaperPosition,
  type PendingLimitOrder,
  type ProductType,
} from "@/types/market";

interface OrderPanelProps {
  symbol: string;
  currentCandle?: Candle;
  isReplayActive: boolean;
  cashBalance: number;
  realizedPnl: number;
  positions: PaperPosition[];
  orders: PaperOrder[];
  pendingOrders: PendingLimitOrder[];
  submitting: boolean;
  error: string | null;
  onMarketOrder: (side: OrderSide, quantity: number, productType: ProductType) => Promise<void>;
  onPlaceLimitOrder: (
    side: OrderSide,
    quantity: number,
    targetPrice: number,
    productType: ProductType
  ) => void;
  onSquareOffPosition: (position: PaperPosition) => Promise<void>;
  onCancelPendingOrder: (id: string) => void;
  onResetPortfolio: () => Promise<void>;
}

const QTY_PRESETS = [1, 10, 25, 50];

function formatInr(val: number): string {
  return val.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatIstTime(unixSeconds: number): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(unixSeconds * 1000));
}

function getActionBadge(action: OrderAction): { label: string; className: string } {
  switch (action) {
    case "SHORT_SELL":
      return { label: "SHORT SELL", className: "text-rose-400" };
    case "SHORT_BUY":
      return { label: "SHORT BUY", className: "text-cyan-400" };
    case "SELL":
      return { label: "SELL", className: "text-rose-400" };
    default:
      return { label: "BUY", className: "text-emerald-400" };
  }
}

export default function OrderPanel({
  symbol,
  currentCandle,
  isReplayActive,
  cashBalance,
  realizedPnl,
  positions,
  orders,
  pendingOrders,
  submitting,
  error,
  onMarketOrder,
  onPlaceLimitOrder,
  onSquareOffPosition,
  onCancelPendingOrder,
  onResetPortfolio,
}: OrderPanelProps) {
  const [productType, setProductType] = useState<ProductType>("INTRADAY");
  const [orderType, setOrderType] = useState<"MARKET" | "LIMIT">("MARKET");
  const [qtyInput, setQtyInput] = useState<string>("10");
  const [limitPriceInput, setLimitPriceInput] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"POSITIONS" | "ORDERS">("POSITIONS");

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
      if (quantity > activeIntradayPos.quantity) {
        return "Cover / Flip";
      }
      return orderType === "MARKET" ? "Short Buy" : "Limit Cover";
    }
    if (activeIntradayPos?.direction === "LONG") {
      return orderType === "MARKET" ? "Buy More" : "Limit Buy";
    }
    return orderType === "MARKET" ? "Buy (Long)" : "Limit Buy";
  }, [isIntraday, orderType, activeIntradayPos, quantity]);

  const sellButtonLabel = useMemo(() => {
    if (!isIntraday) {
      return orderType === "MARKET" ? "Sell" : "Limit Sell";
    }
    if (activeIntradayPos?.direction === "LONG") {
      if (quantity > activeIntradayPos.quantity) {
        return "Sell / Flip";
      }
      return orderType === "MARKET" ? "Sell" : "Limit Sell";
    }
    if (activeIntradayPos?.direction === "SHORT") {
      return orderType === "MARKET" ? "Short More" : "Limit Short";
    }
    return orderType === "MARKET" ? "Short Sell" : "Limit Short";
  }, [isIntraday, orderType, activeIntradayPos, quantity]);

  const handleAction = async (side: OrderSide) => {
    if (orderType === "MARKET") {
      await onMarketOrder(side, quantity, productType);
    } else {
      onPlaceLimitOrder(side, quantity, targetPrice, productType);
    }
  };

  return (
    <aside className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/80 p-4">
      {/* Header & Reset */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-white">Paper Trading</h2>
        </div>
        <button
          type="button"
          onClick={onResetPortfolio}
          disabled={submitting}
          title="Reset guest wallet to ₹1,00,000"
          className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:bg-slate-700 disabled:opacity-40"
        >
          <RotateCcw className="h-3 w-3" />
          Reset Wallet
        </button>
      </div>

      {/* Wallet & P&L Metrics */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
          <p className="text-slate-400">Available Cash</p>
          <p
            className={`mt-0.5 font-mono text-sm font-semibold ${
              cashBalance < 0 ? "text-rose-400" : "text-white"
            }`}
          >
            {cashBalance < 0 ? "-" : ""}₹{formatInr(Math.abs(cashBalance))}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
          <p className="text-slate-400">Unrealized P&L</p>
          <p
            className={`mt-0.5 font-mono text-sm font-semibold ${
              activeUnrealizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {activeUnrealizedPnl >= 0 ? "+" : "-"}₹{formatInr(Math.abs(activeUnrealizedPnl))}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
          <p className="text-slate-400">Realized P&L</p>
          <p
            className={`mt-0.5 font-mono text-sm font-semibold ${
              realizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {realizedPnl >= 0 ? "+" : "-"}₹{formatInr(Math.abs(realizedPnl))}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
          <p className="text-slate-400">Margin Used (MIS)</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-amber-300">
            ₹{formatInr(totalMarginUsed)}
          </p>
        </div>
      </div>

      {/* Product Mode Switch: Delivery vs Intraday 4x */}
      <div className="grid grid-cols-2 rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setProductType("DELIVERY")}
          className={`rounded-md py-1.5 transition ${
            productType === "DELIVERY"
              ? "bg-slate-800 text-white"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          Delivery (CNC)
        </button>
        <button
          type="button"
          onClick={() => setProductType("INTRADAY")}
          className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 transition ${
            productType === "INTRADAY"
              ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <Zap className="h-3 w-3" />
          Intraday 4×
        </button>
      </div>

      {/* Order Mode Switch */}
      <div className="grid grid-cols-2 rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs font-semibold">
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
            className={`rounded-md py-1.5 transition ${
              orderType === mode
                ? "bg-slate-800 text-white"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {mode === "MARKET" ? "Market" : "Limit / SL"}
          </button>
        ))}
      </div>

      {/* Quantity Input */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="order-qty" className="text-slate-400">
            Quantity{" "}
            <span className="text-[11px] text-slate-500">
              (
              {activeModePosition
                ? `${activeModePosition.direction} ${activeModePosition.quantity}`
                : "Flat"}
              )
            </span>
          </label>
          <span className="font-mono text-slate-300">
            LTP: ₹{execPrice > 0 ? formatInr(execPrice) : "--"}
          </span>
        </div>
        <input
          id="order-qty"
          type="number"
          min={1}
          step={1}
          value={qtyInput}
          onChange={(e) => setQtyInput(e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white outline-none focus:border-emerald-500"
        />
        <div className="flex gap-1.5">
          {QTY_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setQtyInput(String(preset))}
              className="flex-1 rounded border border-slate-800 bg-slate-950 py-1 text-[11px] font-mono text-slate-300 hover:border-slate-700 hover:text-white"
            >
              {preset}
            </button>
          ))}
          {maxQty > 0 && (
            <button
              type="button"
              onClick={() => setQtyInput(String(maxQty))}
              title={`Fill max affordable quantity (${maxQty})`}
              className="flex-1 rounded border border-amber-500/30 bg-amber-500/10 py-1 text-[11px] font-mono text-amber-300 hover:bg-amber-500/20"
            >
              Max
            </button>
          )}
        </div>
      </div>

      {/* Limit Price Input */}
      {orderType === "LIMIT" && (
        <div className="flex flex-col gap-1">
          <label htmlFor="limit-price" className="text-xs text-slate-400">
            Trigger Price (₹)
          </label>
          <input
            id="limit-price"
            type="number"
            min={0.05}
            step={0.05}
            value={limitPriceInput}
            onChange={(e) => setLimitPriceInput(e.target.value)}
            placeholder={execPrice > 0 ? execPrice.toFixed(2) : "0.00"}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white outline-none focus:border-emerald-500"
          />
        </div>
      )}

      {/* Margin & Leverage Breakdown */}
      <div className="flex flex-col gap-1 rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-2 text-[11px]">
        <div className="flex items-center justify-between text-slate-400">
          <span>Order Value</span>
          <span className="font-mono font-medium text-slate-200">
            ₹{orderValue > 0 ? formatInr(orderValue) : "0.00"}
          </span>
        </div>
        {isIntraday && (
          <>
            <div className="flex items-center justify-between text-slate-400">
              <span>Margin / Share (¼)</span>
              <span className="font-mono text-amber-300">
                ₹{marginPerShare > 0 ? formatInr(marginPerShare) : "0.00"}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span>Buying Power (4×)</span>
              <span className="font-mono text-slate-200">₹{formatInr(Math.max(0, buyingPower))}</span>
            </div>
          </>
        )}
        <div className="flex items-center justify-between border-t border-slate-800/80 pt-1 text-slate-300">
          <span>{isIntraday ? "Margin Required (25%)" : "Cash Required (100%)"}</span>
          <span className="font-mono font-semibold text-white">
            ₹{requiredMargin > 0 ? formatInr(requiredMargin) : "0.00"}
          </span>
        </div>
      </div>

      {intradayMarginAlert && (
        <p className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-medium text-rose-200">
          Margin Warning: Unrealized loss has reached or exceeded locked MIS margin. Consider squaring off.
        </p>
      )}

      {!isReplayActive && (
        <p className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
          Press <strong>Play</strong> or <strong>Step +1</strong> in 1m Replay to place orders.
        </p>
      )}

      {error && (
        <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
          {error}
        </p>
      )}

      {/* Buy / Sell (or Short Buy / Short Sell) Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => handleAction("BUY")}
          disabled={!canBuy}
          className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <TrendingUp className="h-3.5 w-3.5 shrink-0" />
          <span>{buyButtonLabel}</span>
        </button>
        <button
          type="button"
          onClick={() => handleAction("SELL")}
          disabled={!canSell}
          title={
            !isIntraday && deliveryHeldQty === 0
              ? "Delivery (CNC) is long-only. Switch to Intraday 4× to short sell."
              : undefined
          }
          className="inline-flex items-center justify-center gap-1 rounded-lg bg-rose-600 px-2 py-2.5 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <TrendingDown className="h-3.5 w-3.5 shrink-0" />
          <span>{sellButtonLabel}</span>
        </button>
      </div>

      {/* Pending Limit Orders */}
      {pendingOrders.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t border-slate-800 pt-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Pending Limit Orders ({pendingOrders.length})
          </p>
          <div className="flex max-h-28 flex-col gap-1 overflow-y-auto">
            {pendingOrders.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs"
              >
                <span className="font-mono">
                  <span
                    className={
                      p.side === "BUY" ? "font-semibold text-emerald-400" : "font-semibold text-rose-400"
                    }
                  >
                    {p.side}
                  </span>{" "}
                  <span className="rounded bg-slate-800 px-1 py-0.5 text-[9px] text-amber-300">
                    {p.productType === "INTRADAY" ? "MIS 4×" : "CNC"}
                  </span>{" "}
                  {p.quantity} {p.symbol.replace(".NS", "")} @ ₹{formatInr(p.targetPrice)}
                </span>
                <button
                  type="button"
                  onClick={() => onCancelPendingOrder(p.id)}
                  className="text-slate-500 hover:text-slate-200"
                  title="Cancel pending order"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Positions & Order History Tabs */}
      <div className="flex flex-col gap-2 border-t border-slate-800 pt-3">
        <div className="grid grid-cols-2 rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab("POSITIONS")}
            className={`rounded-md py-1 transition ${
              activeTab === "POSITIONS" ? "bg-slate-800 text-white" : "text-slate-400"
            }`}
          >
            Positions ({positions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("ORDERS")}
            className={`rounded-md py-1 transition ${
              activeTab === "ORDERS" ? "bg-slate-800 text-white" : "text-slate-400"
            }`}
          >
            Orders ({orders.length})
          </button>
        </div>

        <div className="max-h-52 overflow-y-auto">
          {activeTab === "POSITIONS" ? (
            positions.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">No open positions.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {positions.map((pos) => {
                  const ltp =
                    pos.symbol === symbol && currentCandle ? currentCandle.close : pos.avg_price;
                  const pnl = calculateUnrealizedPnl(pos, ltp);
                  const canExit = isReplayActive && !submitting && pos.symbol === symbol;
                  return (
                    <div
                      key={`${pos.symbol}-${pos.product_type}`}
                      className="flex flex-col gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="font-semibold text-slate-200">
                            {pos.symbol.replace(".NS", "")}
                          </span>
                          <span className="font-mono text-slate-400">×{pos.quantity}</span>
                          <span
                            className={`rounded px-1 py-0.5 text-[9px] font-semibold ${
                              pos.product_type === "INTRADAY"
                                ? "bg-amber-500/15 text-amber-300"
                                : "bg-slate-800 text-slate-300"
                            }`}
                          >
                            {pos.product_type === "INTRADAY" ? "MIS 4×" : "CNC"}
                          </span>
                          <span
                            className={`rounded px-1 py-0.5 text-[9px] font-semibold ${
                              pos.direction === "SHORT"
                                ? "bg-rose-500/15 text-rose-300"
                                : "bg-emerald-500/15 text-emerald-300"
                            }`}
                          >
                            {pos.direction}
                          </span>
                        </div>
                        <span
                          className={`font-mono font-semibold ${
                            pnl >= 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {pnl >= 0 ? "+" : "-"}₹{formatInr(Math.abs(pnl))}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono text-slate-500">
                          Avg ₹{formatInr(pos.avg_price)}
                          {pos.product_type === "INTRADAY" &&
                            ` • Margin ₹${formatInr(pos.margin_used)}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSquareOffPosition(pos)}
                          disabled={!canExit}
                          className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {pos.direction === "SHORT" ? "Cover" : "Exit"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : orders.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500">No executed orders yet.</p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {orders.map((ord) => {
                const badge = getActionBadge(ord.order_action ?? ord.side);
                return (
                  <div
                    key={ord.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-xs"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-1">
                        <span className={`font-semibold ${badge.className}`}>{badge.label}</span>
                        <span className="text-slate-200">
                          {ord.quantity} {ord.symbol.replace(".NS", "")}
                        </span>
                        {ord.product_type === "INTRADAY" && (
                          <span className="rounded bg-amber-500/15 px-1 py-0.5 text-[9px] font-semibold text-amber-300">
                            MIS {ord.leverage}×
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-[11px] text-slate-500">
                        {ord.trading_date} • {formatIstTime(ord.candle_timestamp)} IST
                        {ord.realized_pnl !== 0 && (
                          <span
                            className={`ml-1 ${
                              ord.realized_pnl >= 0 ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            ({ord.realized_pnl >= 0 ? "+" : "-"}₹
                            {formatInr(Math.abs(ord.realized_pnl))})
                          </span>
                        )}
                      </p>
                    </div>
                    <span className="font-mono text-slate-200">₹{formatInr(ord.price)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
