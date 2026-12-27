"use client";

import { useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw, StepForward } from "lucide-react";
import DateCalendarPicker from "@/components/DateCalendarPicker";
import type { Candle, TradeMarker } from "@/types/market";

export type ReplaySpeed = 1 | 2 | 5 | 10;

interface ReplayControlsProps {
  isPlaying: boolean;
  isPreviewing?: boolean;
  speed: ReplaySpeed;
  currentIndex: number;
  candles: Candle[];
  markers?: TradeMarker[];
  selectedDate: string;
  availableDates: string[];
  disabled?: boolean;
  onTogglePlay: () => void;
  onStepForward: () => void;
  onReset: () => void;
  onSeek: (index: number) => void;
  onChangeSpeed: (speed: ReplaySpeed) => void;
  onSelectDate: (date: string) => void;
}

const SPEEDS: ReplaySpeed[] = [1, 2, 5, 10];

const TIME_FMT = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatIstTime(unixSeconds?: number): string {
  if (!unixSeconds) return "--:--";
  return TIME_FMT.format(new Date(unixSeconds * 1000));
}

function formatPrice(val?: number): string {
  if (val === undefined || Number.isNaN(val)) return "--";
  return val.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function ReplayControls({
  isPlaying,
  isPreviewing = false,
  speed,
  currentIndex,
  candles,
  markers = [],
  selectedDate,
  availableDates,
  disabled = false,
  onTogglePlay,
  onStepForward,
  onReset,
  onSeek,
  onChangeSpeed,
  onSelectDate,
}: ReplayControlsProps) {
  const totalCandles = candles.length;
  const currentCandle = isPreviewing ? candles[totalCandles - 1] : candles[currentIndex];
  const isAtEnd = !isPreviewing && totalCandles > 0 && currentIndex >= totalCandles - 1;
  const progressPct = isPreviewing
    ? 0
    : totalCandles > 1
      ? Math.min(100, (currentIndex / (totalCandles - 1)) * 100)
      : 0;

  const trackRef = useRef<HTMLDivElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const markerTicks = useMemo(() => {
    if (totalCandles <= 1 || markers.length === 0) return [];
    const indexByTime = new Map<number, number>();
    for (let i = 0; i < totalCandles; i++) {
      indexByTime.set(candles[i].time, i);
    }
    return markers
      .map((m) => {
        const idx = indexByTime.get(m.time);
        if (idx === undefined) return null;
        return {
          key: `${m.time}-${m.side}-${m.quantity}`,
          pct: (idx / (totalCandles - 1)) * 100,
          side: m.side,
          action: m.action ?? m.side,
          time: m.time,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [candles, markers, totalCandles]);

  const handleTrackMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || totalCandles <= 1) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverIdx(Math.round(ratio * (totalCandles - 1)));
  };

  const hoverCandle = hoverIdx !== null ? candles[hoverIdx] : null;
  const hoverPct =
    hoverIdx !== null && totalCandles > 1 ? (hoverIdx / (totalCandles - 1)) * 100 : 0;

  return (
    <div
      className={`relative z-20 flex shrink-0 flex-col gap-2 border-t bg-surface px-3 py-2.5 sm:px-4 ${
        isPreviewing ? "border-t-amber/40" : "border-t-border-subtle"
      }`}
    >
      {/* Top Row: Transport + Interactive Scrubber + Speed & Date */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Transport Cluster */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            disabled={disabled || totalCandles === 0 || isAtEnd}
            title={isPlaying ? "Pause replay (Space)" : isPreviewing ? "Start replay (Space)" : "Resume replay (Space)"}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
              isPreviewing
                ? "bg-[#f4f4f6] text-[#0d0d11] hover:bg-white"
                : isPlaying
                  ? "bg-elevated text-text-primary ring-1 ring-border-strong hover:bg-border-default"
                  : "bg-[#f4f4f6] text-[#0d0d11] hover:bg-white"
            }`}
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {isPlaying ? "Pause" : isAtEnd ? "Done" : isPreviewing ? "Start Replay" : "Play"}
            </span>
          </button>

          <button
            type="button"
            onClick={onStepForward}
            disabled={disabled || isPlaying || totalCandles === 0 || isAtEnd}
            title="Step forward 1 candle (→)"
            aria-label="Step forward 1 candle"
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-border-default bg-inset px-2.5 text-xs font-medium text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            <StepForward className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">+1m</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            disabled={disabled || totalCandles === 0 || isPreviewing}
            title="Reset to full-day preview (R)"
            aria-label="Reset replay to full-day preview"
            className="inline-flex h-8 cursor-pointer items-center justify-center rounded-lg border border-border-default bg-inset px-2 text-xs font-medium text-text-muted transition-colors hover:border-border-strong hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {/* Session Mode Pill */}
          <span
            className={`ml-1 hidden items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-wide md:inline-flex ${
              isPreviewing
                ? "border-amber/35 bg-amber/10 text-amber"
                : isPlaying
                  ? "border-brand/35 bg-brand/10 text-brand"
                  : "border-border-default bg-inset text-text-secondary"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isPreviewing
                  ? "bg-amber"
                  : isPlaying
                    ? "animate-live-dot bg-brand"
                    : "bg-text-muted"
              }`}
              aria-hidden="true"
            />
            {isPreviewing ? "PREVIEW" : isPlaying ? "REPLAYING" : isAtEnd ? "ENDED" : "PAUSED"}
          </span>
        </div>

        {/* Speed + Date Cluster */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Replay speed"
            className="inline-flex h-8 items-center gap-0.5 rounded-lg border border-border-default bg-inset p-0.5"
          >
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onChangeSpeed(s)}
                disabled={disabled}
                aria-pressed={speed === s}
                className={`h-full cursor-pointer rounded-md px-2 font-mono text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  speed === s
                    ? "bg-elevated text-text-primary ring-1 ring-border-strong"
                    : "text-text-muted hover:text-text-secondary"
                }`}
              >
                {s}×
              </button>
            ))}
          </div>

          <DateCalendarPicker
            selectedDate={selectedDate}
            availableDates={availableDates}
            disabled={disabled}
            placement="top"
            onSelectDate={onSelectDate}
          />
        </div>
      </div>

      {/* Bottom Row: Interactive Timeline Scrubber */}
      <div className="flex items-center gap-3">
        <span className="w-[74px] shrink-0 font-mono text-xs font-semibold text-amber">
          {isPreviewing ? "09:15–15:30" : `${formatIstTime(currentCandle?.time)} IST`}
        </span>

        <div
          ref={trackRef}
          onMouseMove={handleTrackMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
          className="relative flex h-5 flex-1 items-center"
        >
          {/* Visual Track */}
          <div className="relative h-1.5 w-full rounded-full bg-white/10">
            <div
              className={`h-full rounded-full transition-[width] duration-75 ${
                isPreviewing ? "bg-amber/40" : "bg-gradient-accent"
              }`}
              style={{ width: isPreviewing ? "100%" : `${progressPct}%` }}
            />

            {/* Trade Event Ticks */}
            {markerTicks.map((tick) => (
              <span
                key={tick.key}
                title={`${tick.action} at ${formatIstTime(tick.time)} IST`}
                className={`pointer-events-none absolute top-1/2 h-2.5 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                  tick.action === "SHORT_BUY"
                    ? "bg-cyan"
                    : tick.side === "BUY"
                      ? "bg-bull-bright"
                      : "bg-bear-bright"
                }`}
                style={{ left: `${tick.pct}%` }}
              />
            ))}
          </div>

          {/* Native Range Input for Keyboard + Drag Scrubbing */}
          <input
            type="range"
            aria-label="Scrub historical trading day"
            min={0}
            max={Math.max(0, totalCandles - 1)}
            value={isPreviewing ? 0 : currentIndex}
            disabled={disabled || totalCandles <= 1}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          />

          {/* Scrubber Thumb Indicator */}
          {!isPreviewing && totalCandles > 1 && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-canvas bg-text-primary shadow-sm"
              style={{ left: `${progressPct}%` }}
            />
          )}

          {/* Hover Tooltip */}
          {hoverCandle && totalCandles > 1 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-full z-20 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-md border border-border-default bg-elevated px-2 py-1 font-mono text-[11px] text-text-primary shadow-lg"
              style={{ left: `${Math.max(8, Math.min(92, hoverPct))}%` }}
            >
              <span className="text-amber">{formatIstTime(hoverCandle.time)}</span>
              <span className="mx-1.5 text-border-strong">·</span>
              <span>₹{formatPrice(hoverCandle.close)}</span>
            </div>
          )}
        </div>

        <span className="w-[78px] shrink-0 text-right font-mono text-[11px] text-text-muted">
          {totalCandles > 0
            ? isPreviewing
              ? `${totalCandles} bars`
              : `${currentIndex + 1} / ${totalCandles}`
            : "0 / 0"}
        </span>
      </div>
    </div>
  );
}
