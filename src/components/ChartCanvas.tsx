"use client";

import { useEffect, useRef } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineStyle,
  TickMarkType,
  createChart,
  createSeriesMarkers,
  type CandlestickData,
  type HistogramData,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import type { Candle, Timeframe, TimelineRange, TradeMarker } from "@/types/market";

interface ChartCanvasProps {
  candles: Candle[];
  timeframe: Timeframe;
  range?: TimelineRange;
  markers?: TradeMarker[];
  activePositionLine?: { price: number; direction: "LONG" | "SHORT"; label: string } | null;
  isReplay?: boolean;
}

const REPLAY_TARGET_BAR_SPACING = 14;
const REPLAY_MIN_VISIBLE_BARS = 30;
const REPLAY_MAX_VISIBLE_BARS = 75;
const REPLAY_RIGHT_OFFSET = 4;

function getReplayVisibleBars(containerWidth: number): number {
  if (containerWidth <= 0) return REPLAY_MAX_VISIBLE_BARS;
  const computed = Math.round(containerWidth / REPLAY_TARGET_BAR_SPACING);
  return Math.max(REPLAY_MIN_VISIBLE_BARS, Math.min(REPLAY_MAX_VISIBLE_BARS, computed));
}

function applyReplayVisibleRange(
  chart: IChartApi,
  candleCount: number,
  containerWidth: number
) {
  const visibleBars = getReplayVisibleBars(containerWidth);
  const lastIndex = Math.max(0, candleCount - 1);

  if (lastIndex < visibleBars - REPLAY_RIGHT_OFFSET) {
    chart.timeScale().setVisibleLogicalRange({
      from: -0.5,
      to: visibleBars - 0.5,
    });
  } else {
    const to = lastIndex + REPLAY_RIGHT_OFFSET;
    chart.timeScale().setVisibleLogicalRange({
      from: to - visibleBars,
      to,
    });
  }
}

const IST_TZ = "Asia/Kolkata";

const YEAR_FMT = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TZ,
  year: "numeric",
});

const MONTH_YEAR_FMT = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TZ,
  month: "short",
  year: "2-digit",
});

const DAY_MONTH_FMT = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TZ,
  day: "2-digit",
  month: "short",
});

const TIME_FMT = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const FULL_DATE_FMT = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TZ,
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const DATE_TIME_FMT = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TZ,
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatIstTick(
  time: Time,
  tickMarkType: TickMarkType,
  timeframe: Timeframe,
  range: TimelineRange
): string {
  if (typeof time !== "number") return String(time);
  const date = new Date(time * 1000);

  if (timeframe === "1d") {
    if (tickMarkType === TickMarkType.Year) {
      return YEAR_FMT.format(date);
    }
    if (tickMarkType === TickMarkType.Month && (range === "1Y" || range === "MAX")) {
      return MONTH_YEAR_FMT.format(date);
    }
    return DAY_MONTH_FMT.format(date);
  }

  if (
    range !== "1D" &&
    (tickMarkType === TickMarkType.Year ||
      tickMarkType === TickMarkType.Month ||
      tickMarkType === TickMarkType.DayOfMonth)
  ) {
    return DAY_MONTH_FMT.format(date);
  }

  return TIME_FMT.format(date);
}

function formatIstCrosshair(time: Time, timeframe: Timeframe): string {
  if (typeof time !== "number") return String(time);
  const date = new Date(time * 1000);

  if (timeframe === "1d") {
    return FULL_DATE_FMT.format(date);
  }

  return `${DATE_TIME_FMT.format(date)} IST`;
}

export default function ChartCanvas({
  candles,
  timeframe,
  range = "1D",
  markers = [],
  activePositionLine = null,
  isReplay = false,
}: ChartCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const priceLineRef = useRef<IPriceLine | null>(null);

  const prevLengthRef = useRef<number>(0);
  const prevFirstTimeRef = useRef<number | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      layout: {
        background: { type: ColorType.Solid, color: "#0d0d11" },
        textColor: "#8d909c",
        fontFamily:
          "var(--font-jetbrains-mono), ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(255, 255, 255, 0.05)" },
        horzLines: { color: "rgba(255, 255, 255, 0.05)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: "rgba(255, 255, 255, 0.25)",
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: "#171820",
        },
        horzLine: {
          color: "rgba(255, 255, 255, 0.25)",
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: "#171820",
        },
      },
      rightPriceScale: {
        borderColor: "rgba(255, 255, 255, 0.08)",
      },
      timeScale: {
        borderColor: "rgba(255, 255, 255, 0.08)",
        timeVisible: timeframe !== "1d",
        secondsVisible: false,
        tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) =>
          formatIstTick(time, tickMarkType, timeframe, range),
      },
      localization: {
        timeFormatter: (time: Time) => formatIstCrosshair(time, timeframe),
      },
      width: container.clientWidth,
      height: container.clientHeight || 420,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#26a69a",
      downColor: "#ef5350",
      borderVisible: false,
      wickUpColor: "#26a69a",
      wickDownColor: "#ef5350",
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    });

    chart.priceScale("volume").applyOptions({
      scaleMargins: {
        top: 0.82,
        bottom: 0,
      },
    });

    const markersPlugin = createSeriesMarkers(candleSeries, []);

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    markersPluginRef.current = markersPlugin;
    priceLineRef.current = null;
    prevLengthRef.current = 0;
    prevFirstTimeRef.current = null;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          chart.applyOptions({ width, height });
        }
      }
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      markersPlugin.detach();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      markersPluginRef.current = null;
      priceLineRef.current = null;
    };
  }, [timeframe, range]);

  // Sync candles (supports incremental replay updates via .update() and full resets via .setData())
  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    const chart = chartRef.current;
    if (!candleSeries || !volumeSeries || !chart) return;

    if (candles.length === 0) {
      candleSeries.setData([]);
      volumeSeries.setData([]);
      prevLengthRef.current = 0;
      prevFirstTimeRef.current = null;
      return;
    }

    const firstTime = candles[0].time;
    const isIncrementalStep =
      candles.length === prevLengthRef.current + 1 &&
      prevFirstTimeRef.current === firstTime;

    if (isIncrementalStep) {
      const latest = candles[candles.length - 1];
      const latestTime = latest.time as UTCTimestamp;
      candleSeries.update({
        time: latestTime,
        open: latest.open,
        high: latest.high,
        low: latest.low,
        close: latest.close,
      });
      volumeSeries.update({
        time: latestTime,
        value: latest.volume,
        color:
          latest.close >= latest.open
            ? "rgba(38, 166, 154, 0.35)"
            : "rgba(239, 83, 80, 0.35)",
      });

      if (isReplay) {
        const latestIndex = candles.length - 1;
        const visibleRange = chart.timeScale().getVisibleLogicalRange();
        if (
          visibleRange &&
          latestIndex >= visibleRange.to - REPLAY_RIGHT_OFFSET &&
          latestIndex <= visibleRange.to + 2
        ) {
          const span = visibleRange.to - visibleRange.from;
          const to = latestIndex + REPLAY_RIGHT_OFFSET;
          chart.timeScale().setVisibleLogicalRange({
            from: to - span,
            to,
          });
        }
      }
    } else {
      const cData: CandlestickData<Time>[] = new Array(candles.length);
      const vData: HistogramData<Time>[] = new Array(candles.length);
      for (let i = 0; i < candles.length; i++) {
        const c = candles[i];
        const t = c.time as UTCTimestamp;
        cData[i] = {
          time: t,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        };
        vData[i] = {
          time: t,
          value: c.volume,
          color:
            c.close >= c.open
              ? "rgba(38, 166, 154, 0.35)"
              : "rgba(239, 83, 80, 0.35)",
        };
      }

      candleSeries.setData(cData);
      volumeSeries.setData(vData);
      if (isReplay) {
        applyReplayVisibleRange(
          chart,
          candles.length,
          containerRef.current?.clientWidth ?? 0
        );
      } else {
        chart.timeScale().fitContent();
      }
    }

    prevLengthRef.current = candles.length;
    prevFirstTimeRef.current = firstTime;
  }, [candles, isReplay]);

  // Sync average entry price line for active position
  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    if (!candleSeries) return;

    if (priceLineRef.current) {
      candleSeries.removePriceLine(priceLineRef.current);
      priceLineRef.current = null;
    }

    if (activePositionLine && activePositionLine.price > 0) {
      priceLineRef.current = candleSeries.createPriceLine({
        price: activePositionLine.price,
        color: activePositionLine.direction === "LONG" ? "#26a69a" : "#ef5350",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: activePositionLine.label,
      });
    }
  }, [activePositionLine, timeframe, range]);

  // Sync Buy/Sell markers
  useEffect(() => {
    const plugin = markersPluginRef.current;
    if (!plugin) return;

    const seriesMarkers: SeriesMarker<Time>[] = [...markers]
      .sort((a, b) => a.time - b.time)
      .map((m) => {
        const action = m.action ?? m.side;
        if (action === "SHORT_SELL") {
          return {
            time: m.time as UTCTimestamp,
            position: "aboveBar" as const,
            color: "#fb7185",
            shape: "arrowDown" as const,
            text: `SS ${m.quantity}`,
          };
        }
        if (action === "SHORT_BUY") {
          return {
            time: m.time as UTCTimestamp,
            position: "belowBar" as const,
            color: "#22d3ee",
            shape: "arrowUp" as const,
            text: `SB ${m.quantity}`,
          };
        }
        return {
          time: m.time as UTCTimestamp,
          position: m.side === "BUY" ? ("belowBar" as const) : ("aboveBar" as const),
          color: m.side === "BUY" ? "#26a69a" : "#ef5350",
          shape: m.side === "BUY" ? ("arrowUp" as const) : ("arrowDown" as const),
          text: m.side === "BUY" ? `B ${m.quantity}` : `S ${m.quantity}`,
        };
      });

    plugin.setMarkers(seriesMarkers);
  }, [markers]);

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label="Interactive NSE candlestick price and volume chart"
      className="h-[340px] w-full overflow-hidden bg-canvas lg:h-full lg:min-h-[220px]"
    />
  );
}
