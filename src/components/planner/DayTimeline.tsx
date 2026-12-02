"use client";

import React, { useMemo, useRef, useState, useCallback, useEffect } from "react";
import { GripVertical, Trash2, Plus, ChevronLeft, ChevronRight, FileText, Calendar } from "lucide-react";
import type { PlannerEvent, Task, Subject } from "@/context/DatabaseContext";

interface DayTimelineProps {
  date: Date;
  events: PlannerEvent[];
  unscheduledTasks: Task[];
  subjects: Subject[];
  onEventUpdate: (id: string, updates: Partial<PlannerEvent>) => void;
  onEventDelete: (id: string) => void;
  onCreateEvent: (startTime: string, endTime: string, anchorRect?: DOMRect) => void;
  onScheduleTask: (task: Task, startTime: string) => void;
  onEditEvent: (event: PlannerEvent, anchorRect?: DOMRect) => void;
  onSelectDate: (date: Date) => void;
  currentMonth: Date;
  onMonthChange: (date: Date) => void;
  selectedDate: Date;
}

const START_HOUR = 6;
const END_HOUR = 23;
const HOUR_HEIGHT = 54;
const SLOT_MINUTES = 15;
const MIN_EVENT_MINUTES = 30; // Minimum 30 min duration so blocks can always be easily grabbed and expanded again
const TOTAL_HOURS = END_HOUR - START_HOUR;

const timeToMinutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

const minutesToTime = (mins: number) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

const snapToSlot = (mins: number) => Math.round(mins / SLOT_MINUTES) * SLOT_MINUTES;

const formatHourLabel = (hour: number) => {
  const ampm = hour >= 12 ? "PM" : "AM";
  const h12 = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
  return `${h12} ${ampm}`;
};

const formatTimeDisplay = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
};

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MINI_DAYS = ["S", "M", "T", "W", "T", "F", "S"];

const isSameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const FALLBACK_RGB = { r: 107, g: 114, b: 128 };

const hexToRgb = (hex: string) => {
  // parseInt() never throws, so the old try/catch could never fire: validate instead
  // so a malformed colour falls back to grey rather than rgba(NaN,NaN,NaN,…).
  const match = /^#?([0-9a-f]{6})$/i.exec(hex?.trim() ?? "");
  if (!match) return FALLBACK_RGB;
  const value = parseInt(match[1], 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
};

const PRIORITY_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  low: { label: "Low", color: "#6b7280", bg: "rgba(107,114,128,0.1)" },
  medium: { label: "Medium", color: "#3b82f6", bg: "rgba(59,130,246,0.1)" },
  high: { label: "High", color: "#f59e0b", bg: "rgba(245,158,11,0.1)" },
  urgent: { label: "Urgent", color: "#ef4444", bg: "rgba(239,68,68,0.1)" },
};

// ── Mini Month Grid Component (Synced with Calendar) ──
const MiniMonthGrid: React.FC<{
  currentMonth: Date;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  onMonthChange: (date: Date) => void;
}> = React.memo(({ currentMonth, selectedDate, onSelectDate, onMonthChange }) => {
  const today = useMemo(() => new Date(), []);

  const miniDays = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startDow = firstDay.getDay();

    const days: { date: Date; isCurrentMonth: boolean }[] = [];

    for (let i = startDow - 1; i >= 0; i--) {
      days.push({ date: new Date(year, month, -i), isCurrentMonth: false });
    }
    for (let d = 1; d <= lastDay.getDate(); d++) {
      days.push({ date: new Date(year, month, d), isCurrentMonth: true });
    }
    const totalCells = days.length <= 35 ? 35 : 42;
    const remaining = totalCells - days.length;
    for (let i = 1; i <= remaining; i++) {
      days.push({ date: new Date(year, month + 1, i), isCurrentMonth: false });
    }
    return days;
  }, [currentMonth]);

  const goToPrevMonth = () =>
    onMonthChange(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  const goToNextMonth = () =>
    onMonthChange(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));

  return (
    <div className="px-4 py-3 select-none">
      {/* Mini month header */}
      <div className="flex items-center justify-between mb-2">
        <button
          onClick={goToPrevMonth}
          className="w-5 h-5 flex items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] transition-colors"
          title="Previous Month"
        >
          <ChevronLeft className="w-3 h-3" />
        </button>
        <span className="text-xs font-semibold text-[var(--text-primary)]">
          {MONTHS[currentMonth.getMonth()]} {currentMonth.getFullYear()}
        </span>
        <button
          onClick={goToNextMonth}
          className="w-5 h-5 flex items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] transition-colors"
          title="Next Month"
        >
          <ChevronRight className="w-3 h-3" />
        </button>
      </div>

      {/* Day of week abbreviations */}
      <div className="grid grid-cols-7 mb-1">
        {MINI_DAYS.map((d, i) => (
          <div key={i} className="text-center text-[9px] font-mono font-semibold text-[var(--text-muted)]">
            {d}
          </div>
        ))}
      </div>

      {/* Mini grid cells */}
      <div className="grid grid-cols-7 gap-y-0.5">
        {miniDays.map(({ date, isCurrentMonth }, i) => {
          const isToday = isSameDay(date, today);
          const isSelected = isSameDay(date, selectedDate);

          return (
            <button
              key={i}
              type="button"
              onClick={() => onSelectDate(new Date(date))}
              className={`
                w-6 h-6 mx-auto flex items-center justify-center text-[10px] rounded-full transition-all cursor-pointer font-mono
                ${
                  isToday
                    ? "bg-rose-500 text-white font-bold shadow-xs"
                    : isSelected
                    ? "bg-[var(--text-primary)] text-[var(--bg-primary)] font-bold shadow-xs"
                    : isCurrentMonth
                    ? "text-[var(--text-primary)] hover:bg-[var(--bg-active)]"
                    : "text-[var(--text-muted)] opacity-30 hover:opacity-70"
                }
              `}
            >
              {date.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
});

MiniMonthGrid.displayName = "MiniMonthGrid";

/**
 * DayTimeline Component (Daily Planner)
 *
 * Real-time time-blocking daily schedule, fully connected with the calendar:
 * - Automatically displays events for selectedDate
 * - Visual indicator for current time
 * - Click or drag on time slot creates events pre-tagged for selectedDate
 * - Event blocks show title, time, subject, and notes preview
 * - Clicking an event block opens the inspector with all notes
 * - Supports drag-to-schedule from Unscheduled Tasks inbox
 */
export const DayTimeline: React.FC<DayTimelineProps> = React.memo(({
  date,
  events,
  unscheduledTasks,
  subjects,
  onEventUpdate,
  onEventDelete,
  onCreateEvent,
  onScheduleTask,
  onEditEvent,
  onSelectDate,
  currentMonth,
  onMonthChange,
  selectedDate,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);

  // Current time tracking
  const [nowMinutes, setNowMinutes] = useState(() => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  });

  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date();
      setNowMinutes(now.getHours() * 60 + now.getMinutes());
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const isToday = isSameDay(date, new Date());

  // Date headline label
  const dateLabel = useMemo(() => {
    const dow = WEEKDAYS[date.getDay()];
    const m = MONTHS[date.getMonth()];
    return `${dow}, ${m} ${date.getDate()}`;
  }, [date]);

  // Subject lookup
  const getSubjectName = useCallback(
    (subjectId: string | null) => {
      if (!subjectId) return null;
      return subjects.find((s) => s.id === subjectId)?.name || null;
    },
    [subjects]
  );

  const minutesToPx = useCallback((mins: number) => {
    const clamped = Math.max(START_HOUR * 60, Math.min(mins, END_HOUR * 60));
    return ((clamped - START_HOUR * 60) / 60) * HOUR_HEIGHT;
  }, []);

  const pxToMinutes = useCallback((px: number) => {
    return START_HOUR * 60 + (px / HOUR_HEIGHT) * 60;
  }, []);

  // ── Drag & Resize State ──
  const [dragState, setDragState] = useState<{
    type: "move" | "resize" | "task";
    eventId: string;
    originalStartMins: number;
    originalEndMins: number;
    startY: number;
    currentOffsetY: number;
    task?: Task;
  } | null>(null);

  const hasDraggedRef = useRef(false);
  const dragCleanupTimerRef = useRef<NodeJS.Timeout | null>(null);

  const handlePointerDown = (
    e: React.PointerEvent,
    type: "move" | "resize",
    event: PlannerEvent
  ) => {
    e.stopPropagation();
    e.preventDefault();
    hasDraggedRef.current = false;
    if (dragCleanupTimerRef.current) {
      clearTimeout(dragCleanupTimerRef.current);
    }
    setDragState({
      type,
      eventId: event.id,
      originalStartMins: timeToMinutes(event.startTime),
      originalEndMins: timeToMinutes(event.endTime),
      startY: e.clientY,
      currentOffsetY: 0,
    });
  };

  const handleTaskPointerDown = (e: React.PointerEvent, task: Task) => {
    e.preventDefault();
    hasDraggedRef.current = false;
    if (dragCleanupTimerRef.current) {
      clearTimeout(dragCleanupTimerRef.current);
    }
    setDragState({
      type: "task",
      eventId: "",
      originalStartMins: 0,
      originalEndMins: 60,
      startY: e.clientY,
      currentOffsetY: 0,
      task,
    });
  };

  // Window pointer listeners ensure smooth, uninterrupted drag/resize across the whole page
  useEffect(() => {
    if (!dragState) return;

    const handleWindowPointerMove = (e: PointerEvent) => {
      const offset = e.clientY - dragState.startY;
      if (Math.abs(offset) > 3) {
        hasDraggedRef.current = true;
      }
      setDragState((prev) => (prev ? { ...prev, currentOffsetY: offset } : null));
    };

    const handleWindowPointerUp = () => {
      const delta = (dragState.currentOffsetY / HOUR_HEIGHT) * 60;

      if (hasDraggedRef.current) {
        if (dragState.type === "move") {
          const dur = dragState.originalEndMins - dragState.originalStartMins;
          const newStart = Math.max(
            START_HOUR * 60,
            Math.min(snapToSlot(dragState.originalStartMins + delta), END_HOUR * 60 - dur)
          );
          onEventUpdate(dragState.eventId, {
            startTime: minutesToTime(newStart),
            endTime: minutesToTime(newStart + dur),
          });
        } else if (dragState.type === "resize") {
          const maxEnd = END_HOUR * 60;
          const minEnd = Math.min(dragState.originalStartMins + MIN_EVENT_MINUTES, maxEnd);
          const newEnd = Math.min(
            Math.max(minEnd, snapToSlot(dragState.originalEndMins + delta)),
            maxEnd
          );
          onEventUpdate(dragState.eventId, { endTime: minutesToTime(newEnd) });
        } else if (dragState.type === "task" && dragState.task && containerRef.current) {
          const rect = containerRef.current.getBoundingClientRect();
          const relY = dragState.startY + dragState.currentOffsetY - rect.top + containerRef.current.scrollTop;
          const clamped = Math.max(
            START_HOUR * 60,
            Math.min(snapToSlot(pxToMinutes(relY)), (END_HOUR - 1) * 60)
          );
          onScheduleTask(dragState.task, minutesToTime(clamped));
        }
      }

      setDragState(null);
      dragCleanupTimerRef.current = setTimeout(() => {
        hasDraggedRef.current = false;
      }, 150);
    };

    window.addEventListener("pointermove", handleWindowPointerMove);
    window.addEventListener("pointerup", handleWindowPointerUp);
    return () => {
      window.removeEventListener("pointermove", handleWindowPointerMove);
      window.removeEventListener("pointerup", handleWindowPointerUp);
    };
  }, [dragState, onEventUpdate, onScheduleTask, pxToMinutes]);

  // Compute live visual coordinates for events during drag/resize
  const getEventStyle = (event: PlannerEvent) => {
    let startMins = timeToMinutes(event.startTime);
    let endMins = timeToMinutes(event.endTime);
    if (dragState?.eventId === event.id) {
      const delta = (dragState.currentOffsetY / HOUR_HEIGHT) * 60;
      if (dragState.type === "move") {
        const dur = endMins - startMins;
        startMins = Math.max(
          START_HOUR * 60,
          Math.min(snapToSlot(dragState.originalStartMins + delta), END_HOUR * 60 - dur)
        );
        endMins = startMins + dur;
      } else if (dragState.type === "resize") {
        const maxEnd = END_HOUR * 60;
        const minEnd = Math.min(dragState.originalStartMins + MIN_EVENT_MINUTES, maxEnd);
        endMins = Math.min(
          Math.max(minEnd, snapToSlot(dragState.originalEndMins + delta)),
          maxEnd
        );
      }
    }
    const durationMins = Math.max(endMins - startMins, MIN_EVENT_MINUTES);
    return {
      top: minutesToPx(startMins),
      height: Math.max((durationMins / 60) * HOUR_HEIGHT, 28),
      liveStartMins: startMins,
      liveEndMins: endMins,
    };
  };

  const handleGridMouseMove = (e: React.MouseEvent) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const relY = e.clientY - rect.top + containerRef.current.scrollTop;
    const mins = snapToSlot(pxToMinutes(relY));
    setHoverSlot(mins >= START_HOUR * 60 && mins < END_HOUR * 60 ? mins : null);
  };

  const handleGridClick = (e: React.MouseEvent) => {
    if (dragState || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const relY = e.clientY - rect.top + containerRef.current.scrollTop;
    const mins = snapToSlot(pxToMinutes(relY));
    if (mins >= START_HOUR * 60 && mins < END_HOUR * 60) {
      const start = minutesToTime(mins);
      const end = minutesToTime(mins + 60);
      onCreateEvent(start, end, (e.target as HTMLElement).getBoundingClientRect());
    }
  };

  const nowTop = isToday ? minutesToPx(nowMinutes) : -1;
  const showNow = isToday && nowMinutes >= START_HOUR * 60 && nowMinutes <= END_HOUR * 60;

  return (
    <div className="flex flex-col h-full bg-[var(--bg-primary)] select-none">
      
      {/* ── Daily Planner Header ── */}
      <div className="px-5 py-3 shrink-0 border-b border-[var(--border-light)] bg-[var(--bg-sidebar)]/30">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center space-x-2">
              <Calendar className="w-4 h-4 text-[var(--text-muted)]" />
              <h2 className="text-base font-display font-bold text-[var(--text-primary)] tracking-tight">
                {dateLabel}
              </h2>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5 font-mono">
              {isToday && <span className="text-rose-500 font-bold mr-1.5">● Today</span>}
              <span>{events.length} scheduled block{events.length !== 1 ? "s" : ""}</span>
            </p>
          </div>

          <button
            onClick={(e) => onCreateEvent("09:00", "10:00", e.currentTarget.getBoundingClientRect())}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[var(--text-primary)] text-[var(--bg-primary)] hover:opacity-90 active:scale-[0.98] rounded-md transition-all shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Block</span>
          </button>
        </div>
      </div>

      {/* ── Timeline Scroll Container ── */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto relative"
        onMouseMove={handleGridMouseMove}
        onMouseLeave={() => setHoverSlot(null)}
        style={{
          cursor: dragState
            ? dragState.type === "resize"
              ? "ns-resize"
              : "grabbing"
            : undefined,
          userSelect: dragState ? "none" : undefined,
        }}
      >
        <div
          className="relative"
          style={{ height: TOTAL_HOURS * HOUR_HEIGHT + 32 }}
          onClick={handleGridClick}
        >
          {/* Hour grid lines */}
          {Array.from({ length: TOTAL_HOURS + 1 }, (_, i) => {
            const hour = START_HOUR + i;
            const top = i * HOUR_HEIGHT + 16;
            return (
              <React.Fragment key={hour}>
                <div className="absolute left-0 right-0 flex items-center" style={{ top }}>
                  <span className="w-14 text-right pr-3 text-[10px] font-mono text-[var(--text-muted)] font-medium shrink-0">
                    {formatHourLabel(hour)}
                  </span>
                  <div className="flex-1 h-px bg-[var(--border-light)]" />
                </div>
                {/* Half-hour dashed divider */}
                {i < TOTAL_HOURS && (
                  <div
                    className="absolute left-0 right-0 flex items-center"
                    style={{ top: top + HOUR_HEIGHT / 2 }}
                  >
                    <span className="w-14 shrink-0" />
                    <div className="flex-1 h-px opacity-30 border-t border-dashed border-[var(--border-light)]" />
                  </div>
                )}
              </React.Fragment>
            );
          })}

          {/* Hover time slot ghost */}
          {hoverSlot !== null && !dragState && (
            <div
              className="absolute left-14 right-3 z-5 pointer-events-none"
              style={{ top: minutesToPx(hoverSlot) + 16, height: HOUR_HEIGHT }}
            >
              <div className="h-full rounded-lg border border-dashed border-[var(--text-primary)]/30 bg-[var(--bg-active)]/40 flex items-center px-4">
                <span className="text-[11px] font-mono text-[var(--text-secondary)] font-medium">
                  + Add event at {formatTimeDisplay(minutesToTime(hoverSlot))}
                </span>
              </div>
            </div>
          )}

          {/* Red line indicator for current time */}
          {showNow && (
            <div
              className="absolute left-14 right-0 z-20 pointer-events-none"
              style={{ top: nowTop + 16 }}
            >
              <div className="relative flex items-center">
                <div className="absolute -left-1.5 w-3 h-3 rounded-full bg-rose-500 shadow-xs" />
                <div className="ml-1 flex-1 h-[2px] bg-rose-500" />
              </div>
            </div>
          )}

          {/* Rendered Event Blocks */}
          {events.map((event) => {
            const { top, height, liveStartMins, liveEndMins } = getEventStyle(event);
            const isDragging = dragState?.eventId === event.id;
            const isResizing = isDragging && dragState?.type === "resize";
            const subName = getSubjectName(event.subjectId);
            const rgb = hexToRgb(event.color);
            const isShort = height <= 36;
            const displayStartTime = minutesToTime(liveStartMins);
            const displayEndTime = minutesToTime(liveEndMins);

            return (
              <div
                key={event.id}
                className={`absolute left-14 right-3 rounded-lg group cursor-pointer border select-none ${
                  isDragging
                    ? "z-30 shadow-xl opacity-95 ring-2 ring-[var(--text-primary)]/20 transition-none"
                    : "z-10 shadow-xs hover:shadow-md transition-all"
                }`}
                style={{
                  top: top + 16,
                  height: Math.max(height, 28),
                  backgroundColor: `rgba(${rgb.r},${rgb.g},${rgb.b},0.12)`,
                  borderColor: `rgba(${rgb.r},${rgb.g},${rgb.b},0.35)`,
                  borderLeftWidth: "4px",
                  borderLeftColor: event.color,
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (hasDraggedRef.current) return;
                  onEditEvent(event, e.currentTarget.getBoundingClientRect());
                }}
              >
                {/* Drag Handle to Move */}
                <div
                  className="absolute top-1 left-1 bottom-3.5 w-3.5 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing opacity-0 group-hover:opacity-100 transition-opacity z-10"
                  onPointerDown={(e) => handlePointerDown(e, "move", event)}
                  onClick={(e) => e.stopPropagation()}
                  title="Drag to move"
                >
                  <GripVertical className="w-3 h-3 text-[var(--text-muted)]" />
                </div>

                {/* Event Content Details */}
                <div className="pl-4 pr-6 flex flex-col justify-center h-full py-0.5 overflow-hidden">
                  <div className="flex items-center space-x-1.5 min-w-0">
                    <span
                      className="text-xs font-semibold truncate leading-tight"
                      style={{ color: event.color }}
                    >
                      {event.title}
                    </span>
                    {event.description && (
                      <span title={`Notes: ${event.description}`} className="text-[var(--text-muted)] shrink-0">
                        <FileText className="w-3 h-3" />
                      </span>
                    )}
                  </div>

                  {!isShort && (
                    <div className="flex items-center gap-2 mt-0.5 text-[10px] text-[var(--text-secondary)] font-mono">
                      <span>{formatTimeDisplay(displayStartTime)} – {formatTimeDisplay(displayEndTime)}</span>
                      {subName && (
                        <span className="inline-flex items-center gap-1 font-sans">
                          <span>·</span>
                          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: event.color }} />
                          <span className="truncate">{subName}</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Live Resizing Time Badge */}
                {isResizing && (
                  <div className="absolute top-1 right-1.5 px-1.5 py-0.5 bg-[var(--bg-primary)] text-[var(--text-primary)] rounded text-[9px] font-mono font-bold shadow-xs border border-[var(--border-light)] z-20 pointer-events-none">
                    {formatTimeDisplay(displayStartTime)} – {formatTimeDisplay(displayEndTime)}
                  </div>
                )}

                {/* Delete Button on Hover (hidden during drag/resize) */}
                {!isDragging && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEventDelete(event.id);
                    }}
                    className="absolute top-1.5 right-1.5 p-1 opacity-0 group-hover:opacity-100 rounded text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-all z-20"
                    title="Delete event"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}

                {/* Resize Handle on Bottom Edge */}
                <div
                  className="absolute bottom-0 left-0 right-0 h-3.5 cursor-ns-resize z-20 flex items-center justify-center group/resize select-none touch-none"
                  onPointerDown={(e) => handlePointerDown(e, "resize", event)}
                  onClick={(e) => e.stopPropagation()}
                  title="Drag bottom edge to resize duration"
                >
                  <div
                    className={`w-8 h-[3px] rounded-full transition-all ${
                      isResizing
                        ? "bg-[var(--text-primary)] opacity-100 scale-y-125"
                        : "bg-[var(--text-muted)] opacity-30 group-hover:opacity-75 group-hover/resize:opacity-100 group-hover/resize:scale-y-125 group-hover/resize:bg-[var(--text-primary)]"
                    }`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Unscheduled Tasks Inbox ── */}
      {unscheduledTasks.length > 0 && (
        <div className="border-t border-[var(--border-light)] px-4 py-3 shrink-0 max-h-36 overflow-y-auto bg-[var(--bg-surface)]">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--text-muted)]">
              Tasks Inbox — Drag to Schedule
            </h3>
            <span className="text-[10px] font-mono text-[var(--text-muted)]">
              {unscheduledTasks.length} pending
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            {unscheduledTasks.slice(0, 5).map((task) => {
              const sub = subjects.find((s) => s.id === task.subjectId);
              const pCfg = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG.medium;
              return (
                <div
                  key={task.id}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-md border border-[var(--border-light)] bg-[var(--bg-primary)] hover:border-[var(--border-medium)] cursor-grab active:cursor-grabbing transition-all text-xs touch-none shadow-xs"
                  onPointerDown={(e) => handleTaskPointerDown(e, task)}
                >
                  <GripVertical className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: pCfg.color }}
                  />
                  <span className="text-[var(--text-primary)] truncate flex-1 font-medium">
                    {task.title}
                  </span>
                  {sub && (
                    <span
                      className="text-[9px] font-bold px-1.5 py-0.5 rounded-sm shrink-0"
                      style={{
                        backgroundColor: sub.color + "20",
                        color: sub.color,
                      }}
                    >
                      {sub.name}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Synchronized Mini Month Navigator ── */}
      <div className="border-t border-[var(--border-light)] bg-[var(--bg-sidebar)]/50 shrink-0">
        <MiniMonthGrid
          currentMonth={currentMonth}
          selectedDate={selectedDate}
          onSelectDate={onSelectDate}
          onMonthChange={onMonthChange}
        />
      </div>

    </div>
  );
});

DayTimeline.displayName = "DayTimeline";
