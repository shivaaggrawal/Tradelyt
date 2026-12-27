"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";

interface DateCalendarPickerProps {
  selectedDate: string; // YYYY-MM-DD
  availableDates: string[]; // sorted descending or arbitrary YYYY-MM-DD
  disabled?: boolean;
  placement?: "top" | "bottom";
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
    month: Number(match[2]) - 1,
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
  placement = "top",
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

  const currentDateIndex = useMemo(
    () => sortedAsc.indexOf(selectedDate),
    [sortedAsc, selectedDate]
  );
  const prevAvailableDate = currentDateIndex > 0 ? sortedAsc[currentDateIndex - 1] : null;
  const nextAvailableDate =
    currentDateIndex >= 0 && currentDateIndex < sortedAsc.length - 1
      ? sortedAsc[currentDateIndex + 1]
      : null;

  const [viewYearMonth, setViewYearMonth] = useState<{ year: number; month: number }>(() => {
    const parsed = parseYmd(selectedDate) ?? parseYmd(latestDate);
    if (parsed) return { year: parsed.year, month: parsed.month };
    const now = new Date();
    return { year: now.getUTCFullYear(), month: now.getUTCMonth() };
  });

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
    <div ref={wrapperRef} className="relative inline-flex items-center">
      <div className="inline-flex items-center overflow-hidden rounded-lg border border-border-default bg-inset">
        <button
          type="button"
          onClick={() => prevAvailableDate && onSelectDate(prevAvailableDate)}
          disabled={disabled || !prevAvailableDate}
          aria-label="Previous trading day"
          title="Previous trading day"
          className="flex h-8 w-7 cursor-pointer items-center justify-center border-r border-border-subtle text-text-muted transition-colors hover:bg-elevated hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-30"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={handleToggle}
          disabled={disabled || availableDates.length === 0}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label="Choose trading date from calendar"
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 px-2.5 font-mono text-xs font-medium text-text-primary transition-colors hover:bg-elevated disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Calendar className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
          <span>{selectedDate ? formatButtonDate(selectedDate) : "No dates"}</span>
        </button>

        <button
          type="button"
          onClick={() => nextAvailableDate && onSelectDate(nextAvailableDate)}
          disabled={disabled || !nextAvailableDate}
          aria-label="Next trading day"
          title="Next trading day"
          className="flex h-8 w-7 cursor-pointer items-center justify-center border-l border-border-subtle text-text-muted transition-colors hover:bg-elevated hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-30"
        >
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label="Trading date calendar"
          className={`absolute right-0 z-50 w-[288px] rounded-xl border border-border-default bg-elevated p-3 shadow-[0_20px_50px_rgba(0,0,0,0.7)] ${
            placement === "top" ? "bottom-full mb-2" : "top-full mt-2"
          }`}
        >
          <div className="mb-2.5 flex items-center justify-between">
            <button
              type="button"
              onClick={goPrevMonth}
              disabled={!canGoPrev}
              aria-label="Previous month"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-border-default bg-surface text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="text-xs font-semibold tracking-wide text-text-primary">
              {monthHeading}
            </span>
            <button
              type="button"
              onClick={goNextMonth}
              disabled={!canGoNext}
              aria-label="Next month"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-border-default bg-surface text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mb-1 grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map((wd) => (
              <span key={wd} className="text-[11px] font-medium text-text-muted">
                {wd}
              </span>
            ))}
          </div>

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
                  className={`relative flex h-8 cursor-pointer items-center justify-center rounded-lg font-mono text-xs transition-colors ${
                    isSelected
                      ? "bg-brand font-bold text-canvas"
                      : isAvailable
                        ? "bg-surface font-medium text-text-primary hover:bg-brand/15 hover:text-brand"
                        : "cursor-not-allowed text-text-disabled"
                  }`}
                >
                  {cell.day}
                  {isLatest && !isSelected && (
                    <span className="absolute bottom-1 h-1 w-1 rounded-full bg-brand" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-border-subtle pt-2 text-[11px]">
            <span className="text-text-muted">
              {availableDates.length} trading {availableDates.length === 1 ? "day" : "days"}
            </span>
            {latestDate && (
              <button
                type="button"
                onClick={() => handlePickDate(latestDate)}
                disabled={selectedDate === latestDate}
                className="cursor-pointer font-semibold text-brand transition-colors hover:text-brand-hover disabled:cursor-default disabled:opacity-40"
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
