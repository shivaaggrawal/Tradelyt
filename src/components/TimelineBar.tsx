"use client";

import {
  TIMELINE_OPTIONS,
  TIMELINE_TIMEFRAME_MAP,
  type TimelineRange,
} from "@/types/market";

interface TimelineBarProps {
  selectedRange: TimelineRange;
  onSelectRange: (range: TimelineRange) => void;
  disabled?: boolean;
}

export default function TimelineBar({
  selectedRange,
  onSelectRange,
  disabled = false,
}: TimelineBarProps) {
  const activeTimeframe = TIMELINE_TIMEFRAME_MAP[selectedRange];

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label="Chart timeline range"
        className="flex flex-wrap items-center gap-1 rounded-full border border-border-subtle bg-inset p-0.5"
      >
        {TIMELINE_OPTIONS.map((option) => {
          const isActive = option === selectedRange;
          return (
            <button
              key={option}
              type="button"
              onClick={() => onSelectRange(option)}
              disabled={disabled}
              aria-pressed={isActive}
              className={`min-w-[38px] cursor-pointer rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold tracking-wide transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                isActive
                  ? "bg-[#f4f4f6] text-[#0d0d11]"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              {option}
            </button>
          );
        })}
      </div>

      <span className="hidden rounded-full border border-border-subtle bg-inset px-2.5 py-1 font-mono text-[11px] font-medium text-text-muted sm:inline-flex">
        {selectedRange === "1M"
          ? "30m agg"
          : activeTimeframe === "1m"
            ? "1m candles"
            : "1D candles"}
      </span>
    </div>
  );
}
