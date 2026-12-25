"use client";

import { Pause, Play, RotateCcw, StepForward } from "lucide-react";

export type ReplaySpeed = 1 | 2 | 5 | 10;

interface ReplayControlsProps {
  isPlaying: boolean;
  isPreviewing?: boolean;
  speed: ReplaySpeed;
  currentIndex: number;
  totalCandles: number;
  currentTimestamp?: number;
  disabled?: boolean;
  onTogglePlay: () => void;
  onStepForward: () => void;
  onReset: () => void;
  onChangeSpeed: (speed: ReplaySpeed) => void;
}

const SPEEDS: ReplaySpeed[] = [1, 2, 5, 10];

function formatIstTime(unixSeconds?: number): string {
  if (!unixSeconds) return "--:--";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(unixSeconds * 1000));
}

export default function ReplayControls({
  isPlaying,
  isPreviewing = false,
  speed,
  currentIndex,
  totalCandles,
  currentTimestamp,
  disabled = false,
  onTogglePlay,
  onStepForward,
  onReset,
  onChangeSpeed,
}: ReplayControlsProps) {
  const isAtEnd = !isPreviewing && totalCandles > 0 && currentIndex >= totalCandles - 1;
  const progressPct = isPreviewing
    ? 0
    : totalCandles > 1
      ? Math.min(100, Math.round((currentIndex / (totalCandles - 1)) * 100))
      : 0;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-3">
      {/* Transport Buttons */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onTogglePlay}
          disabled={disabled || totalCandles === 0 || isAtEnd}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          <span>{isPlaying ? "Pause" : isAtEnd ? "Done" : "Play"}</span>
        </button>

        <button
          type="button"
          onClick={onStepForward}
          disabled={disabled || isPlaying || totalCandles === 0 || isAtEnd}
          title="Step +1 candle"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <StepForward className="h-4 w-4" />
          <span>Step +1</span>
        </button>

        <button
          type="button"
          onClick={onReset}
          disabled={disabled || totalCandles === 0 || isPreviewing}
          title="Reset to full-day preview"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Reset</span>
        </button>
      </div>

      {/* Progress & IST Clock */}
      <div className="flex min-w-[200px] flex-1 items-center gap-3 px-2">
        <span className="font-mono text-xs font-semibold text-amber-400">
          {isPreviewing ? "Full Day Preview" : `${formatIstTime(currentTimestamp)} IST`}
        </span>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-150"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <span className="font-mono text-xs text-slate-400">
          {totalCandles > 0
            ? isPreviewing
              ? `${totalCandles} candles`
              : `${currentIndex + 1} / ${totalCandles}`
            : "0 / 0"}
        </span>
      </div>

      {/* Speed Selector */}
      <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1">
        <span className="px-2 text-xs font-medium text-slate-400">Speed</span>
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onChangeSpeed(s)}
            disabled={disabled}
            className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
              speed === s
                ? "bg-slate-700 text-white"
                : "text-slate-400 hover:text-slate-200"
            } disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {s}x
          </button>
        ))}
      </div>
    </div>
  );
}
