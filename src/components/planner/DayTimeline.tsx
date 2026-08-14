"use client";

import React, { useMemo, useRef, useState, useCallback, useEffect } from "react";
import { GripVertical, Trash2, Plus, ChevronLeft, ChevronRight } from "lucide-react";
import type { PlannerEvent, Task, Subject } from "@/context/DatabaseContext";

interface DayTimelineProps {
  date: Date;
  events: PlannerEvent[];
  unscheduledTasks: Task[];
  subjects: Subject[];
  onEventUpdate: (id: string, updates: Partial<PlannerEvent>) => void;
  onEventDelete: (id: string) => void;
  onCreateEvent: (startTime: string, endTime: string) => void;
  onScheduleTask: (task: Task, startTime: string) => void;
  onEditEvent: (event: PlannerEvent) => void;
  onSelectDate: (date: Date) => void;
  currentMonth: Date;
  onMonthChange: (date: Date) => void;
  selectedDate: Date;
}

const START_HOUR = 6;
const END_HOUR = 23;
const HOUR_HEIGHT = 56;
const SLOT_MINUTES = 15;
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

const WEEKDAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const MINI_DAYS = ["S","M","T","W","T","F","S"];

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

const hexToRgb = (hex: string) => {
  try {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return { r, g, b };
  } catch {
    return { r: 0, g: 201, b: 200 };
  }
};

const PRIORITY_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  low:    { label: "Low",    color: "#6b7280", bg: "rgba(107,114,128,0.12)" },
  medium: { label: "Medium", color: "#3b82f6", bg: "rgba(59,130,246,0.12)"  },
  high:   { label: "High",   color: "#f59e0b", bg: "rgba(245,158,11,0.12)"  },
  urgent: { label: "Urgent", color: "#ef4444", bg: "rgba(239,68,68,0.12)"   },
};

// ── Mini Month Grid Component ──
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
    <div className="px-4 py-3">
      {/* Month header */}
      <div className="flex items-center justify-between mb-2">
        <button
          onClick={goToPrevMonth}
          className="w-6 h-6 flex items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] transition-all duration-100"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <span className="text-[12px] font-semibold text-[var(--text-primary)]">
          {MONTHS[currentMonth.getMonth()]} {currentMonth.getFullYear()}
        </span>
        <button
          onClick={goToNextMonth}
          className="w-6 h-6 flex items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] transition-all duration-100"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Day headers */}
      <div className="grid grid-cols-7 mb-1">
        {MINI_DAYS.map((d, i) => (
          <div key={i} className="text-center text-[9px] font-semibold text-[var(--text-muted)] uppercase">
            {d}
          </div>
        ))}
      </div>

      {/* Day grid */}
      <div className="grid grid-cols-7 gap-y-0.5">
        {miniDays.map(({ date, isCurrentMonth }, i) => {
          const isT = isSameDay(date, today);
          const isSel = isSameDay(date, selectedDate);
          let cls = "mini-month-cell";
          if (!isCurrentMonth) cls += " other-month";
          if (isT) cls += " today";
          else if (isSel) cls += " selected";

          return (
            <div className="flex items-center justify-center" key={i}>
              <button
                className={cls}
                onClick={() => isCurrentMonth && onSelectDate(new Date(date))}
              >
                {date.getDate()}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
});

MiniMonthGrid.displayName = "MiniMonthGrid";


// ── Main DayTimeline Component ──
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
  const [dragState, setDragState] = useState<{
    type: "move" | "resize" | "task";
    eventId?: string;
    task?: Task;
    startY: number;
    originalStartMins: number;
    originalEndMins: number;
    currentOffsetY: number;
  } | null>(null);

  const [nowMinutes, setNowMinutes] = useState(() => {
    const n = new Date();
    return n.getHours() * 60 + n.getMinutes();
  });
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);

  useEffect(() => {
    const iv = setInterval(() => {
      const n = new Date();
      setNowMinutes(n.getHours() * 60 + n.getMinutes());
    }, 60000);
    return () => clearInterval(iv);
  }, []);

  const isToday = useMemo(() => {
    const now = new Date();
    return (
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate()
    );
  }, [date]);

  const dateLabel = `${WEEKDAYS[date.getDay()]}, ${MONTHS[date.getMonth()]} ${date.getDate()}`;

  const minutesToPx = useCallback(
    (mins: number) => ((mins - START_HOUR * 60) / 60) * HOUR_HEIGHT,
    []
  );

  const pxToMinutes = useCallback(
    (px: number) => (px / HOUR_HEIGHT) * 60 + START_HOUR * 60,
    []
  );

  const getSubjectName = (id: string | null) =>
    id ? subjects.find((s) => s.id === id)?.name ?? null : null;

  // ── Drag handlers ──────────────────────────────────────────────
  const handlePointerDown = useCallback(
    (e: React.PointerEvent, type: "move" | "resize", event: PlannerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
      setDragState({
        type,
        eventId: event.id,
        startY: e.clientY,
        originalStartMins: timeToMinutes(event.startTime),
        originalEndMins: timeToMinutes(event.endTime),
        currentOffsetY: 0,
      });
    },
    []
  );

  const handleTaskPointerDown = useCallback((e: React.PointerEvent, task: Task) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDragState({
      type: "task",
      task,
      startY: e.clientY,
      originalStartMins: 540,
      originalEndMins: 600,
      currentOffsetY: 0,
    });
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!dragState) return;
      setDragState((prev) => prev ? { ...prev, currentOffsetY: e.clientY - dragState.startY } : null);
    },
    [dragState]
  );

  const handlePointerUp = useCallback(() => {
    if (!dragState) return;
    const delta = (dragState.currentOffsetY / HOUR_HEIGHT) * 60;

    if (dragState.type === "move" && dragState.eventId) {
      const dur = dragState.originalEndMins - dragState.originalStartMins;
      const newStart = Math.max(START_HOUR * 60, Math.min(snapToSlot(dragState.originalStartMins + delta), END_HOUR * 60 - dur));
      onEventUpdate(dragState.eventId, { startTime: minutesToTime(newStart), endTime: minutesToTime(newStart + dur) });
    } else if (dragState.type === "resize" && dragState.eventId) {
      const newEnd = Math.max(dragState.originalStartMins + SLOT_MINUTES, Math.min(snapToSlot(dragState.originalEndMins + delta), END_HOUR * 60));
      onEventUpdate(dragState.eventId, { endTime: minutesToTime(newEnd) });
    } else if (dragState.type === "task" && dragState.task && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const relY = dragState.startY + dragState.currentOffsetY - rect.top + containerRef.current.scrollTop;
      const clamped = Math.max(START_HOUR * 60, Math.min(snapToSlot(pxToMinutes(relY)), (END_HOUR - 1) * 60));
      onScheduleTask(dragState.task, minutesToTime(clamped));
    }
    setDragState(null);
  }, [dragState, onEventUpdate, onScheduleTask, pxToMinutes]);

  // ── Event layout ───────────────────────────────────────────────
  const getEventStyle = (event: PlannerEvent) => {
    let startMins = timeToMinutes(event.startTime);
    let endMins = timeToMinutes(event.endTime);
    if (dragState?.eventId === event.id) {
      const delta = (dragState.currentOffsetY / HOUR_HEIGHT) * 60;
      if (dragState.type === "move") {
        const dur = endMins - startMins;
        startMins = Math.max(START_HOUR * 60, Math.min(snapToSlot(dragState.originalStartMins + delta), END_HOUR * 60 - dur));
        endMins = startMins + dur;
      } else if (dragState.type === "resize") {
        endMins = Math.max(startMins + SLOT_MINUTES, Math.min(snapToSlot(dragState.originalEndMins + delta), END_HOUR * 60));
      }
    }
    return {
      top: minutesToPx(startMins),
      height: Math.max(((endMins - startMins) / 60) * HOUR_HEIGHT, 24),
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
      onCreateEvent(minutesToTime(mins), minutesToTime(mins + 60));
    }
  };

  const nowTop = isToday ? minutesToPx(nowMinutes) : -1;
  const showNow = isToday && nowMinutes >= START_HOUR * 60 && nowMinutes <= END_HOUR * 60;

  return (
    <div className="flex flex-col h-full bg-[var(--bg-primary)]">

      {/* ── Header ── */}
      <div className="px-5 pt-4 pb-3 shrink-0 border-b border-[var(--border-light)]">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-display font-bold text-[var(--text-primary)] tracking-tight">
              {dateLabel}
            </h2>
            <p className="text-[10px] text-[var(--text-muted)] mt-0.5 uppercase tracking-widest">
              {isToday && <span className="text-[#ef4444] font-bold mr-1">● Today  ·  </span>}
              {events.length} event{events.length !== 1 ? "s" : ""}
            </p>
          </div>
          <button
            onClick={() => onCreateEvent("09:00", "10:00")}
            className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white rounded-lg transition-all duration-150 shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Block
          </button>
        </div>
      </div>

      {/* ── Timeline ── */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto relative select-none"
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onMouseMove={handleGridMouseMove}
        onMouseLeave={() => setHoverSlot(null)}
        style={{ cursor: dragState ? "grabbing" : undefined }}
      >
        <div
          className="relative"
          style={{ height: TOTAL_HOURS * HOUR_HEIGHT + 32 }}
          onClick={handleGridClick}
        >
          {/* ── Hour rows ── */}
          {Array.from({ length: TOTAL_HOURS + 1 }, (_, i) => {
            const hour = START_HOUR + i;
            const top = i * HOUR_HEIGHT + 16;
            return (
              <React.Fragment key={hour}>
                <div className="absolute left-0 right-0 flex items-center" style={{ top }}>
                  <span className="w-14 text-right pr-3 text-[10px] text-[var(--text-muted)] font-medium shrink-0 select-none">
                    {formatHourLabel(hour)}
                  </span>
                  <div className="flex-1 h-px bg-[var(--border-light)]" />
                </div>
                {/* Half-hour line */}
                {i < TOTAL_HOURS && (
                  <div className="absolute left-0 right-0 flex items-center" style={{ top: top + HOUR_HEIGHT / 2 }}>
                    <span className="w-14 shrink-0" />
                    <div className="flex-1 h-px opacity-30" style={{ borderTop: "1px dashed var(--border-light)" }} />
                  </div>
                )}
              </React.Fragment>
            );
          })}

          {/* ── Hover slot ghost ── */}
          {hoverSlot !== null && !dragState && (
            <div
              className="absolute left-14 right-3 z-5 pointer-events-none"
              style={{ top: minutesToPx(hoverSlot) + 16, height: HOUR_HEIGHT }}
            >
              <div className="h-full rounded-lg border-2 border-dashed border-[var(--accent)]/30 bg-[var(--accent)]/5 flex items-center justify-center">
                <span className="text-[10px] text-[var(--accent)]/60 font-semibold">
                  {formatTimeDisplay(minutesToTime(hoverSlot))}
                </span>
              </div>
            </div>
          )}

          {/* ── Now indicator (red line) ── */}
          {showNow && (
            <div
              className="absolute left-14 right-0 z-20 pointer-events-none"
              style={{ top: nowTop + 16 }}
            >
              <div className="relative flex items-center">
                <div className="absolute -left-1.5 w-3 h-3 rounded-full bg-[#ef4444] shadow-sm animate-today-pulse" />
                <div className="ml-1 flex-1 h-[2px] bg-[#ef4444]" />
              </div>
            </div>
          )}

          {/* ── Event blocks ── */}
          {events.map((event) => {
            const { top, height } = getEventStyle(event);
            const isDragging = dragState?.eventId === event.id;
            const subName = getSubjectName(event.subjectId);
            const rgb = hexToRgb(event.color);
            const isShort = height <= 32;

            return (
              <div
                key={event.id}
                className={`absolute left-14 right-3 rounded-lg group cursor-pointer overflow-hidden ${
                  isDragging ? "z-30 shadow-2xl opacity-90" : "z-10 shadow-sm hover:shadow-md"
                }`}
                style={{
                  top: top + 16,
                  height: Math.max(height, 28),
                  backgroundColor: `rgba(${rgb.r},${rgb.g},${rgb.b},0.15)`,
                  borderLeft: `3px solid ${event.color}`,
                  transform: isDragging ? "scale(1.02) translateZ(0)" : "translateZ(0)",
                  transition: isDragging ? "none" : "box-shadow 0.15s, transform 0.15s",
                  willChange: isDragging ? "transform" : undefined,
                }}
                onClick={(e) => { e.stopPropagation(); onEditEvent(event); }}
              >
                {/* Drag handle */}
                <div
                  className="absolute top-1 left-1 w-4 bottom-1 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing opacity-0 group-hover:opacity-100 transition-opacity z-10"
                  onPointerDown={(e) => handlePointerDown(e, "move", event)}
                  onClick={(e) => e.stopPropagation()}
                >
                  <GripVertical className="w-3 h-3 text-[var(--text-muted)]" />
                </div>

                {/* Content */}
                <div className={`pl-4 pr-6 flex ${isShort ? "flex-row items-center gap-2 h-full py-0" : "flex-col justify-center h-full py-1.5"}`}>
                  <span
                    className="text-xs font-semibold truncate leading-tight"
                    style={{ color: event.color }}
                  >
                    {event.title}
                  </span>
                  {!isShort && height > 40 && (
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      <span className="text-[10px] text-[var(--text-muted)]">
                        {formatTimeDisplay(event.startTime)} – {formatTimeDisplay(event.endTime)}
                      </span>
                      {subName && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: event.color }} />
                          {subName}
                        </span>
                      )}
                    </div>
                  )}
                  {isShort && (
                    <span className="text-[10px] text-[var(--text-muted)] truncate min-w-0">
                      {formatTimeDisplay(event.startTime)}
                      {subName && ` · ${subName}`}
                    </span>
                  )}
                </div>

                {/* Delete */}
                <button
                  onClick={(e) => { e.stopPropagation(); onEventDelete(event.id); }}
                  className="absolute top-1 right-1 p-1 opacity-0 group-hover:opacity-100 rounded-md transition-all hover:bg-[var(--text-primary)]/10"
                >
                  <Trash2 className="w-3 h-3 text-[var(--text-muted)]" />
                </button>

                {/* Resize handle */}
                <div
                  className="absolute bottom-0 left-0 right-0 h-2 cursor-ns-resize flex items-end justify-center pb-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                  onPointerDown={(e) => handlePointerDown(e, "resize", event)}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="w-8 h-1 rounded-full bg-[var(--text-muted)] opacity-50" />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Unscheduled Tasks Tray ── */}
      {unscheduledTasks.length > 0 && (
        <div className="border-t border-[var(--border-light)] px-4 py-3 shrink-0 max-h-36 overflow-y-auto bg-[var(--bg-sidebar)]">
          <div className="flex items-center gap-1.5 mb-2">
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
              Inbox — drag to schedule
            </h3>
          </div>
          <div className="flex flex-col gap-1">
            {unscheduledTasks.slice(0, 6).map((task) => {
              const sub = subjects.find((s) => s.id === task.subjectId);
              const pCfg = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG.medium;
              return (
                <div
                  key={task.id}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-lg border cursor-grab active:cursor-grabbing hover:shadow-sm transition-all duration-150 touch-none"
                  style={{
                    backgroundColor: pCfg.bg,
                    borderColor: pCfg.color + "30",
                  }}
                  onPointerDown={(e) => handleTaskPointerDown(e, task)}
                >
                  <GripVertical className="w-3.5 h-3.5 shrink-0" style={{ color: pCfg.color }} />
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: pCfg.color }}
                  />
                  <span className="text-xs text-[var(--text-primary)] truncate flex-1 font-medium">
                    {task.title}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {sub && (
                      <span
                        className="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                        style={{
                          backgroundColor: sub.color + "20",
                          color: sub.color,
                        }}
                      >
                        {sub.name}
                      </span>
                    )}
                    <span
                      className="text-[9px] font-bold px-1.5 py-0.5 rounded-full capitalize"
                      style={{ backgroundColor: pCfg.bg, color: pCfg.color }}
                    >
                      {pCfg.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Mini Month Navigator ── */}
      <div className="border-t border-[var(--border-light)] bg-[var(--bg-sidebar)] shrink-0">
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
