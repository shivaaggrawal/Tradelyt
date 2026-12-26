"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";

interface DateCalendarPickerProps {
  selectedDate: string; // YYYY-MM-DD
  availableDates: string[]; // sorted descending or arbitrary YYYY-MM-DD
  disabled?: boolean;
  onSelectDate: (date: string) => void;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const MONTH_LABEL_FMT = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const BUTTON_DATE_FMT = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function parseYmd(ymd: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]) - 1, // 0-indexed
    day: Number(match[3]),
  };
}

function toYmd(year: number, month: number, day: number): string {
  const mm = String(month + 1).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

function formatButtonDate(ymd: string): string {
  const parsed = parseYmd(ymd);
  if (!parsed) return "Select date";
  return BUTTON_DATE_FMT.format(new Date(Date.UTC(parsed.year, parsed.month, parsed.day)));
}

export default function DateCalendarPicker({
  selectedDate,
  availableDates,
  disabled = false,
  onSelectDate,
}: DateCalendarPickerProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const availableSet = useMemo(() => new Set(availableDates), [availableDates]);

  const sortedAsc = useMemo(
    () => [...availableDates].sort((a, b) => a.localeCompare(b)),
    [availableDates]
  );
  const latestDate = sortedAsc.length > 0 ? sortedAsc[sortedAsc.length - 1] : "";
  const earliestDate = sortedAsc.length > 0 ? sortedAsc[0] : "";

  const [viewYearMonth, setViewYearMonth] = useState<{ year: number; month: number }>(() => {
    const parsed = parseYmd(selectedDate) ?? parseYmd(latestDate);
    if (parsed) return { year: parsed.year, month: parsed.month };
    const now = new Date();
    return { year: now.getUTCFullYear(), month: now.getUTCMonth() };
  });

  // Sync displayed month whenever the popover opens
  const handleToggle = () => {
    if (disabled) return;
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        const parsed = parseYmd(selectedDate) ?? parseYmd(latestDate);
        if (parsed) {
          setViewYearMonth({ year: parsed.year, month: parsed.month });
        }
      }
      return next;
    });
  };

  // Close on outside click or Escape key
  useEffect(() => {
    if (!open) return;

    function handleMouseDown(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const minYm = useMemo(() => {
    const p = parseYmd(earliestDate);
    return p ? p.year * 12 + p.month : null;
  }, [earliestDate]);

  const maxYm = useMemo(() => {
    const p = parseYmd(latestDate);
    return p ? p.year * 12 + p.month : null;
  }, [latestDate]);

  const currentYm = viewYearMonth.year * 12 + viewYearMonth.month;
  const canGoPrev = minYm === null || currentYm > minYm;
  const canGoNext = maxYm === null || currentYm < maxYm;

  const goPrevMonth = () => {
    if (!canGoPrev) return;
    setViewYearMonth(({ year, month }) =>
      month === 0 ? { year: year - 1, month: 11 } : { year, month: month - 1 }
    );
  };

  const goNextMonth = () => {
    if (!canGoNext) return;
    setViewYearMonth(({ year, month }) =>
      month === 11 ? { year: year + 1, month: 0 } : { year, month: month + 1 }
    );
  };

  const cells = useMemo(() => {
    const { year, month } = viewYearMonth;
    const firstDayOfWeek = new Date(Date.UTC(year, month, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

    const result: Array<{ ymd: string; day: number } | null> = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      result.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      result.push({ ymd: toYmd(year, month, day), day });
    }
    return result;
  }, [viewYearMonth]);

  const monthHeading = MONTH_LABEL_FMT.format(
    new Date(Date.UTC(viewYearMonth.year, viewYearMonth.month, 1))
  );

  const handlePickDate = (ymd: string) => {
    onSelectDate(ymd);
    setOpen(false);
  };

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        disabled={disabled || availableDates.length === 0}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Choose trading date from calendar"
        className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-950 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Calendar className="h-3.5 w-3.5 text-emerald-400" />
        <span>{selectedDate ? formatButtonDate(selectedDate) : "No dates"}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Trading date calendar"
          className="absolute right-0 bottom-full z-40 mb-2 w-[280px] rounded-xl border border-slate-700 bg-slate-900 p-3 shadow-2xl shadow-black/60"
        >
          {/* Month Header */}
          <div className="mb-2.5 flex items-center justify-between">
            <button
              type="button"
              onClick={goPrevMonth}
              disabled={!canGoPrev}
              aria-label="Previous month"
              className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-700/80 bg-slate-800 text-slate-300 transition hover:bg-slate-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-xs font-semibold tracking-wide text-slate-100">
              {monthHeading}
            </span>
            <button
              type="button"
              onClick={goNextMonth}
              disabled={!canGoNext}
              aria-label="Next month"
              className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-700/80 bg-slate-800 text-slate-300 transition hover:bg-slate-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Weekday Labels */}
          <div className="mb-1 grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map((wd) => (
              <span key={wd} className="text-[10px] font-medium text-slate-500">
                {wd}
              </span>
            ))}
          </div>

          {/* Day Grid */}
          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-8" />;
              }
              const isAvailable = availableSet.has(cell.ymd);
              const isSelected = cell.ymd === selectedDate;
              const isLatest = cell.ymd === latestDate;

              return (
                <button
                  key={cell.ymd}
                  type="button"
                  disabled={!isAvailable}
                  onClick={() => handlePickDate(cell.ymd)}
                  title={isAvailable ? cell.ymd : `${cell.ymd} (no 1m data)`}
                  className={`relative flex h-8 items-center justify-center rounded-lg text-xs transition ${
                    isSelected
                      ? "bg-emerald-500 font-bold text-slate-950 shadow-sm"
                      : isAvailable
                        ? "bg-slate-800/70 font-medium text-slate-100 hover:bg-emerald-500/20 hover:text-emerald-300"
                        : "cursor-not-allowed text-slate-600/70"
                  }`}
                >
                  {cell.day}
                  {isLatest && !isSelected && (
                    <span className="absolute bottom-1 h-1 w-1 rounded-full bg-emerald-400" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Footer Quick Actions */}
          <div className="mt-2.5 flex items-center justify-between border-t border-slate-800 pt-2 text-[11px]">
            <span className="text-slate-500">
              {availableDates.length} trading {availableDates.length === 1 ? "day" : "days"}
            </span>
            {latestDate && (
              <button
                type="button"
                onClick={() => handlePickDate(latestDate)}
                disabled={selectedDate === latestDate}
                className="font-semibold text-emerald-400 transition hover:text-emerald-300 disabled:cursor-default disabled:opacity-40"
              >
                Latest ({formatButtonDate(latestDate)})
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
