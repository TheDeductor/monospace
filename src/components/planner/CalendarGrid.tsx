"use client";

import React, { useMemo, useRef, useCallback } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { PlannerEvent, Subject } from "@/context/DatabaseContext";

interface CalendarGridProps {
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  currentMonth: Date;
  onMonthChange: (date: Date) => void;
  events: PlannerEvent[];
  onEventClick?: (event: PlannerEvent, anchorRect: DOMRect) => void;
  onDoubleClickDate?: (date: Date, anchorRect: DOMRect) => void;
  onAddEvent?: () => void;
  subjects: Subject[];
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
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/**
 * macOS Calendar Month Grid Component
 *
 * True Apple Calendar aesthetic with:
 * - Crisp month header with < Today > navigation
 * - Real clickable event pills that open the event inspector
 * - Smooth hover states and cell double-click creation
 * - Monochrome-first minimalist palette with subject accent dots
 */
export const CalendarGrid: React.FC<CalendarGridProps> = React.memo(({
  selectedDate,
  onSelectDate,
  currentMonth,
  onMonthChange,
  events,
  onEventClick,
  onDoubleClickDate,
  onAddEvent,
}) => {
  const today = useMemo(() => new Date(), []);


  // Group events by date key
  const eventsByDate = useMemo(() => {
    const map: Record<string, PlannerEvent[]> = {};
    for (const evt of events) {
      if (!map[evt.date]) map[evt.date] = [];
      map[evt.date].push(evt);
    }
    for (const k of Object.keys(map)) {
      map[k].sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return map;
  }, [events]);

  // Calendar day calculation (Sunday first)
  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startDow = firstDay.getDay();

    const days: { date: Date; isCurrentMonth: boolean }[] = [];

    // Prev month days
    for (let i = startDow - 1; i >= 0; i--) {
      days.push({ date: new Date(year, month, -i), isCurrentMonth: false });
    }
    // Current month days
    for (let d = 1; d <= lastDay.getDate(); d++) {
      days.push({ date: new Date(year, month, d), isCurrentMonth: true });
    }
    // Remaining cells to fill grid (35 or 42)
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

  // Double-click detection for cell
  const lastClickRef = useRef<{ key: string; time: number } | null>(null);

  const handleCellClick = useCallback((date: Date, e: React.MouseEvent) => {
    const key = formatDateKey(date);
    const now = Date.now();
    const last = lastClickRef.current;

    if (last && last.key === key && now - last.time < 350) {
      // Double click → open popover anchored to cell
      lastClickRef.current = null;
      if (onDoubleClickDate) {
        const target = e.currentTarget as HTMLElement;
        const rect = target.getBoundingClientRect();
        onDoubleClickDate(date, rect);
      }
    } else {
      // Single click → select date
      lastClickRef.current = { key, time: now };
      onSelectDate(new Date(date));
    }
  }, [onSelectDate, onDoubleClickDate]);

  return (
    <div className="flex flex-col h-full bg-[var(--bg-primary)] select-none">
      
      {/* ── macOS Top Bar ── */}
      <div className="flex items-center justify-between px-4 py-2.5 shrink-0 border-b border-[var(--border-light)] bg-[var(--bg-sidebar)]/30">
        
        {/* Left: + Button and Month/Year */}
        <div className="flex items-center space-x-3">
          <button
            onClick={onAddEvent}
            className="w-7 h-7 flex items-center justify-center rounded-md border border-[var(--border-medium)] bg-[var(--bg-surface)] hover:bg-[var(--bg-active)] text-[var(--text-primary)] transition-colors shadow-xs"
            title="Create Event (Ctrl+N)"
          >
            <Plus className="w-4 h-4" />
          </button>

          <h2 className="text-lg sm:text-xl font-display font-bold text-[var(--text-primary)] tracking-tight">
            {MONTH_NAMES[currentMonth.getMonth()]}
            <span className="ml-1.5 text-[var(--text-muted)] font-normal">
              {currentMonth.getFullYear()}
            </span>
          </h2>
        </div>

        {/* Right: < Today > Navigation */}
        <div className="flex items-center space-x-1">
          <div className="inline-flex items-center bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-md shadow-xs overflow-hidden">
            <button
              onClick={goToPrevMonth}
              className="px-2 py-1 hover:bg-[var(--bg-active)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors border-r border-[var(--border-light)]"
              title="Previous Month"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={goToToday}
              className="px-3 py-1 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-active)] transition-colors"
            >
              Today
            </button>
            <button
              onClick={goToNextMonth}
              className="px-2 py-1 hover:bg-[var(--bg-active)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors border-l border-[var(--border-light)]"
              title="Next Month"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

      </div>

      {/* ── Day Column Headers ── */}
      <div className="grid grid-cols-7 shrink-0 border-b border-[var(--border-light)] bg-[var(--bg-sidebar)]/20">
        {DAYS.map((day) => (
          <div
            key={day}
            className="py-1.5 text-center text-[10px] font-mono font-semibold uppercase tracking-wider text-[var(--text-muted)]"
          >
            {day}
          </div>
        ))}
      </div>

      {/* ── Month Grid Matrix ── */}
      <div className="flex-1 overflow-hidden">
        <div
          className="grid grid-cols-7 h-full bg-[var(--bg-primary)]"
          style={{ gridTemplateRows: `repeat(${numRows}, 1fr)` }}
        >
          {calendarDays.map(({ date, isCurrentMonth }, i) => {
            const key = formatDateKey(date);
            const isToday = isSameDay(date, today);
            const isSelected = isSameDay(date, selectedDate);
            const dayEventsList = eventsByDate[key] || [];
            const topEvents = dayEventsList.slice(0, 3);
            const extraCount = dayEventsList.length - topEvents.length;
            const col = i % 7;
            const row = Math.floor(i / 7);

            return (
              <div
                key={key + i}
                className={`
                  cal-grid-cell group relative flex flex-col p-1.5 cursor-pointer overflow-hidden transition-colors
                  ${col < 6 ? "border-r border-[var(--border-light)]" : ""}
                  ${row < numRows - 1 ? "border-b border-[var(--border-light)]" : ""}
                  ${isSelected ? "bg-[var(--bg-active)]/70" : "hover:bg-[var(--bg-active)]/30"}
                `}
                onClick={(e) => isCurrentMonth && handleCellClick(date, e)}
                style={{ opacity: isCurrentMonth ? 1 : 0.35 }}
              >
                {/* Cell Header: Date Number */}
                <div className="flex items-center justify-between mb-1">
                  {/* Subtle plus button visible on hover */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectDate(new Date(date));
                      if (onDoubleClickDate) {
                        const cell = e.currentTarget.closest(".cal-grid-cell") as HTMLElement;
                        onDoubleClickDate(date, cell.getBoundingClientRect());
                      }
                    }}
                    className="w-4 h-4 rounded flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-[var(--border-medium)] text-[var(--text-muted)] transition-opacity"
                    title="Add event here"
                  >
                    <Plus className="w-2.5 h-2.5" />
                  </button>

                  <span
                    className={`
                      text-[11px] font-mono leading-none
                      ${
                        isToday
                          ? "w-5 h-5 rounded-full bg-rose-500 text-white font-bold flex items-center justify-center shadow-xs"
                          : isSelected
                          ? "font-bold text-[var(--text-primary)]"
                          : "text-[var(--text-secondary)] font-medium"
                      }
                    `}
                  >
                    {date.getDate() === 1 && !isToday
                      ? `${MONTH_NAMES[date.getMonth()].slice(0, 3)} 1`
                      : date.getDate()}
                  </span>
                </div>

                {/* Event Pills (Clickable into Inspector) */}
                <div className="flex flex-col gap-1 flex-1 min-h-0 overflow-hidden">
                  {topEvents.map((evt) => (
                    <div
                      key={evt.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectDate(new Date(date));
                        if (onEventClick) {
                          const rect = e.currentTarget.getBoundingClientRect();
                          onEventClick(evt, rect);
                        }
                      }}
                      className="event-chip text-[10px] font-medium px-1.5 py-0.5 rounded flex items-center space-x-1 shadow-xs hover:opacity-90 active:scale-[0.98] transition-all"
                      style={{
                        backgroundColor: evt.color || "#00c9c8",
                        color: "#ffffff",
                      }}
                      title={`${evt.title} (${evt.startTime} - ${evt.endTime})${evt.description ? `\n\nNotes: ${evt.description}` : ""}`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-white/80 shrink-0" />
                      <span className="truncate font-sans font-semibold">{evt.title}</span>
                    </div>
                  ))}

                  {extraCount > 0 && (
                    <span className="text-[9px] text-[var(--text-muted)] font-mono px-1 font-semibold">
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
