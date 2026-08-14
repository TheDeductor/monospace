"use client";

import React, { useMemo, useRef, useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";

export type CalendarView = "Day" | "Week" | "Month";

interface CalendarGridProps {
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  currentMonth: Date;
  onMonthChange: (date: Date) => void;
  eventDots: Record<string, string[]>;
  eventLabels?: Record<string, { title: string; color: string }[]>;
  onDoubleClickDate?: (date: Date, anchorRect: DOMRect) => void;
  onAddEvent?: () => void;
  activeView: CalendarView;
  onViewChange: (view: CalendarView) => void;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const isSameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const formatDateKey = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const MONTH_NAMES = [
  "January","February","March","April","May","June",
  "July","August","September","October","November","December",
];

const VIEWS: CalendarView[] = ["Day", "Week", "Month"];

export const CalendarGrid: React.FC<CalendarGridProps> = React.memo(({
  selectedDate,
  onSelectDate,
  currentMonth,
  onMonthChange,
  eventDots,
  eventLabels = {},
  onDoubleClickDate,
  onAddEvent,
  activeView,
  onViewChange,
}) => {
  const today = useMemo(() => new Date(), []);
  const viewSwitcherRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [indicatorStyle, setIndicatorStyle] = useState<{ left: number; width: number }>({ left: 0, width: 0 });

  // Update pill indicator position
  useEffect(() => {
    const idx = VIEWS.indexOf(activeView);
    const btn = btnRefs.current[idx];
    const container = viewSwitcherRef.current;
    if (btn && container) {
      const containerRect = container.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      setIndicatorStyle({
        left: btnRect.left - containerRect.left,
        width: btnRect.width,
      });
    }
  }, [activeView]);

  // Sunday-first calendar days
  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    // Sunday = 0, so startDow is just firstDay.getDay()
    const startDow = firstDay.getDay();

    const days: { date: Date; isCurrentMonth: boolean }[] = [];

    // Fill previous month days
    for (let i = startDow - 1; i >= 0; i--) {
      days.push({ date: new Date(year, month, -i), isCurrentMonth: false });
    }
    // Current month days
    for (let d = 1; d <= lastDay.getDate(); d++) {
      days.push({ date: new Date(year, month, d), isCurrentMonth: true });
    }
    // Fill remaining cells to make 5 or 6 rows
    const totalCells = days.length <= 35 ? 35 : 42;
    const remaining = totalCells - days.length;
    for (let i = 1; i <= remaining; i++) {
      days.push({ date: new Date(year, month + 1, i), isCurrentMonth: false });
    }
    return days;
  }, [currentMonth]);

  const numRows = calendarDays.length / 7;

  const goToPrevMonth = () =>
    onMonthChange(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  const goToNextMonth = () =>
    onMonthChange(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
  const goToToday = () => {
    onMonthChange(new Date(today.getFullYear(), today.getMonth(), 1));
    onSelectDate(new Date(today));
  };

  // Track double-click per cell
  const lastClickRef = useRef<{ key: string; time: number } | null>(null);

  const handleCellClick = useCallback((date: Date, e: React.MouseEvent) => {
    const key = formatDateKey(date);
    const now = Date.now();
    const last = lastClickRef.current;

    if (last && last.key === key && now - last.time < 400) {
      // Double click
      lastClickRef.current = null;
      if (onDoubleClickDate) {
        const target = e.currentTarget as HTMLElement;
        const rect = target.getBoundingClientRect();
        onDoubleClickDate(date, rect);
      }
    } else {
      // Single click
      lastClickRef.current = { key, time: now };
      onSelectDate(new Date(date));
    }
  }, [onSelectDate, onDoubleClickDate]);

  return (
    <div className="flex flex-col h-full bg-[var(--bg-primary)]">
      {/* ── Top Bar (macOS style) ── */}
      <div className="flex items-center justify-between px-4 py-3 shrink-0 border-b border-[var(--border-light)]">
        {/* Left: Add button */}
        <button
          onClick={onAddEvent}
          className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] transition-all duration-150"
          title="New Event"
        >
          <Plus className="w-5 h-5" />
        </button>

        {/* Center: View Switcher Pill */}
        <div className="view-switcher" ref={viewSwitcherRef}>
          <div
            className="view-switcher-indicator"
            style={{ left: indicatorStyle.left, width: indicatorStyle.width }}
          />
          {VIEWS.map((view, i) => (
            <button
              key={view}
              ref={(el) => { btnRefs.current[i] = el; }}
              className={`view-switcher-btn ${activeView === view ? "active" : ""}`}
              onClick={() => onViewChange(view)}
            >
              {view}
            </button>
          ))}
        </div>

        {/* Right: Today + Nav + Title */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5">
            <button
              onClick={goToPrevMonth}
              className="w-7 h-7 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] transition-all duration-150"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={goToToday}
              className="px-3 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-surface)] hover:bg-[var(--bg-active)] rounded-md transition-all duration-150 border border-[var(--border-light)]"
            >
              Today
            </button>
            <button
              onClick={goToNextMonth}
              className="w-7 h-7 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] transition-all duration-150"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ── Month/Year Title ── */}
      <div className="px-5 pt-3 pb-2 shrink-0">
        <h2 className="text-2xl font-display font-bold text-[var(--text-primary)] tracking-tight">
          {MONTH_NAMES[currentMonth.getMonth()]}
          <span className="ml-2 text-[var(--text-muted)] font-normal">
            {currentMonth.getFullYear()}
          </span>
        </h2>
      </div>

      {/* ── Day column headers ── */}
      <div className="grid grid-cols-7 shrink-0 border-b border-[var(--border-light)]">
        {DAYS.map((day) => (
          <div
            key={day}
            className="py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
          >
            {day}
          </div>
        ))}
      </div>

      {/* ── Calendar Grid (flat cells with borders, macOS style) ── */}
      <div className="flex-1 overflow-hidden">
        <div
          className="grid grid-cols-7 h-full"
          style={{ gridTemplateRows: `repeat(${numRows}, 1fr)` }}
        >
          {calendarDays.map(({ date, isCurrentMonth }, i) => {
            const key = formatDateKey(date);
            const isToday = isSameDay(date, today);
            const isSelected = isSameDay(date, selectedDate);
            const labels = eventLabels[key] || [];
            const topLabels = labels.slice(0, 3);
            const extraCount = labels.length - topLabels.length;
            const col = i % 7;
            const row = Math.floor(i / 7);

            return (
              <div
                key={i}
                className={`
                  cal-grid-cell relative flex flex-col p-1.5 cursor-pointer select-none overflow-hidden
                  ${col < 6 ? "border-r border-[var(--border-light)]" : ""}
                  ${row < numRows - 1 ? "border-b border-[var(--border-light)]" : ""}
                  ${isSelected && !isToday ? "bg-[var(--bg-active)]" : ""}
                `}
                onClick={(e) => isCurrentMonth && handleCellClick(date, e)}
                style={{ opacity: isCurrentMonth ? 1 : 0.3 }}
              >
                {/* Date number */}
                <div className="flex items-start justify-end mb-0.5">
                  <span
                    className={`
                      flex items-center justify-center text-[12px] leading-none
                      ${isToday
                        ? "w-[22px] h-[22px] rounded-full bg-[#ef4444] text-white font-bold"
                        : isSelected
                        ? "font-bold text-[var(--text-primary)]"
                        : "text-[var(--text-secondary)] font-medium"
                      }
                    `}
                  >
                    {date.getDate() === 1 && !isToday
                      ? `${MONTH_NAMES[date.getMonth()].slice(0, 3)} ${date.getDate()}`
                      : date.getDate()
                    }
                  </span>
                </div>

                {/* Event chips */}
                <div className="flex flex-col gap-[2px] flex-1 min-h-0 overflow-hidden">
                  {topLabels.map((lbl, j) => (
                    <div
                      key={j}
                      className="event-chip"
                      style={{
                        backgroundColor: lbl.color,
                        color: "white",
                      }}
                      title={lbl.title}
                    >
                      <span className="w-[4px] h-[4px] rounded-full bg-white/60 shrink-0" />
                      <span className="truncate">{lbl.title}</span>
                    </div>
                  ))}
                  {extraCount > 0 && (
                    <span className="text-[9px] text-[var(--text-muted)] font-medium px-1 mt-0.5">
                      +{extraCount} more
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});

CalendarGrid.displayName = "CalendarGrid";
