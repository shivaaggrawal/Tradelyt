"use client";

import DateCalendarPicker from "@/components/DateCalendarPicker";
import {
  TIMELINE_OPTIONS,
  TIMELINE_TIMEFRAME_MAP,
  type TimelineRange,
} from "@/types/market";

interface TimelineBarProps {
  selectedRange: TimelineRange;
  onSelectRange: (range: TimelineRange) => void;
  selectedDate: string;
  availableDates: string[];
  onSelectDate: (date: string) => void;
  disabled?: boolean;
}

export default function TimelineBar({
  selectedRange,
  onSelectRange,
  selectedDate,
  availableDates,
  onSelectDate,
  disabled = false,
}: TimelineBarProps) {
  const activeTimeframe = TIMELINE_TIMEFRAME_MAP[selectedRange];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-2.5">
      {/* Timeline Pill Buttons */}
      <div
        role="group"
        aria-label="Chart timeline range"
        className="flex flex-wrap items-center gap-2"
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
              className={`min-w-[46px] rounded-full border px-3.5 py-1.5 text-xs font-semibold tracking-wide transition disabled:cursor-not-allowed disabled:opacity-50 ${
                isActive
                  ? "border-slate-300 bg-slate-800 text-white shadow-sm"
                  : "border-slate-700/80 bg-transparent text-slate-400 hover:border-slate-500 hover:text-slate-200"
              }`}
            >
              {option}
            </button>
          );
        })}
      </div>

      {/* Right Context: Calendar picker for 1D, resolution pill for multi-day/daily ranges */}
      <div className="flex items-center gap-2">
        {selectedRange === "1D" ? (
          <DateCalendarPicker
            selectedDate={selectedDate}
            availableDates={availableDates}
            disabled={disabled}
            onSelectDate={onSelectDate}
          />
        ) : (
          <span className="rounded-full border border-slate-700/70 bg-slate-950/70 px-3 py-1 text-[11px] font-medium text-slate-400">
            {selectedRange === "1M"
              ? "30m (from 1m)"
              : activeTimeframe === "1m"
                ? "1m candles"
                : "1D candles"}
          </span>
        )}
      </div>
    </div>
  );
}
