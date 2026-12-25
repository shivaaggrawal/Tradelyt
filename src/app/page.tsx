"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Activity, AlertCircle, Calendar, CandlestickChart, TrendingUp } from "lucide-react";
import ReplayControls, { type ReplaySpeed } from "@/components/ReplayControls";
import type { Candle, Stock, Timeframe } from "@/types/market";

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
  const [timeframe, setTimeframe] = useState<Timeframe>("1m");

  const [allCandles, setAllCandles] = useState<Candle[]>([]);
  const [replayIndex, setReplayIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<ReplaySpeed>(1);

  const [loadingMeta, setLoadingMeta] = useState<boolean>(true);
  const [loadingCandles, setLoadingCandles] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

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

  // Load candles whenever symbol, timeframe, or date changes
  useEffect(() => {
    if (!selectedSymbol) return;
    if (timeframe !== "1d" && !selectedDate) return;

    let active = true;
    async function fetchCandles() {
      setLoadingCandles(true);
      setIsPlaying(false);
      setError(null);
      try {
        const params = new URLSearchParams({
          symbol: selectedSymbol,
          timeframe,
        });
        if (timeframe !== "1d" && selectedDate) {
          params.set("date", selectedDate);
        }
        const res = await fetch(`/api/candles?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load candles");
        if (!active) return;

        const loaded: Candle[] = data.candles ?? [];
        setAllCandles(loaded);
        setReplayIndex(timeframe === "1d" ? Math.max(0, loaded.length - 1) : 0);
      } catch (err) {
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
    };
  }, [selectedSymbol, timeframe, selectedDate]);

  // Replay timer loop
  useEffect(() => {
    if (!isPlaying || timeframe === "1d" || allCandles.length === 0) return;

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
  }, [isPlaying, speed, timeframe, allCandles.length]);

  const visibleCandles = useMemo(() => {
    if (allCandles.length === 0) return [];
    if (timeframe === "1d") return allCandles;
    return allCandles.slice(0, replayIndex + 1);
  }, [allCandles, replayIndex, timeframe]);

  const currentCandle = visibleCandles[visibleCandles.length - 1];
  const isUp = currentCandle ? currentCandle.close >= currentCandle.open : true;

  const handleTogglePlay = () => {
    if (replayIndex >= allCandles.length - 1) return;
    setIsPlaying((prev) => !prev);
  };

  const handleStepForward = () => {
    setIsPlaying(false);
    setReplayIndex((prev) => Math.min(allCandles.length - 1, prev + 1));
  };

  const handleReset = () => {
    setIsPlaying(false);
    setReplayIndex(0);
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col gap-4 px-4 py-5 sm:px-6">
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

          {/* Timeframe Switch */}
          <div className="flex items-center rounded-lg border border-slate-700 bg-slate-950 p-0.5">
            {(["1m", "1d"] as Timeframe[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                  timeframe === tf
                    ? "bg-emerald-600 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {tf === "1m" ? "1m Replay" : "1d Overview"}
              </button>
            ))}
          </div>

          {/* Trading Date Selector */}
          {timeframe !== "1d" && (
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5">
              <Calendar className="h-4 w-4 text-slate-400" />
              <select
                aria-label="Select Trading Date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                disabled={loadingMeta || tradingDates.length === 0}
                className="bg-transparent text-sm font-medium text-slate-100 outline-none"
              >
                {tradingDates.length === 0 ? (
                  <option value="">No dates</option>
                ) : (
                  tradingDates.map((d) => (
                    <option key={d} value={d} className="bg-slate-900">
                      {d}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}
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

      {/* Live OHLCV Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/50 px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2 font-semibold text-slate-200">
          <Activity className="h-4 w-4 text-emerald-400" />
          <span>{selectedSymbol || "—"}</span>
          <span className="text-slate-500">•</span>
          <span className="text-slate-400">{timeframe === "1d" ? "Daily" : "1-Min Intraday"}</span>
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

      {/* Main Chart */}
      <main className="relative flex-1">
        {loadingCandles && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-slate-950/60 text-sm text-slate-300 backdrop-blur-[1px]">
            Loading candles...
          </div>
        )}
        <ChartCanvas candles={visibleCandles} timeframe={timeframe} />
      </main>

      {/* Replay Controls */}
      {timeframe !== "1d" && (
        <ReplayControls
          isPlaying={isPlaying}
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
