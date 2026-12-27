"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Activity, AlertCircle, CandlestickChart, TrendingUp } from "lucide-react";
import OrderPanel from "@/components/OrderPanel";
import ReplayControls, { type ReplaySpeed } from "@/components/ReplayControls";
import TimelineBar from "@/components/TimelineBar";
import { getOrCreateGuestSessionId } from "@/lib/guestSession";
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
    <div className="flex h-[460px] w-full items-center justify-center rounded-xl border border-slate-800 bg-[#0b0f17] text-sm text-slate-400">
      Loading chart...
    </div>
  ),
});

function formatPrice(val?: number): string {
  if (val === undefined || Number.isNaN(val)) return "--";
  return val.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function HomePage() {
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

  // In-memory caches to keep switching across 1D/1W/1M/3M/6M/1Y/MAX fast
  const candlesCacheRef = useRef<Map<string, { candles: Candle[]; resolvedDate: string | null }>>(
    new Map()
  );
  const symbolDatesCacheRef = useRef<Map<string, string[]>>(new Map());

  // Phase 2: Paper Trading state
  const [sessionId, setSessionId] = useState<string>("");
  const [cashBalance, setCashBalance] = useState<number>(100000);
  const [realizedPnl, setRealizedPnl] = useState<number>(0);
  const [positions, setPositions] = useState<PaperPosition[]>([]);
  const [orders, setOrders] = useState<PaperOrder[]>([]);
  const [pendingOrders, setPendingOrders] = useState<PendingLimitOrder[]>([]);
  const [orderSubmitting, setOrderSubmitting] = useState<boolean>(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  // Track which candle timestamps already fired EOD auto square-off
  const eodSquaredRef = useRef<Set<string>>(new Set());

  // Initialize Guest Session & load portfolio
  useEffect(() => {
    const sid = getOrCreateGuestSessionId();
    if (!sid) return;

    let active = true;
    fetch(`/api/paper/portfolio?sessionId=${encodeURIComponent(sid)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setSessionId(sid);
        if (data.wallet) setCashBalance(Number(data.wallet.cash_balance));
        if (Array.isArray(data.positions)) setPositions(data.positions);
        if (Array.isArray(data.orders)) setOrders(data.orders);
        if (typeof data.totalRealizedPnl === "number") setRealizedPnl(data.totalRealizedPnl);
      })
      .catch(() => {
        if (active) setSessionId(sid);
      });

    return () => {
      active = false;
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
          const defaultStock =
            loadedStocks.find((s) => s.symbol === "RELIANCE.NS") ?? loadedStocks[0];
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

  // Load valid 1m trading dates whenever the selected stock changes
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
  const isUp = currentCandle ? currentCandle.close >= currentCandle.open : true;
  const isReplayActive = is1D && !isPreviewing && Boolean(currentCandle);

  const executeOrder = useCallback(
    async (
      side: OrderSide,
      quantity: number,
      price: number,
      candleTimestamp: number,
      productType: ProductType = "DELIVERY"
    ) => {
      if (!sessionId || !selectedSymbol || !selectedDate) return;
      setOrderSubmitting(true);
      setOrderError(null);
      try {
        const res = await fetch("/api/paper/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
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
    [sessionId, selectedSymbol, selectedDate]
  );

  // Trigger pending Limit / Stop-Loss orders when low <= target <= high on a new candle
  useEffect(() => {
    if (!isReplayActive || !currentCandle || pendingOrders.length === 0) return;

    const triggered = pendingOrders.filter(
      (p) =>
        p.symbol === selectedSymbol &&
        currentCandle.low <= p.targetPrice &&
        p.targetPrice <= currentCandle.high
    );

    if (triggered.length === 0) return;

    const triggeredIds = new Set(triggered.map((t) => t.id));
    let active = true;

    async function runTriggered() {
      if (!currentCandle) return;
      for (const order of triggered) {
        await executeOrder(
          order.side,
          order.quantity,
          order.targetPrice,
          currentCandle.time,
          order.productType
        );
      }
      if (active) {
        setPendingOrders((prev) => prev.filter((p) => !triggeredIds.has(p.id)));
      }
    }

    void runTriggered();
    return () => {
      active = false;
    };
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

  const handleTogglePlay = () => {
    if (allCandles.length === 0) return;
    if (isPreviewing) {
      setIsPreviewing(false);
      setReplayIndex(0);
      setIsPlaying(true);
      return;
    }
    if (replayIndex >= allCandles.length - 1) return;
    setIsPlaying((prev) => !prev);
  };

  const handleStepForward = () => {
    if (allCandles.length === 0) return;
    setIsPlaying(false);
    if (isPreviewing) {
      setIsPreviewing(false);
      setReplayIndex(0);
      return;
    }
    setReplayIndex((prev) => Math.min(allCandles.length - 1, prev + 1));
  };

  const handleReset = () => {
    setIsPlaying(false);
    setIsPreviewing(true);
    setReplayIndex(0);
    eodSquaredRef.current.clear();
  };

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

  const handleResetPortfolio = async () => {
    if (!sessionId) return;
    setOrderSubmitting(true);
    setOrderError(null);
    try {
      const res = await fetch("/api/paper/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reset wallet");
      setCashBalance(Number(data.wallet?.cash_balance ?? 100000));
      setPositions([]);
      setOrders([]);
      setPendingOrders([]);
      setRealizedPnl(0);
      eodSquaredRef.current.clear();
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : "Failed to reset wallet");
    } finally {
      setOrderSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-[1440px] flex-col gap-4 px-4 py-5 sm:px-6">
      {/* Top Navigation & Controls */}
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-white">Traydelyt</h1>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
                NSE Replay • Guest Mode
              </span>
            </div>
            <p className="text-xs text-slate-400">
              24/7 Historical Indian Stock Market Simulator
            </p>
          </div>
        </div>

        {/* Selectors */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Stock Selector */}
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5">
            <CandlestickChart className="h-4 w-4 text-slate-400" />
            <select
              aria-label="Select NSE Stock"
              value={selectedSymbol}
              onChange={(e) => setSelectedSymbol(e.target.value)}
              disabled={loadingMeta || stocks.length === 0}
              className="bg-transparent text-sm font-medium text-slate-100 outline-none"
            >
              {stocks.length === 0 ? (
                <option value="">No stocks seeded</option>
              ) : (
                stocks.map((s) => (
                  <option key={s.symbol} value={s.symbol} className="bg-slate-900">
                    {s.symbol.replace(".NS", "")} — {s.name}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>
      </header>

      {/* Error / Setup Notice */}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!loadingMeta && stocks.length === 0 && !error && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>
            No NSE data found in Supabase yet. Apply <code>supabase/schema.sql</code> and run{" "}
            <code>python scripts/seed_nse_data.py</code> to populate historical candles.
          </span>
        </div>
      )}

      {/* Main Content Grid: Chart + Paper Trading Overlay */}
      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex flex-col gap-3 lg:col-span-8 xl:col-span-9">
          {/* Live OHLCV Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/50 px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-200">
              <Activity className="h-4 w-4 text-emerald-400" />
              <span>{selectedSymbol || "—"}</span>
              <span className="text-slate-500">•</span>
              <span className="text-slate-400">
                {timelineRange} •{" "}
                {timelineRange === "1M"
                  ? "30-Min (from 1m)"
                  : timeframe === "1d"
                    ? "Daily"
                    : "1-Min Intraday"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 font-mono">
              <span>
                <span className="text-slate-500">O </span>
                <span className={isUp ? "text-emerald-400" : "text-rose-400"}>
                  ₹{formatPrice(currentCandle?.open)}
                </span>
              </span>
              <span>
                <span className="text-slate-500">H </span>
                <span className={isUp ? "text-emerald-400" : "text-rose-400"}>
                  ₹{formatPrice(currentCandle?.high)}
                </span>
              </span>
              <span>
                <span className="text-slate-500">L </span>
                <span className={isUp ? "text-emerald-400" : "text-rose-400"}>
                  ₹{formatPrice(currentCandle?.low)}
                </span>
              </span>
              <span>
                <span className="text-slate-500">C </span>
                <span className={isUp ? "text-emerald-400" : "text-rose-400"}>
                  ₹{formatPrice(currentCandle?.close)}
                </span>
              </span>
              <span>
                <span className="text-slate-500">Vol </span>
                <span className="text-slate-300">
                  {currentCandle ? currentCandle.volume.toLocaleString("en-IN") : "--"}
                </span>
              </span>
            </div>
          </div>

          {/* Chart */}
          <main className="relative">
            {loadingCandles && (
              <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-slate-950/60 text-sm text-slate-300 backdrop-blur-[1px]">
                Loading candles...
              </div>
            )}
            <ChartCanvas
              candles={visibleCandles}
              timeframe={timeframe}
              range={timelineRange}
              markers={chartMarkers}
            />
          </main>

          {/* Timeline Selector Pills + 1D Calendar Picker */}
          <TimelineBar
            selectedRange={timelineRange}
            onSelectRange={setTimelineRange}
            selectedDate={selectedDate}
            availableDates={tradingDates}
            onSelectDate={setSelectedDate}
            disabled={loadingMeta || stocks.length === 0}
          />

          {/* Replay Controls (1D only) */}
          {is1D && (
            <ReplayControls
              isPlaying={isPlaying}
              isPreviewing={isPreviewing}
              speed={speed}
              currentIndex={replayIndex}
              totalCandles={allCandles.length}
              currentTimestamp={currentCandle?.time}
              disabled={loadingCandles || allCandles.length === 0}
              onTogglePlay={handleTogglePlay}
              onStepForward={handleStepForward}
              onReset={handleReset}
              onChangeSpeed={setSpeed}
            />
          )}
        </div>

        {/* Phase 2: Order Panel */}
        <div className="lg:col-span-4 xl:col-span-3">
          <OrderPanel
            symbol={selectedSymbol}
            currentCandle={currentCandle}
            isReplayActive={isReplayActive}
            cashBalance={cashBalance}
            realizedPnl={realizedPnl}
            positions={positions}
            orders={orders}
            pendingOrders={pendingOrders}
            submitting={orderSubmitting}
            error={orderError}
            onMarketOrder={handleMarketOrder}
            onPlaceLimitOrder={handlePlaceLimitOrder}
            onSquareOffPosition={handleSquareOffPosition}
            onCancelPendingOrder={(id) =>
              setPendingOrders((prev) => prev.filter((p) => p.id !== id))
            }
            onResetPortfolio={handleResetPortfolio}
          />
        </div>
      </div>

      {/* Disclaimer & Attribution Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3 text-xs text-slate-500">
        <p>
          Disclaimer: All market data is historical/simulated for educational purposes only and is
          not investment advice.
        </p>
        <p>
          Charts powered by{" "}
          <a
            href="https://www.tradingview.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-slate-400 underline hover:text-slate-200"
          >
            TradingView Lightweight Charts
          </a>
        </p>
      </footer>
    </div>
  );
}
