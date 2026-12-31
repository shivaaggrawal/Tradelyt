"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import AuthHeaderControls from "@/components/AuthHeaderControls";
import BottomBlotter from "@/components/BottomBlotter";
import OrderPanel from "@/components/OrderPanel";
import ReplayControls, { type ReplaySpeed } from "@/components/ReplayControls";
import TimelineBar from "@/components/TimelineBar";
import {
  executeGuestOrder,
  loadGuestPortfolio,
  type GuestPortfolioState,
} from "@/lib/guestPortfolio";
import { createClient as createBrowserSupabaseClient } from "@/lib/supabase/client";
import {
  TIMELINE_TIMEFRAME_MAP,
  type Candle,
  type OrderSide,
  type PaperOrder,
  type PaperPosition,
  type PendingLimitOrder,
  type ProductType,
  type Stock,
  type TimelineRange,
  type TradeMarker,
} from "@/types/market";

const ChartCanvas = dynamic(() => import("@/components/ChartCanvas"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[340px] w-full items-center justify-center bg-canvas text-xs text-text-muted lg:h-full lg:min-h-[220px]">
      Initializing chart engine...
    </div>
  ),
});

function formatPrice(val?: number): string {
  if (val === undefined || Number.isNaN(val)) return "--";
  return val.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatInrCompact(val: number): string {
  return val.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

export default function TradeTerminalPage() {
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [tradingDates, setTradingDates] = useState<string[]>([]);
  const [selectedSymbol, setSelectedSymbol] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [timelineRange, setTimelineRange] = useState<TimelineRange>("1D");
  const timeframe = TIMELINE_TIMEFRAME_MAP[timelineRange];
  const is1D = timelineRange === "1D";

  const [allCandles, setAllCandles] = useState<Candle[]>([]);
  const [replayIndex, setReplayIndex] = useState<number>(0);
  const [isPreviewing, setIsPreviewing] = useState<boolean>(true);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<ReplaySpeed>(1);

  const [loadingMeta, setLoadingMeta] = useState<boolean>(true);
  const [loadingCandles, setLoadingCandles] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Command palette (⌘K) symbol search modal
  const [symbolModalOpen, setSymbolModalOpen] = useState<boolean>(false);
  const [symbolQuery, setSymbolQuery] = useState<string>("");
  const symbolInputRef = useRef<HTMLInputElement | null>(null);

  // Mobile order sheet drawer
  const [mobileTicketOpen, setMobileTicketOpen] = useState<boolean>(false);

  const candlesCacheRef = useRef<Map<string, { candles: Candle[]; resolvedDate: string | null }>>(
    new Map()
  );
  const symbolDatesCacheRef = useRef<Map<string, string[]>>(new Map());

  // Paper Trading state (Supabase when signed in, localStorage when Guest)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const guestStateRef = useRef<GuestPortfolioState | null>(null);
  const [cashBalance, setCashBalance] = useState<number>(100000);
  const [realizedPnl, setRealizedPnl] = useState<number>(0);
  const [positions, setPositions] = useState<PaperPosition[]>([]);
  const [orders, setOrders] = useState<PaperOrder[]>([]);
  const [pendingOrders, setPendingOrders] = useState<PendingLimitOrder[]>([]);
  const [orderSubmitting, setOrderSubmitting] = useState<boolean>(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  const eodSquaredRef = useRef<Set<string>>(new Set());
  const triggeredOrderIdsRef = useRef<Set<string>>(new Set());

  // Resolve auth state and load either Supabase portfolio or client-only localStorage guest portfolio
  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    let active = true;

    const applyGuestPortfolio = () => {
      const guest = loadGuestPortfolio();
      guestStateRef.current = guest;
      setIsAuthenticated(false);
      setCashBalance(guest.cashBalance);
      setPositions(guest.positions);
      setOrders(guest.orders);
      setRealizedPnl(guest.totalRealizedPnl);
      setAuthReady(true);
    };

    const loadAuthenticatedPortfolio = async () => {
      try {
        const res = await fetch("/api/paper/portfolio");
        if (!res.ok) {
          if (active) applyGuestPortfolio();
          return;
        }
        const data = await res.json();
        if (!active) return;
        setIsAuthenticated(true);
        guestStateRef.current = null;
        if (data.wallet) setCashBalance(Number(data.wallet.cash_balance));
        if (Array.isArray(data.positions)) setPositions(data.positions);
        if (Array.isArray(data.orders)) setOrders(data.orders);
        if (typeof data.totalRealizedPnl === "number") setRealizedPnl(data.totalRealizedPnl);
        setAuthReady(true);
      } catch {
        if (active) applyGuestPortfolio();
      }
    };

    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!active) return;
        if (data.user) {
          void loadAuthenticatedPortfolio();
        } else {
          applyGuestPortfolio();
        }
      })
      .catch(() => {
        if (active) applyGuestPortfolio();
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (session?.user) {
        void loadAuthenticatedPortfolio();
      } else {
        applyGuestPortfolio();
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // Load stocks & valid trading dates on mount
  useEffect(() => {
    let active = true;
    async function fetchMetadata() {
      setLoadingMeta(true);
      setError(null);
      try {
        const res = await fetch("/api/stocks");
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load stocks");
        if (!active) return;

        const loadedStocks: Stock[] = data.stocks ?? [];
        const loadedDates: string[] = data.tradingDates ?? [];
        setStocks(loadedStocks);
        setTradingDates(loadedDates);

        if (loadedStocks.length > 0) {
          const requestedSymbol =
            typeof window !== "undefined"
              ? new URLSearchParams(window.location.search).get("symbol")?.trim()
              : null;
          const defaultStock =
            (requestedSymbol && loadedStocks.find((s) => s.symbol === requestedSymbol)) ||
            loadedStocks.find((s) => s.symbol === "RELIANCE.NS") ||
            loadedStocks[0];
          setSelectedSymbol(defaultStock.symbol);
        }
        if (loadedDates.length > 0) {
          setSelectedDate(loadedDates[0]);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load metadata");
        }
      } finally {
        if (active) setLoadingMeta(false);
      }
    }
    fetchMetadata();
    return () => {
      active = false;
    };
  }, []);

  // Load valid 1m trading dates whenever selected stock changes
  useEffect(() => {
    if (!selectedSymbol) return;

    const cached = symbolDatesCacheRef.current.get(selectedSymbol);
    if (cached) {
      setTradingDates(cached);
      setSelectedDate((prev) => (cached.includes(prev) ? prev : cached[0] ?? ""));
      return;
    }

    const controller = new AbortController();
    let active = true;

    async function fetchSymbolDates() {
      try {
        const res = await fetch(`/api/stocks?symbol=${encodeURIComponent(selectedSymbol)}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok || !active) return;

        const dates: string[] = Array.isArray(data.tradingDates) ? data.tradingDates : [];
        symbolDatesCacheRef.current.set(selectedSymbol, dates);
        setTradingDates(dates);
        setSelectedDate((prev) => (dates.includes(prev) ? prev : dates[0] ?? ""));
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }

    fetchSymbolDates();
    return () => {
      active = false;
      controller.abort();
    };
  }, [selectedSymbol]);

  // Load candles whenever symbol, timeline range, or (for 1D) date changes
  useEffect(() => {
    if (!selectedSymbol) return;

    const cacheKey = is1D
      ? `${selectedSymbol}|1D|${selectedDate || "latest"}`
      : `${selectedSymbol}|${timelineRange}`;

    const cached = candlesCacheRef.current.get(cacheKey);
    if (cached) {
      setIsPlaying(false);
      setError(null);
      setAllCandles(cached.candles);
      setIsPreviewing(true);
      setReplayIndex(0);
      if (is1D && !selectedDate && cached.resolvedDate) {
        setSelectedDate(cached.resolvedDate);
      }
      setLoadingCandles(false);
      return;
    }

    const controller = new AbortController();
    let active = true;

    async function fetchCandles() {
      setLoadingCandles(true);
      setIsPlaying(false);
      setError(null);
      try {
        const params = new URLSearchParams({
          symbol: selectedSymbol,
          range: timelineRange,
        });
        if (is1D && selectedDate) {
          params.set("date", selectedDate);
        }
        const res = await fetch(`/api/candles?${params.toString()}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load candles");
        if (!active) return;

        const loaded: Candle[] = data.candles ?? [];
        const resolvedDate: string | null = data.resolvedDate ?? null;

        candlesCacheRef.current.set(cacheKey, { candles: loaded, resolvedDate });
        if (is1D && resolvedDate) {
          candlesCacheRef.current.set(`${selectedSymbol}|1D|${resolvedDate}`, {
            candles: loaded,
            resolvedDate,
          });
        }

        setAllCandles(loaded);
        setIsPreviewing(true);
        setReplayIndex(0);
        if (is1D && !selectedDate && resolvedDate) {
          setSelectedDate(resolvedDate);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load candles");
          setAllCandles([]);
        }
      } finally {
        if (active) setLoadingCandles(false);
      }
    }

    fetchCandles();
    return () => {
      active = false;
      controller.abort();
    };
  }, [selectedSymbol, timelineRange, selectedDate, is1D]);

  // Replay timer loop (1D only)
  useEffect(() => {
    if (!isPlaying || isPreviewing || !is1D || allCandles.length === 0) return;

    const intervalMs = Math.max(50, Math.round(1000 / speed));
    const timer = setInterval(() => {
      setReplayIndex((prev) => {
        if (prev >= allCandles.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [isPlaying, isPreviewing, speed, is1D, allCandles.length]);

  const visibleCandles = useMemo(() => {
    if (allCandles.length === 0) return [];
    if (!is1D || isPreviewing) return allCandles;
    return allCandles.slice(0, replayIndex + 1);
  }, [allCandles, replayIndex, is1D, isPreviewing]);

  const currentCandle = visibleCandles[visibleCandles.length - 1];
  const firstCandle = visibleCandles[0];
  const sessionChangePct =
    currentCandle && firstCandle && firstCandle.open > 0
      ? ((currentCandle.close - firstCandle.open) / firstCandle.open) * 100
      : null;

  const isUp = currentCandle ? currentCandle.close >= currentCandle.open : true;
  const isReplayActive = is1D && !isPreviewing && Boolean(currentCandle);

  const selectedStockObj = useMemo(
    () => stocks.find((s) => s.symbol === selectedSymbol),
    [stocks, selectedSymbol]
  );

  const filteredStocks = useMemo(() => {
    const q = symbolQuery.trim().toLowerCase();
    if (!q) return stocks;
    return stocks.filter(
      (s) =>
        s.symbol.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q)
    );
  }, [stocks, symbolQuery]);

  const executeOrder = useCallback(
    async (
      side: OrderSide,
      quantity: number,
      price: number,
      candleTimestamp: number,
      productType: ProductType = "DELIVERY"
    ) => {
      if (!authReady || !selectedSymbol || !selectedDate) return;
      setOrderSubmitting(true);
      setOrderError(null);

      // Client-only Guest Mode (localStorage — zero DB writes)
      if (!isAuthenticated) {
        const currentGuest = guestStateRef.current ?? loadGuestPortfolio();
        const result = executeGuestOrder(currentGuest, {
          symbol: selectedSymbol,
          tradingDate: selectedDate,
          productType,
          side,
          quantity,
          price,
          candleTimestamp,
        });

        if (result.error) {
          setOrderError(result.error);
        } else {
          guestStateRef.current = result.portfolio;
          setCashBalance(result.portfolio.cashBalance);
          setPositions(result.portfolio.positions);
          setOrders(result.portfolio.orders);
          setRealizedPnl(result.portfolio.totalRealizedPnl);
        }
        setOrderSubmitting(false);
        return;
      }

      // Authenticated Mode (Supabase Postgres via server API)
      try {
        const res = await fetch("/api/paper/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            symbol: selectedSymbol,
            tradingDate: selectedDate,
            productType,
            side,
            quantity,
            price,
            candleTimestamp,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Order failed");
        }
        if (data.wallet) setCashBalance(Number(data.wallet.cash_balance));
        if (Array.isArray(data.positions)) setPositions(data.positions);
        if (Array.isArray(data.orders)) setOrders(data.orders);
        if (typeof data.totalRealizedPnl === "number") {
          setRealizedPnl(data.totalRealizedPnl);
        } else if (typeof data.realizedPnl === "number" && data.realizedPnl !== 0) {
          setRealizedPnl((prev) => Number((prev + data.realizedPnl).toFixed(2)));
        }
      } catch (err) {
        setOrderError(err instanceof Error ? err.message : "Order failed");
      } finally {
        setOrderSubmitting(false);
      }
    },
    [authReady, isAuthenticated, selectedSymbol, selectedDate]
  );

  // Trigger pending Limit / Stop-Loss orders when candle range hits targetPrice
  useEffect(() => {
    if (!isReplayActive || !currentCandle || pendingOrders.length === 0) return;

    const triggered = pendingOrders.filter(
      (p) =>
        !triggeredOrderIdsRef.current.has(p.id) &&
        p.symbol === selectedSymbol &&
        currentCandle.low <= p.targetPrice &&
        p.targetPrice <= currentCandle.high
    );

    if (triggered.length === 0) return;

    const triggeredIds = new Set(triggered.map((t) => t.id));
    for (const id of triggeredIds) {
      triggeredOrderIdsRef.current.add(id);
    }
    // Remove immediately before awaiting executeOrder so fast replay ticks cannot re-trigger
    setPendingOrders((prev) => prev.filter((p) => !triggeredIds.has(p.id)));

    const executionTime = currentCandle.time;
    async function runTriggered() {
      for (const order of triggered) {
        await executeOrder(
          order.side,
          order.quantity,
          order.targetPrice,
          executionTime,
          order.productType
        );
      }
    }

    void runTriggered();
  }, [isReplayActive, currentCandle, pendingOrders, selectedSymbol, executeOrder]);

  // EOD Auto Square-Off for open INTRADAY (MIS) positions on the final candle of 1D replay
  useEffect(() => {
    if (!isReplayActive || !currentCandle || allCandles.length === 0) return;
    if (replayIndex !== allCandles.length - 1) return;

    const intradayPos = positions.find(
      (p) => p.symbol === selectedSymbol && p.product_type === "INTRADAY" && p.quantity > 0
    );
    if (!intradayPos) return;

    const eodKey = `${selectedSymbol}|${selectedDate}|${currentCandle.time}`;
    if (eodSquaredRef.current.has(eodKey)) return;
    eodSquaredRef.current.add(eodKey);

    const exitSide: OrderSide = intradayPos.direction === "SHORT" ? "BUY" : "SELL";
    void executeOrder(exitSide, intradayPos.quantity, currentCandle.close, currentCandle.time, "INTRADAY");
  }, [
    isReplayActive,
    currentCandle,
    replayIndex,
    allCandles.length,
    positions,
    selectedSymbol,
    selectedDate,
    executeOrder,
  ]);

  const chartMarkers: TradeMarker[] = useMemo(() => {
    if (!is1D || !selectedSymbol || !selectedDate) return [];
    return orders
      .filter((o) => {
        if (o.symbol !== selectedSymbol || o.trading_date !== selectedDate) return false;
        if (!isPreviewing && currentCandle) {
          return o.candle_timestamp <= currentCandle.time;
        }
        return true;
      })
      .map((o) => ({
        time: o.candle_timestamp,
        side: o.side,
        action: o.order_action,
        price: o.price,
        quantity: o.quantity,
      }));
  }, [orders, selectedSymbol, selectedDate, is1D, isPreviewing, currentCandle]);

  const activePositionLine = useMemo(() => {
    const pos = positions.find((p) => p.symbol === selectedSymbol && p.quantity > 0);
    if (!pos) return null;
    return {
      price: pos.avg_price,
      direction: pos.direction,
      label: `${pos.product_type === "INTRADAY" ? "MIS" : "CNC"} ${pos.direction} ${pos.quantity}`,
    };
  }, [positions, selectedSymbol]);

  const handleTogglePlay = useCallback(() => {
    if (allCandles.length === 0) return;
    if (isPreviewing) {
      setIsPreviewing(false);
      setReplayIndex(0);
      setIsPlaying(true);
      return;
    }
    if (replayIndex >= allCandles.length - 1) return;
    setIsPlaying((prev) => !prev);
  }, [allCandles.length, isPreviewing, replayIndex]);

  const handleStepForward = useCallback(() => {
    if (allCandles.length === 0) return;
    setIsPlaying(false);
    if (isPreviewing) {
      setIsPreviewing(false);
      setReplayIndex(0);
      return;
    }
    setReplayIndex((prev) => Math.min(allCandles.length - 1, prev + 1));
  }, [allCandles.length, isPreviewing]);

  const handleReset = useCallback(() => {
    setIsPlaying(false);
    setIsPreviewing(true);
    setReplayIndex(0);
    eodSquaredRef.current.clear();
  }, []);

  const handleSeek = useCallback(
    (index: number) => {
      if (allCandles.length === 0) return;
      setIsPlaying(false);
      setIsPreviewing(false);
      setReplayIndex(Math.max(0, Math.min(allCandles.length - 1, index)));
    },
    [allCandles.length]
  );

  // Global keyboard shortcuts (⌘K symbol picker, Space Play/Pause, → Step +1, R Reset, Esc close modals)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSymbolModalOpen((prev) => {
          const next = !prev;
          if (next) setSymbolQuery("");
          return next;
        });
        return;
      }

      if (e.key === "Escape") {
        setSymbolModalOpen(false);
        setMobileTicketOpen(false);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (isTyping || !is1D || loadingCandles || allCandles.length === 0) return;

      if (e.code === "Space") {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (!isPlaying) handleStepForward();
      } else if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        handleReset();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [
    is1D,
    isPlaying,
    loadingCandles,
    allCandles.length,
    handleTogglePlay,
    handleStepForward,
    handleReset,
  ]);

  useEffect(() => {
    if (!symbolModalOpen) return;
    const id = setTimeout(() => symbolInputRef.current?.focus(), 0);
    return () => clearTimeout(id);
  }, [symbolModalOpen]);

  const handleMarketOrder = async (
    side: OrderSide,
    quantity: number,
    productType: ProductType
  ) => {
    if (!currentCandle) return;
    await executeOrder(side, quantity, currentCandle.close, currentCandle.time, productType);
  };

  const handlePlaceLimitOrder = (
    side: OrderSide,
    quantity: number,
    targetPrice: number,
    productType: ProductType
  ) => {
    if (!selectedSymbol || quantity <= 0 || targetPrice <= 0) return;
    setOrderError(null);
    setPendingOrders((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        symbol: selectedSymbol,
        productType,
        side,
        quantity,
        targetPrice,
      },
    ]);
  };

  const handleSquareOffPosition = async (position: PaperPosition) => {
    if (!currentCandle || position.symbol !== selectedSymbol) return;
    const exitSide: OrderSide = position.direction === "SHORT" ? "BUY" : "SELL";
    await executeOrder(
      exitSide,
      position.quantity,
      currentCandle.close,
      currentCandle.time,
      position.product_type
    );
  };


  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-text-primary lg:h-dvh lg:overflow-hidden">
      {/* Top Command Bar (52px) */}
      <header className="relative flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-border-subtle bg-surface px-3 sm:px-4">
        <span aria-hidden="true" className="bg-gradient-accent pointer-events-none absolute top-0 right-0 left-0 h-[2px] opacity-85" />
        <div className="flex min-w-0 items-center gap-3">
          {/* Brand */}
          <Link
            href="/"
            className="flex shrink-0 items-center py-1 pr-1 font-display text-[15px] font-bold tracking-[-0.04em] text-text-primary transition-opacity hover:opacity-85"
          >
            tradelyt<sup className="ml-0.5 text-[8px] font-normal text-text-muted">™</sup>
          </Link>

          <span className="hidden h-5 w-px bg-border-subtle sm:block" aria-hidden="true" />

          {/* Symbol Picker Trigger (⌘K) */}
          <button
            type="button"
            onClick={() => {
              setSymbolQuery("");
              setSymbolModalOpen(true);
            }}
            disabled={loadingMeta || stocks.length === 0}
            className="inline-flex h-8 max-w-[260px] cursor-pointer items-center gap-2 rounded-lg border border-border-default bg-inset px-2.5 text-left transition-colors hover:border-border-strong disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-text-muted" aria-hidden="true" />
            <span className="truncate font-mono text-xs font-semibold text-text-primary">
              {selectedSymbol ? selectedSymbol.replace(".NS", "") : "Select symbol"}
            </span>
            {selectedStockObj && (
              <span className="hidden truncate text-[11px] text-text-muted md:inline">
                {selectedStockObj.name}
              </span>
            )}
            <kbd className="ml-1 hidden rounded border border-border-default bg-surface px-1 py-0.5 font-mono text-[10px] text-text-muted lg:inline">
              ⌘K
            </kbd>
          </button>

          {/* Live LTP & Session % */}
          <div className="hidden items-baseline gap-2 md:flex">
            <span className="font-mono text-sm font-semibold text-text-primary">
              ₹{formatPrice(currentCandle?.close)}
            </span>
            {sessionChangePct !== null && (
              <span
                className={`font-mono text-xs font-semibold ${
                  sessionChangePct >= 0 ? "text-bull-bright" : "text-bear-bright"
                }`}
              >
                {sessionChangePct >= 0 ? "+" : ""}
                {sessionChangePct.toFixed(2)}%
              </span>
            )}
          </div>
        </div>

        {/* Right Status & Wallet Summary */}
        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden items-center gap-3 rounded-lg border border-border-subtle bg-inset px-3 py-1 text-[11px] sm:flex">
            <span className="text-text-muted">
              Cash{" "}
              <span className="font-mono font-semibold text-text-primary">
                ₹{formatInrCompact(cashBalance)}
              </span>
            </span>
            <span className="h-3 w-px bg-border-subtle" aria-hidden="true" />
            <span className="text-text-muted">
              P&L{" "}
              <span
                className={`font-mono font-semibold ${
                  realizedPnl >= 0 ? "text-bull-bright" : "text-bear-bright"
                }`}
              >
                {realizedPnl >= 0 ? "+" : "-"}₹{formatInrCompact(Math.abs(realizedPnl))}
              </span>
            </span>
          </div>

          <AuthHeaderControls
            guestBadgeLabel={`Guest (₹${formatInrCompact(cashBalance)})`}
          />
        </div>
      </header>

      {/* Error / Empty Setup Notice */}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 border-b border-bear/30 bg-bear/10 px-4 py-2 text-xs text-bear-bright"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!loadingMeta && stocks.length === 0 && !error && (
        <div className="flex items-center gap-2 border-b border-amber/30 bg-amber/10 px-4 py-2 text-xs text-amber">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            No NSE data found in Supabase yet. Apply <code>supabase/schema.sql</code> and run{" "}
            <code>python scripts/seed_nse_data.py</code> to populate historical candles.
          </span>
        </div>
      )}

      {/* Main Docked Workspace */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Center Column: OHLCV Bar + Chart + Replay Dock + Bottom Blotter */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto lg:border-r lg:border-border-subtle">
          {/* OHLCV Strip & Timeframe Selector */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface/60 px-3 py-2 sm:px-4">
            <TimelineBar
              selectedRange={timelineRange}
              onSelectRange={setTimelineRange}
              disabled={loadingMeta || stocks.length === 0}
            />

            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
              <span className="hidden items-center gap-1.5 text-text-secondary sm:inline-flex">
                <Activity className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                {selectedSymbol ? selectedSymbol.replace(".NS", "") : "—"}
              </span>
              <span>
                <span className="text-text-muted">O </span>
                <span className={isUp ? "text-bull-bright" : "text-bear-bright"}>
                  {formatPrice(currentCandle?.open)}
                </span>
              </span>
              <span>
                <span className="text-text-muted">H </span>
                <span className={isUp ? "text-bull-bright" : "text-bear-bright"}>
                  {formatPrice(currentCandle?.high)}
                </span>
              </span>
              <span>
                <span className="text-text-muted">L </span>
                <span className={isUp ? "text-bull-bright" : "text-bear-bright"}>
                  {formatPrice(currentCandle?.low)}
                </span>
              </span>
              <span>
                <span className="text-text-muted">C </span>
                <span className={isUp ? "text-bull-bright" : "text-bear-bright"}>
                  {formatPrice(currentCandle?.close)}
                </span>
              </span>
              <span className="hidden md:inline">
                <span className="text-text-muted">V </span>
                <span className="text-text-secondary">
                  {currentCandle ? currentCandle.volume.toLocaleString("en-IN") : "--"}
                </span>
              </span>
            </div>
          </div>

          {/* Chart Stage */}
          <main className="relative min-h-[340px] flex-1 overflow-hidden bg-canvas lg:min-h-[220px]">
            {loadingCandles && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-canvas/70 text-xs font-medium text-text-secondary backdrop-blur-[1px]">
                Loading historical candles...
              </div>
            )}
            <ChartCanvas
              candles={visibleCandles}
              timeframe={timeframe}
              range={timelineRange}
              markers={chartMarkers}
              activePositionLine={activePositionLine}
              isReplay={is1D && !isPreviewing}
            />
          </main>

          {/* Historical Replay Controls (1D only) */}
          {is1D && (
            <ReplayControls
              isPlaying={isPlaying}
              isPreviewing={isPreviewing}
              speed={speed}
              currentIndex={replayIndex}
              candles={allCandles}
              markers={chartMarkers}
              selectedDate={selectedDate}
              availableDates={tradingDates}
              disabled={loadingCandles || allCandles.length === 0}
              onTogglePlay={handleTogglePlay}
              onStepForward={handleStepForward}
              onReset={handleReset}
              onSeek={handleSeek}
              onChangeSpeed={setSpeed}
              onSelectDate={setSelectedDate}
            />
          )}

          {/* Collapsible Bottom Blotter */}
          <BottomBlotter
            symbol={selectedSymbol}
            currentCandle={currentCandle}
            isReplayActive={isReplayActive}
            submitting={orderSubmitting}
            realizedPnl={realizedPnl}
            positions={positions}
            orders={orders}
            pendingOrders={pendingOrders}
            onSquareOffPosition={handleSquareOffPosition}
            onCancelPendingOrder={(id) =>
              setPendingOrders((prev) => prev.filter((p) => p.id !== id))
            }
          />
        </div>

        {/* Desktop Right Sidebar Order Ticket (320px) */}
        <div className="hidden w-[320px] shrink-0 lg:block xl:w-[340px]">
          <OrderPanel
            symbol={selectedSymbol}
            currentCandle={currentCandle}
            isReplayActive={isReplayActive}
            cashBalance={cashBalance}
            realizedPnl={realizedPnl}
            positions={positions}
            pendingCount={pendingOrders.length}
            submitting={orderSubmitting}
            error={orderError}
            onMarketOrder={handleMarketOrder}
            onPlaceLimitOrder={handlePlaceLimitOrder}
          />
        </div>
      </div>

      {/* Micro Footer: Disclaimer + Attribution */}
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border-subtle bg-surface px-3 py-1.5 pb-16 text-[11px] text-text-muted sm:px-4 lg:pb-1.5">
        <p>
          Historical/simulated NSE data for educational purposes only. Not investment advice.
        </p>
        <div className="flex items-center gap-3">
          <span className="hidden font-mono text-text-muted lg:inline">
            Shortcuts: <kbd className="rounded border border-border-default px-1">Space</kbd> Play ·{" "}
            <kbd className="rounded border border-border-default px-1">→</kbd> +1m ·{" "}
            <kbd className="rounded border border-border-default px-1">R</kbd> Reset
          </span>
          <a
            href="https://www.tradingview.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-text-secondary underline underline-offset-2 transition-colors hover:text-text-primary"
          >
            TradingView Lightweight Charts
          </a>
        </div>
      </footer>

      {/* Mobile Sticky Bottom Trade Bar (< lg) */}
      <div className="fixed right-0 bottom-0 left-0 z-30 flex items-center justify-between gap-3 border-t border-border-default bg-surface/95 px-4 py-2.5 backdrop-blur lg:hidden">
        <div className="min-w-0">
          <p className="truncate font-mono text-xs font-semibold text-text-primary">
            {selectedSymbol ? selectedSymbol.replace(".NS", "") : "—"} · ₹
            {formatPrice(currentCandle?.close)}
          </p>
          <p className="font-mono text-[11px] text-text-muted">
            Cash ₹{formatInrCompact(cashBalance)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMobileTicketOpen(true)}
          className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[#f4f4f6] px-4 text-xs font-semibold text-[#0d0d11] transition-colors hover:bg-white"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          Order Ticket
        </button>
      </div>

      {/* Mobile Bottom Sheet Order Drawer */}
      {mobileTicketOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-[2px] lg:hidden">
          <button
            type="button"
            aria-label="Close order ticket backdrop"
            className="absolute inset-0 cursor-default"
            onClick={() => setMobileTicketOpen(false)}
          />
          <div className="relative z-10 max-h-[85dvh] w-full overflow-hidden rounded-t-2xl border-t border-border-default bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-border-subtle px-4 py-2.5">
              <span className="text-xs font-semibold text-text-primary">
                Trade {selectedSymbol.replace(".NS", "")}
              </span>
              <button
                type="button"
                onClick={() => setMobileTicketOpen(false)}
                aria-label="Close order ticket"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-text-muted hover:bg-elevated hover:text-text-primary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="max-h-[calc(85dvh-48px)] overflow-y-auto">
              <OrderPanel
                symbol={selectedSymbol}
                currentCandle={currentCandle}
                isReplayActive={isReplayActive}
                cashBalance={cashBalance}
                realizedPnl={realizedPnl}
                positions={positions}
                pendingCount={pendingOrders.length}
                submitting={orderSubmitting}
                error={orderError}
                onMarketOrder={handleMarketOrder}
                onPlaceLimitOrder={handlePlaceLimitOrder}
              />
            </div>
          </div>
        </div>
      )}

      {/* Command Palette Symbol Search Modal (⌘K) */}
      {symbolModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search NSE stocks"
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-20 backdrop-blur-[2px]"
        >
          <button
            type="button"
            aria-label="Close symbol search"
            className="absolute inset-0 cursor-default"
            onClick={() => setSymbolModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md overflow-hidden rounded-xl border border-border-default bg-elevated shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
            <div className="flex items-center gap-2 border-b border-border-subtle px-3.5 py-2.5">
              <Search className="h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
              <input
                ref={symbolInputRef}
                type="text"
                value={symbolQuery}
                onChange={(e) => setSymbolQuery(e.target.value)}
                placeholder="Search NSE symbol or company (e.g. RELIANCE, TCS)..."
                className="w-full bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSymbolModalOpen(false)}
                aria-label="Close search"
                className="rounded p-1 text-text-muted hover:bg-surface hover:text-text-primary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-1.5">
              {filteredStocks.length === 0 ? (
                <p className="py-6 text-center text-xs text-text-muted">
                  No matching NSE instruments found.
                </p>
              ) : (
                filteredStocks.map((s) => {
                  const isActive = s.symbol === selectedSymbol;
                  return (
                    <button
                      key={s.symbol}
                      type="button"
                      onClick={() => {
                        setSelectedSymbol(s.symbol);
                        setSymbolModalOpen(false);
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left transition-colors ${
                        isActive
                          ? "bg-brand/15 text-brand"
                          : "text-text-primary hover:bg-surface"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold">
                          {s.symbol.replace(".NS", "")}
                        </p>
                        <p className="truncate text-[11px] text-text-muted">{s.name}</p>
                      </div>
                      <span className="ml-2 shrink-0 rounded border border-border-subtle bg-inset px-1.5 py-0.5 text-[11px] font-medium text-text-muted">
                        {s.exchange}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
