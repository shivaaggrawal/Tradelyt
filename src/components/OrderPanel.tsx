"use client";

import { useMemo, useState } from "react";
import { RotateCcw, TrendingDown, TrendingUp, Wallet, X } from "lucide-react";
import type {
  Candle,
  OrderSide,
  PaperOrder,
  PaperPosition,
  PendingLimitOrder,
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
  onMarketOrder: (side: OrderSide, quantity: number) => Promise<void>;
  onPlaceLimitOrder: (side: OrderSide, quantity: number, targetPrice: number) => void;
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
  onCancelPendingOrder,
  onResetPortfolio,
}: OrderPanelProps) {
  const [orderType, setOrderType] = useState<"MARKET" | "LIMIT">("MARKET");
  const [qtyInput, setQtyInput] = useState<string>("10");
  const [limitPriceInput, setLimitPriceInput] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"POSITIONS" | "ORDERS">("POSITIONS");

  const quantity = Math.max(0, Math.floor(Number(qtyInput) || 0));
  const execPrice = currentCandle?.close ?? 0;
  const targetPrice = Number(limitPriceInput) || 0;
  const effectivePrice = orderType === "MARKET" ? execPrice : targetPrice;
  const estimatedValue = quantity * effectivePrice;

  const activePosition = useMemo(
    () => positions.find((p) => p.symbol === symbol),
    [positions, symbol]
  );
  const heldQty = activePosition?.quantity ?? 0;

  const activeUnrealizedPnl = useMemo(() => {
    if (!activePosition || !currentCandle) return 0;
    return (currentCandle.close - activePosition.avg_price) * activePosition.quantity;
  }, [activePosition, currentCandle]);

  const canBuy =
    isReplayActive &&
    !submitting &&
    quantity > 0 &&
    effectivePrice > 0 &&
    estimatedValue <= cashBalance;

  const canSell =
    isReplayActive &&
    !submitting &&
    quantity > 0 &&
    effectivePrice > 0 &&
    heldQty >= quantity;

  const handleAction = async (side: OrderSide) => {
    if (orderType === "MARKET") {
      await onMarketOrder(side, quantity);
    } else {
      onPlaceLimitOrder(side, quantity, targetPrice);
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
          <p className="text-slate-400">Cash Balance</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-white">
            ₹{formatInr(cashBalance)}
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
          <p className="text-slate-400">Held ({symbol.replace(".NS", "")})</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-slate-200">
            {heldQty} qty
          </p>
        </div>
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
            Quantity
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

      {/* Estimated Value & Replay Hint */}
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>Est. Order Value</span>
        <span className="font-mono font-medium text-slate-200">
          ₹{estimatedValue > 0 ? formatInr(estimatedValue) : "0.00"}
        </span>
      </div>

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

      {/* Buy / Sell Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => handleAction("BUY")}
          disabled={!canBuy}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <TrendingUp className="h-4 w-4" />
          {orderType === "MARKET" ? "Buy" : "Limit Buy"}
        </button>
        <button
          type="button"
          onClick={() => handleAction("SELL")}
          disabled={!canSell}
          title={heldQty === 0 ? "Long-only mode: buy shares before selling" : undefined}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <TrendingDown className="h-4 w-4" />
          {orderType === "MARKET" ? "Sell" : "Limit Sell"}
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

        <div className="max-h-48 overflow-y-auto">
          {activeTab === "POSITIONS" ? (
            positions.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">No open positions.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {positions.map((pos) => {
                  const ltp = pos.symbol === symbol && currentCandle ? currentCandle.close : pos.avg_price;
                  const pnl = (ltp - pos.avg_price) * pos.quantity;
                  return (
                    <div
                      key={pos.symbol}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-200">
                          {pos.symbol.replace(".NS", "")}{" "}
                          <span className="font-mono text-slate-400">×{pos.quantity}</span>
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          Avg ₹{formatInr(pos.avg_price)}
                        </p>
                      </div>
                      <span
                        className={`font-mono font-semibold ${
                          pnl >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {pnl >= 0 ? "+" : "-"}₹{formatInr(Math.abs(pnl))}
                      </span>
                    </div>
                  );
                })}
              </div>
            )
          ) : orders.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500">No executed orders yet.</p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-xs"
                >
                  <div>
                    <span
                      className={`font-semibold ${
                        ord.side === "BUY" ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {ord.side}
                    </span>{" "}
                    <span className="text-slate-200">
                      {ord.quantity} {ord.symbol.replace(".NS", "")}
                    </span>
                    <p className="font-mono text-[11px] text-slate-500">
                      {ord.trading_date} • {formatIstTime(ord.candle_timestamp)} IST
                    </p>
                  </div>
                  <span className="font-mono text-slate-200">₹{formatInr(ord.price)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
