import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowUpRight,
  Briefcase,
  History,
  Layers,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import AuthHeaderControls from "@/components/AuthHeaderControls";
import DashboardActions from "@/components/DashboardActions";
import { getAuthenticatedUser, loadPortfolio } from "@/lib/paperPortfolio";
import type { OrderAction } from "@/types/market";

export const dynamic = "force-dynamic";

function formatInr(val: number): string {
  return val.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatIstDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function getActionBadge(action: OrderAction): { label: string; className: string } {
  switch (action) {
    case "SHORT_SELL":
      return {
        label: "SHORT SELL",
        className: "border-bear/25 bg-bear/12 text-bear-bright",
      };
    case "SHORT_BUY":
      return {
        label: "COVER",
        className: "border-cyan/25 bg-cyan/12 text-cyan",
      };
    case "SELL":
      return {
        label: "SELL",
        className: "border-bear/25 bg-bear/12 text-bear-bright",
      };
    default:
      return {
        label: "BUY",
        className: "border-bull/25 bg-bull/12 text-bull-bright",
      };
  }
}

export default async function DashboardPage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?next=/dashboard");
  }

  const { wallet, positions, orders, totalRealizedPnl, totalMarginUsed } =
    await loadPortfolio(user.id);

  const meta = user.user_metadata ?? {};
  const initialUser = {
    email: user.email,
    name:
      (typeof meta.full_name === "string" && meta.full_name) ||
      (typeof meta.name === "string" && meta.name) ||
      user.email?.split("@")[0] ||
      "Trader",
    avatarUrl:
      (typeof meta.avatar_url === "string" && meta.avatar_url) ||
      (typeof meta.picture === "string" && meta.picture) ||
      undefined,
  };

  const longCount = positions.filter((p) => p.direction === "LONG").length;
  const shortCount = positions.filter((p) => p.direction === "SHORT").length;
  const deliveryCostBasis = positions
    .filter((p) => p.product_type === "DELIVERY")
    .reduce((sum, p) => sum + p.avg_price * p.quantity, 0);

  return (
    <div className="min-h-dvh bg-canvas text-text-primary">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface/95 backdrop-blur-md">
        <span
          aria-hidden="true"
          className="bg-gradient-accent pointer-events-none block h-[2px] w-full opacity-85"
        />
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="font-display text-[15px] font-bold tracking-[-0.04em] text-text-primary transition-opacity hover:opacity-85"
            >
              traydelyt<sup className="ml-0.5 text-[8px] font-normal text-text-muted">™</sup>
            </Link>
            <span className="h-4 w-px bg-border-subtle" aria-hidden="true" />
            <span className="text-xs font-medium text-text-muted">Portfolio Dashboard</span>
          </div>

          <AuthHeaderControls initialUser={initialUser} />
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        {/* Page Heading & Actions */}
        <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-brand">
              Paper Trading Account
            </p>
            <h1 className="font-display mt-1 text-2xl font-bold tracking-[-0.03em] text-text-primary sm:text-3xl">
              Welcome back, {initialUser.name?.split(" ")[0] || "Trader"}
            </h1>
            <p className="mt-1 text-xs text-text-muted">
              {user.email} · Synced securely via Supabase
            </p>
          </div>
          <DashboardActions />
        </section>

        {/* Summary Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border-subtle bg-surface p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-text-muted">Available Virtual Cash</span>
              <Wallet className="h-4 w-4 text-brand" aria-hidden="true" />
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-text-primary">
              ₹{formatInr(wallet.cash_balance)}
            </p>
            <p className="mt-1 text-[11px] text-text-muted">Starting capital ₹1,00,000.00</p>
          </div>

          <div className="rounded-xl border border-border-subtle bg-surface p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-text-muted">Margin Used</span>
              <Layers className="h-4 w-4 text-violet" aria-hidden="true" />
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-text-primary">
              ₹{formatInr(totalMarginUsed)}
            </p>
            <p className="mt-1 text-[11px] text-text-muted">
              CNC value ₹{formatInr(deliveryCostBasis)}
            </p>
          </div>

          <div className="rounded-xl border border-border-subtle bg-surface p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-text-muted">Total Realized P&amp;L</span>
              {totalRealizedPnl >= 0 ? (
                <TrendingUp className="h-4 w-4 text-bull-bright" aria-hidden="true" />
              ) : (
                <TrendingDown className="h-4 w-4 text-bear-bright" aria-hidden="true" />
              )}
            </div>
            <p
              className={`mt-3 font-mono text-2xl font-bold ${
                totalRealizedPnl > 0
                  ? "text-bull-bright"
                  : totalRealizedPnl < 0
                    ? "text-bear-bright"
                    : "text-text-primary"
              }`}
            >
              {totalRealizedPnl > 0 ? "+" : totalRealizedPnl < 0 ? "-" : ""}₹
              {formatInr(Math.abs(totalRealizedPnl))}
            </p>
            <p className="mt-1 text-[11px] text-text-muted">
              Across {orders.length} executed {orders.length === 1 ? "order" : "orders"}
            </p>
          </div>

          <div className="rounded-xl border border-border-subtle bg-surface p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-text-muted">Open Positions</span>
              <Briefcase className="h-4 w-4 text-cyan" aria-hidden="true" />
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-text-primary">
              {positions.length}
            </p>
            <p className="mt-1 text-[11px] text-text-muted">
              {longCount} Long · {shortCount} Short
            </p>
          </div>
        </section>

        {/* Open Positions Table */}
        <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
          <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
            <div className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-brand" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-text-primary">Open Positions</h2>
              <span className="rounded-full bg-elevated px-2 py-0.5 font-mono text-[10px] text-text-muted">
                {positions.length}
              </span>
            </div>
          </div>

          {positions.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
              <p className="text-sm font-medium text-text-secondary">No open positions</p>
              <p className="mt-1 text-xs text-text-muted">
                Launch the replay terminal to open your first delivery or intraday trade.
              </p>
              <Link
                href="/trade"
                className="mt-4 inline-flex h-8 items-center gap-1 rounded-lg border border-border-default bg-inset px-3 text-xs font-medium text-text-primary transition-colors hover:border-brand/50 hover:text-brand"
              >
                Go to /trade
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-border-subtle bg-inset/60 font-mono text-[10px] uppercase tracking-wider text-text-muted">
                  <tr>
                    <th className="px-5 py-3 font-medium">Symbol</th>
                    <th className="px-4 py-3 font-medium">Product</th>
                    <th className="px-4 py-3 font-medium">Direction</th>
                    <th className="px-4 py-3 text-right font-medium">Quantity</th>
                    <th className="px-4 py-3 text-right font-medium">Avg Entry Price</th>
                    <th className="px-4 py-3 text-right font-medium">Margin Used</th>
                    <th className="px-5 py-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {positions.map((pos) => (
                    <tr
                      key={`${pos.symbol}-${pos.product_type}`}
                      className="transition-colors hover:bg-elevated/40"
                    >
                      <td className="px-5 py-3.5 font-mono font-semibold text-text-primary">
                        {pos.symbol.replace(".NS", "")}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                            pos.product_type === "INTRADAY"
                              ? "border-violet/30 bg-violet/15 text-violet"
                              : "border-border-default bg-elevated text-text-secondary"
                          }`}
                        >
                          {pos.product_type}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`font-mono text-[11px] font-semibold ${
                            pos.direction === "SHORT" ? "text-bear-bright" : "text-bull-bright"
                          }`}
                        >
                          {pos.direction}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-text-primary">
                        {pos.quantity}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-text-primary">
                        ₹{formatInr(pos.avg_price)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-text-secondary">
                        {pos.product_type === "INTRADAY"
                          ? `₹${formatInr(pos.margin_used)}`
                          : "—"}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          href={`/trade?symbol=${encodeURIComponent(pos.symbol)}`}
                          className="inline-flex items-center gap-1 rounded-md border border-border-default bg-inset px-2.5 py-1 text-[11px] font-medium text-text-secondary transition-colors hover:border-brand/50 hover:text-brand"
                        >
                          Trade
                          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Order / Transaction History Table */}
        <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
          <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-violet" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-text-primary">
                Order &amp; Transaction History
              </h2>
              <span className="rounded-full bg-elevated px-2 py-0.5 font-mono text-[10px] text-text-muted">
                {orders.length}
              </span>
            </div>
            <span className="font-mono text-[10px] text-text-muted">Timestamps in IST</span>
          </div>

          {orders.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="text-sm font-medium text-text-secondary">No executed orders yet</p>
              <p className="mt-1 text-xs text-text-muted">
                Your buy, sell, short-sell, and cover executions will appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-border-subtle bg-inset/60 font-mono text-[10px] uppercase tracking-wider text-text-muted">
                  <tr>
                    <th className="px-5 py-3 font-medium">Timestamp (IST)</th>
                    <th className="px-4 py-3 font-medium">Symbol</th>
                    <th className="px-4 py-3 font-medium">Side</th>
                    <th className="px-4 py-3 font-medium">Product</th>
                    <th className="px-4 py-3 text-right font-medium">Qty</th>
                    <th className="px-4 py-3 text-right font-medium">Executed Price</th>
                    <th className="px-4 py-3 text-right font-medium">Total Value</th>
                    <th className="px-5 py-3 text-right font-medium">Realized P&amp;L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {orders.map((order) => {
                    const badge = getActionBadge(order.order_action);
                    const totalValue = order.quantity * order.price;
                    return (
                      <tr key={order.id} className="transition-colors hover:bg-elevated/40">
                        <td className="px-5 py-3 font-mono text-[11px] text-text-secondary">
                          {formatIstDateTime(order.created_at)}
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-text-primary">
                          {order.symbol.replace(".NS", "")}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-text-secondary">
                          {order.product_type}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">
                          {order.quantity}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">
                          ₹{formatInr(order.price)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-text-secondary">
                          ₹{formatInr(totalValue)}
                        </td>
                        <td className="px-5 py-3 text-right font-mono">
                          {order.realized_pnl !== 0 ? (
                            <span
                              className={
                                order.realized_pnl > 0 ? "text-bull-bright" : "text-bear-bright"
                              }
                            >
                              {order.realized_pnl > 0 ? "+" : "-"}₹
                              {formatInr(Math.abs(order.realized_pnl))}
                            </span>
                          ) : (
                            <span className="text-text-muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
