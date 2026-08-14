"use client";

import React, { useState, useMemo, useCallback } from "react";
import { useDatabase } from "@/context/DatabaseContext";
import { AppLayout } from "@/components/AppLayout";
import { CalendarGrid, type CalendarView } from "@/components/planner/CalendarGrid";
import { DayTimeline } from "@/components/planner/DayTimeline";
import { EventModal } from "@/components/planner/EventModal";
import { EventPopover } from "@/components/planner/EventPopover";
import type { PlannerEvent, Task } from "@/context/DatabaseContext";

const formatDateKey = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

export default function PlannerPage() {
  const user = useDatabase((s) => s.user);
  const tasks = useDatabase((s) => s.tasks);
  const subjects = useDatabase((s) => s.subjects);
  const plannerEvents = useDatabase((s) => s.plannerEvents);
  const addPlannerEvent = useDatabase((s) => s.addPlannerEvent);
  const updatePlannerEvent = useDatabase((s) => s.updatePlannerEvent);
  const deletePlannerEvent = useDatabase((s) => s.deletePlannerEvent);

  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [currentMonth, setCurrentMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [activeView, setActiveView] = useState<CalendarView>("Month");

  // Modal state (for editing)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<PlannerEvent | null>(null);
  const [defaultStartTime, setDefaultStartTime] = useState("09:00");
  const [defaultEndTime, setDefaultEndTime] = useState("10:00");

  // Popover state (for creation via double-click)
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [popoverAnchor, setPopoverAnchor] = useState<DOMRect | null>(null);
  const [popoverDate, setPopoverDate] = useState(() => new Date());

  const selectedDateKey = formatDateKey(selectedDate);

  // Events for selected day
  const dayEvents = useMemo(
    () => plannerEvents
      .filter((e) => e.date === selectedDateKey)
      .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [plannerEvents, selectedDateKey]
  );

  // Unscheduled tasks
  const scheduledTaskIds = useMemo(
    () => new Set(plannerEvents.filter((e) => e.taskId).map((e) => e.taskId)),
    [plannerEvents]
  );

  const unscheduledTasks = useMemo(
    () => tasks.filter((t) => {
      if (t.status === "completed") return false;
      if (scheduledTaskIds.has(t.id)) return false;
      if (!t.dueDate) return true;
      return t.dueDate === selectedDateKey;
    }).slice(0, 10),
    [tasks, selectedDateKey, scheduledTaskIds]
  );

  // Event labels for calendar grid
  const eventLabels = useMemo(() => {
    const labels: Record<string, { title: string; color: string }[]> = {};
    for (const evt of plannerEvents) {
      if (!labels[evt.date]) labels[evt.date] = [];
      labels[evt.date].push({ title: evt.title, color: evt.color });
    }
    for (const task of tasks) {
      if (task.dueDate && task.status !== "completed") {
        if (!labels[task.dueDate]) labels[task.dueDate] = [];
        const sub = subjects.find((s) => s.id === task.subjectId);
        labels[task.dueDate].push({
          title: task.title,
          color: sub?.color || "#6b7280",
        });
      }
    }
    return labels;
  }, [plannerEvents, tasks, subjects]);

  // Dots for calendar
  const eventDots = useMemo(() => {
    const dots: Record<string, string[]> = {};
    for (const evt of plannerEvents) {
      if (!dots[evt.date]) dots[evt.date] = [];
      dots[evt.date].push(evt.color);
    }
    for (const task of tasks) {
      if (task.dueDate && task.status !== "completed") {
        if (!dots[task.dueDate]) dots[task.dueDate] = [];
        const sub = subjects.find((s) => s.id === task.subjectId);
        dots[task.dueDate].push(sub?.color || "#6b7280");
      }
    }
    return dots;
  }, [plannerEvents, tasks, subjects]);

  // ── Handlers ──

  // Double-click on calendar cell → open popover
  const handleDoubleClickDate = useCallback((date: Date, anchorRect: DOMRect) => {
    setPopoverDate(date);
    setPopoverAnchor(anchorRect);
    setPopoverOpen(true);
  }, []);

  // Popover save
  const handlePopoverSave = useCallback((data: {
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    subjectId: string | null;
    color: string;
  }) => {
    addPlannerEvent(data.title, data.date, data.startTime, data.endTime, data.color, data.subjectId, null);
  }, [addPlannerEvent]);

  // Add button → open popover centered
  const handleAddEvent = useCallback(() => {
    setEditingEvent(null);
    setDefaultStartTime("09:00");
    setDefaultEndTime("10:00");
    setModalOpen(true);
  }, []);

  // Timeline create (click on empty slot)
  const handleCreateEvent = useCallback((startTime: string, endTime: string) => {
    setEditingEvent(null);
    setDefaultStartTime(startTime);
    setDefaultEndTime(endTime);
    setModalOpen(true);
  }, []);

  const handleEditEvent = useCallback((event: PlannerEvent) => {
    setEditingEvent(event);
    setModalOpen(true);
  }, []);

  const handleSaveEvent = useCallback((data: {
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    subjectId: string | null;
    color: string;
  }) => {
    if (editingEvent) {
      updatePlannerEvent(editingEvent.id, data);
    } else {
      addPlannerEvent(data.title, data.date, data.startTime, data.endTime, data.color, data.subjectId, null);
    }
  }, [editingEvent, updatePlannerEvent, addPlannerEvent]);

  const handleDeleteEvent = useCallback(() => {
    if (editingEvent) {
      deletePlannerEvent(editingEvent.id);
      setEditingEvent(null);
    }
  }, [editingEvent, deletePlannerEvent]);

  const handleScheduleTask = useCallback((task: Task, startTime: string) => {
    const sub = subjects.find((s) => s.id === task.subjectId);
    const [h, m] = startTime.split(":").map(Number);
    const endMins = h * 60 + m + 60;
    const endTime = `${String(Math.floor(endMins / 60)).padStart(2, "0")}:${String(endMins % 60).padStart(2, "0")}`;

    addPlannerEvent(
      task.title,
      selectedDateKey,
      startTime,
      endTime,
      sub?.color || "#00c9c8",
      task.subjectId,
      task.id
    );
  }, [subjects, selectedDateKey, addPlannerEvent]);

  // Select date handler (updates both selected date and month if needed)
  const handleSelectDate = useCallback((date: Date) => {
    setSelectedDate(date);
    // If the selected date is in a different month, update the month
    const dateMonth = new Date(date.getFullYear(), date.getMonth(), 1);
    if (dateMonth.getTime() !== currentMonth.getTime()) {
      setCurrentMonth(dateMonth);
    }
  }, [currentMonth]);

  if (!user) return null;

  return (
    <AppLayout noPadding>
      <div className="flex h-full animate-fade-in">
        {/* Left: Calendar Grid (~60%) */}
        <div className="flex-[1.4] border-r border-[var(--border-light)] flex flex-col overflow-hidden min-w-0">
          <CalendarGrid
            selectedDate={selectedDate}
            onSelectDate={handleSelectDate}
            currentMonth={currentMonth}
            onMonthChange={setCurrentMonth}
            eventDots={eventDots}
            eventLabels={eventLabels}
            onDoubleClickDate={handleDoubleClickDate}
            onAddEvent={handleAddEvent}
            activeView={activeView}
            onViewChange={setActiveView}
          />
        </div>

        {/* Right: Day Timeline (~40%) */}
        <div className="flex-1 flex flex-col bg-[var(--bg-sidebar)] min-w-0">
          <DayTimeline
            date={selectedDate}
            events={dayEvents}
            unscheduledTasks={unscheduledTasks}
            subjects={subjects}
            onEventUpdate={updatePlannerEvent}
            onEventDelete={deletePlannerEvent}
            onCreateEvent={handleCreateEvent}
            onScheduleTask={handleScheduleTask}
            onEditEvent={handleEditEvent}
            onSelectDate={handleSelectDate}
            currentMonth={currentMonth}
            onMonthChange={setCurrentMonth}
            selectedDate={selectedDate}
          />
        </div>
      </div>

      {/* Event Popover (inline creation via double-click) */}
      <EventPopover
        isOpen={popoverOpen}
        anchorRect={popoverAnchor}
        date={popoverDate}
        onClose={() => setPopoverOpen(false)}
        onSave={handlePopoverSave}
        subjects={subjects}
      />

      {/* Event Modal (editing + timeline creation) */}
      <EventModal
        isOpen={modalOpen}
        onClose={() => { setModalOpen(false); setEditingEvent(null); }}
        onSave={handleSaveEvent}
        onDelete={editingEvent ? handleDeleteEvent : undefined}
        subjects={subjects}
        initialData={editingEvent ? {
          title: editingEvent.title,
          date: editingEvent.date,
          startTime: editingEvent.startTime,
          endTime: editingEvent.endTime,
          subjectId: editingEvent.subjectId,
        } : {
          title: "",
          date: selectedDateKey,
          startTime: defaultStartTime,
          endTime: defaultEndTime,
          subjectId: null,
        }}
      />
    </AppLayout>
  );
}
