"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { calculateUnrealizedPnl } from "@/lib/margin";
import type {
  Candle,
  OrderAction,
  PaperOrder,
  PaperPosition,
  PendingLimitOrder,
} from "@/types/market";

interface BottomBlotterProps {
  symbol: string;
  currentCandle?: Candle;
  isReplayActive: boolean;
  submitting: boolean;
  realizedPnl: number;
  positions: PaperPosition[];
  orders: PaperOrder[];
  pendingOrders: PendingLimitOrder[];
  onSquareOffPosition: (position: PaperPosition) => Promise<void>;
  onCancelPendingOrder: (id: string) => void;
}

type BlotterTab = "POSITIONS" | "PENDING" | "ORDERS" | "STATS";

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
      return { label: "SHORT SELL", className: "bg-bear/12 text-bear-bright border-bear/25" };
    case "SHORT_BUY":
      return { label: "COVER", className: "bg-cyan/12 text-cyan border-cyan/25" };
    case "SELL":
      return { label: "SELL", className: "bg-bear/12 text-bear-bright border-bear/25" };
    default:
      return { label: "BUY", className: "bg-bull/12 text-bull-bright border-bull/25" };
  }
}

export default function BottomBlotter({
  symbol,
  currentCandle,
  isReplayActive,
  submitting,
  realizedPnl,
  positions,
  orders,
  pendingOrders,
  onSquareOffPosition,
  onCancelPendingOrder,
}: BottomBlotterProps) {
  const [expanded, setExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState<BlotterTab>("POSITIONS");

  const stats = useMemo(() => {
    const closingOrders = orders.filter((o) => o.realized_pnl !== 0);
    const wins = closingOrders.filter((o) => o.realized_pnl > 0).length;
    const winRate =
      closingOrders.length > 0 ? Math.round((wins / closingOrders.length) * 100) : null;
    const totalMargin = positions
      .filter((p) => p.product_type === "INTRADAY")
      .reduce((sum, p) => sum + p.margin_used, 0);

    return {
      totalOrders: orders.length,
      closingCount: closingOrders.length,
      wins,
      winRate,
      totalMargin,
    };
  }, [orders, positions]);

  const tabs: Array<{ id: BlotterTab; label: string; count?: number }> = [
    { id: "POSITIONS", label: "Positions", count: positions.length },
    { id: "PENDING", label: "Pending Limits", count: pendingOrders.length },
    { id: "ORDERS", label: "Trade History", count: orders.length },
    { id: "STATS", label: "Session Stats" },
  ];

  return (
    <section
      aria-label="Trading blotter"
      className="flex shrink-0 flex-col border-t border-border-subtle bg-surface"
    >
      {/* Header / Tab Bar */}
      <div className="flex h-9 items-center justify-between border-b border-border-subtle px-2 sm:px-3">
        <div
          role="tablist"
          aria-label="Blotter views"
          className="flex h-full items-center gap-1 overflow-x-auto"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (!expanded) setExpanded(true);
                }}
                className={`relative inline-flex h-full shrink-0 cursor-pointer items-center gap-1.5 px-2.5 text-[11px] font-semibold transition-colors ${
                  isActive
                    ? "text-text-primary"
                    : "text-text-muted hover:text-text-secondary"
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.count === "number" && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] leading-none ${
                      isActive
                        ? "bg-elevated text-text-primary"
                        : "bg-inset text-text-muted"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="bg-gradient-accent absolute right-0 bottom-0 left-0 h-[2px]"
                  />
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          aria-label={expanded ? "Collapse blotter panel" : "Expand blotter panel"}
          className="ml-2 inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-text-muted transition-colors hover:bg-elevated hover:text-text-primary"
        >
          {expanded ? (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Collapsible Content */}
      {expanded && (
        <div className="h-[156px] overflow-auto bg-canvas/40">
          {activeTab === "POSITIONS" &&
            (positions.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-text-muted">
                No open positions yet. Start replay and place a paper trade from the Order Ticket.
              </div>
            ) : (
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-surface text-[11px] font-medium text-text-muted">
                  <tr className="border-b border-border-subtle">
                    <th className="px-3 py-2">Symbol</th>
                    <th className="px-3 py-2">Mode</th>
                    <th className="px-3 py-2">Side</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Avg Price</th>
                    <th className="px-3 py-2 text-right">LTP</th>
                    <th className="px-3 py-2 text-right">Margin</th>
                    <th className="px-3 py-2 text-right">Unrealized P&L</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle/70">
                  {positions.map((pos) => {
                    const ltp =
                      pos.symbol === symbol && currentCandle ? currentCandle.close : pos.avg_price;
                    const pnl = calculateUnrealizedPnl(pos, ltp);
                    const canExit = isReplayActive && !submitting && pos.symbol === symbol;
                    return (
                      <tr
                        key={`${pos.symbol}-${pos.product_type}`}
                        className="transition-colors hover:bg-elevated/40"
                      >
                        <td className="px-3 py-2 font-semibold text-text-primary">
                          {pos.symbol.replace(".NS", "")}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-flex rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
                              pos.product_type === "INTRADAY"
                                ? "border-amber/30 bg-amber/10 text-amber"
                                : "border-border-default bg-inset text-text-secondary"
                            }`}
                          >
                            {pos.product_type === "INTRADAY" ? "MIS 4×" : "CNC"}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-flex rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
                              pos.direction === "SHORT"
                                ? "border-bear/25 bg-bear/12 text-bear-bright"
                                : "border-bull/25 bg-bull/12 text-bull-bright"
                            }`}
                          >
                            {pos.direction}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-text-primary">
                          {pos.quantity}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-text-secondary">
                          ₹{formatInr(pos.avg_price)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-text-primary">
                          ₹{formatInr(ltp)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-text-secondary">
                          {pos.product_type === "INTRADAY"
                            ? `₹${formatInr(pos.margin_used)}`
                            : "—"}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono font-semibold ${
                            pnl >= 0 ? "text-bull-bright" : "text-bear-bright"
                          }`}
                        >
                          {pnl >= 0 ? "+" : "-"}₹{formatInr(Math.abs(pnl))}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => onSquareOffPosition(pos)}
                            disabled={!canExit}
                            className="cursor-pointer rounded-md border border-border-default bg-elevated px-2.5 py-1 text-[11px] font-semibold text-text-primary transition-colors hover:border-border-strong hover:bg-border-default disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {pos.direction === "SHORT" ? "Cover" : "Exit"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ))}

          {activeTab === "PENDING" &&
            (pendingOrders.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-text-muted">
                No pending limit or stop-loss orders queued for this session.
              </div>
            ) : (
              <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-surface text-[11px] font-medium text-text-muted">
                  <tr className="border-b border-border-subtle">
                    <th className="px-3 py-2">Symbol</th>
                    <th className="px-3 py-2">Mode</th>
                    <th className="px-3 py-2">Side</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Trigger Price</th>
                    <th className="px-3 py-2 text-right">Cancel</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle/70">
                  {pendingOrders.map((p) => (
                    <tr key={p.id} className="hover:bg-elevated/40">
                      <td className="px-3 py-2 font-semibold text-text-primary">
                        {p.symbol.replace(".NS", "")}
                      </td>
                      <td className="px-3 py-2">
                        <span className="rounded border border-amber/30 bg-amber/10 px-1.5 py-0.5 text-[11px] font-semibold text-amber">
                          {p.productType === "INTRADAY" ? "MIS 4×" : "CNC"}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`font-semibold ${
                            p.side === "BUY" ? "text-bull-bright" : "text-bear-bright"
                          }`}
                        >
                          {p.side}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-text-primary">
                        {p.quantity}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-text-primary">
                        ₹{formatInr(p.targetPrice)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => onCancelPendingOrder(p.id)}
                          aria-label={`Cancel pending ${p.side} order for ${p.symbol}`}
                          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-text-muted transition-colors hover:bg-bear/15 hover:text-bear-bright"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}

          {activeTab === "ORDERS" &&
            (orders.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-text-muted">
                No executed trades yet.
              </div>
            ) : (
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-surface text-[11px] font-medium text-text-muted">
                  <tr className="border-b border-border-subtle">
                    <th className="px-3 py-2">Time (IST)</th>
                    <th className="px-3 py-2">Symbol</th>
                    <th className="px-3 py-2">Action</th>
                    <th className="px-3 py-2">Mode</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Fill Price</th>
                    <th className="px-3 py-2 text-right">Realized P&L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle/70">
                  {orders.map((ord) => {
                    const badge = getActionBadge(ord.order_action ?? ord.side);
                    return (
                      <tr key={ord.id} className="hover:bg-elevated/40">
                        <td className="px-3 py-2 font-mono text-text-muted">
                          {ord.trading_date} · {formatIstTime(ord.candle_timestamp)}
                        </td>
                        <td className="px-3 py-2 font-semibold text-text-primary">
                          {ord.symbol.replace(".NS", "")}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-flex rounded border px-1.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-text-secondary">
                          {ord.product_type === "INTRADAY" ? `MIS ${ord.leverage}×` : "CNC"}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-text-primary">
                          {ord.quantity}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-text-primary">
                          ₹{formatInr(ord.price)}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono font-semibold ${
                            ord.realized_pnl === 0
                              ? "text-text-muted"
                              : ord.realized_pnl > 0
                                ? "text-bull-bright"
                                : "text-bear-bright"
                          }`}
                        >
                          {ord.realized_pnl === 0
                            ? "—"
                            : `${ord.realized_pnl > 0 ? "+" : "-"}₹${formatInr(
                                Math.abs(ord.realized_pnl)
                              )}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ))}

          {activeTab === "STATS" && (
            <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
              <div className="rounded-xl border border-border-subtle bg-surface p-3">
                <p className="text-[11px] font-medium text-text-muted">Total Realized P&L</p>
                <p
                  className={`mt-1 font-mono text-lg font-semibold ${
                    realizedPnl >= 0 ? "text-bull-bright" : "text-bear-bright"
                  }`}
                >
                  {realizedPnl >= 0 ? "+" : "-"}₹{formatInr(Math.abs(realizedPnl))}
                </p>
              </div>
              <div className="rounded-xl border border-border-subtle bg-surface p-3">
                <p className="text-[11px] font-medium text-text-muted">Executed Orders</p>
                <p className="mt-1 font-mono text-lg font-semibold text-text-primary">
                  {stats.totalOrders}
                </p>
              </div>
              <div className="rounded-xl border border-border-subtle bg-surface p-3">
                <p className="text-[11px] font-medium text-text-muted">Win Rate (Closed)</p>
                <p className="mt-1 font-mono text-lg font-semibold text-text-primary">
                  {stats.winRate === null ? "—" : `${stats.winRate}%`}
                </p>
                <p className="mt-0.5 text-[11px] text-text-muted">
                  {stats.wins} wins / {stats.closingCount} exits
                </p>
              </div>
              <div className="rounded-xl border border-border-subtle bg-surface p-3">
                <p className="text-[11px] font-medium text-text-muted">MIS Margin Locked</p>
                <p className="mt-1 font-mono text-lg font-semibold text-amber">
                  ₹{formatInr(stats.totalMargin)}
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
