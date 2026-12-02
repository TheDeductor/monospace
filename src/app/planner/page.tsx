"use client";

import React, { useState, useMemo, useCallback, useEffect } from "react";
import { useDatabase } from "@/context/DatabaseContext";
import { AppLayout } from "@/components/AppLayout";
import { CalendarGrid } from "@/components/planner/CalendarGrid";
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

/**
 * macOS-Grade Study Planner & Calendar
 *
 * Deeply connects:
 * 1. Calendar Month Grid & Daily Time-Blocking Planner
 * 2. Smart anchored Event Popover / Inspector with notes
 * 3. Synchronization between date selection, mini-calendar, and timeline
 * 4. Esc key dismissal across all dialogs
 * 5. Minimalist monochrome product design
 */
export default function PlannerPage() {
  const user = useDatabase((s) => s.user);
  const tasks = useDatabase((s) => s.tasks);
  const subjects = useDatabase((s) => s.subjects);
  const plannerEvents = useDatabase((s) => s.plannerEvents);
  const addPlannerEvent = useDatabase((s) => s.addPlannerEvent);
  const updatePlannerEvent = useDatabase((s) => s.updatePlannerEvent);
  const deletePlannerEvent = useDatabase((s) => s.deletePlannerEvent);

  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [currentMonth, setCurrentMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  );

  // Popover state (for anchored quick creation & inspection)
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [popoverAnchor, setPopoverAnchor] = useState<DOMRect | null>(null);
  const [popoverDate, setPopoverDate] = useState(() => new Date());
  const [popoverEventToEdit, setPopoverEventToEdit] = useState<PlannerEvent | null>(null);

  // Full Modal state (fallback dialog)
  const [modalOpen, setModalOpen] = useState(false);
  const [modalEditingEvent, setModalEditingEvent] = useState<PlannerEvent | null>(null);
  const [defaultStartTime, setDefaultStartTime] = useState("09:00");
  const [defaultEndTime, setDefaultEndTime] = useState("10:00");

  const selectedDateKey = formatDateKey(selectedDate);

  // Synchronized day events for active date
  const dayEvents = useMemo(
    () =>
      plannerEvents
        .filter((e) => e.date === selectedDateKey)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [plannerEvents, selectedDateKey]
  );

  // Unscheduled tasks for inbox
  const scheduledTaskIds = useMemo(
    () => new Set(plannerEvents.filter((e) => e.taskId).map((e) => e.taskId)),
    [plannerEvents]
  );

  const unscheduledTasks = useMemo(
    () =>
      tasks
        .filter((t) => {
          if (t.status === "completed") return false;
          if (scheduledTaskIds.has(t.id)) return false;
          if (!t.dueDate) return true;
          return t.dueDate === selectedDateKey;
        })
        .slice(0, 10),
    [tasks, selectedDateKey, scheduledTaskIds]
  );

  // ── Global Keyboard Shortcuts ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPopoverOpen(false);
        setModalOpen(false);
        setPopoverEventToEdit(null);
        setModalEditingEvent(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // ── Handlers ──

  // Select date handler (syncs month if navigated to out-of-month date)
  const handleSelectDate = useCallback(
    (date: Date) => {
      setSelectedDate(date);
      const dateMonth = new Date(date.getFullYear(), date.getMonth(), 1);
      if (dateMonth.getTime() !== currentMonth.getTime()) {
        setCurrentMonth(dateMonth);
      }
    },
    [currentMonth]
  );

  // Double-click on calendar cell → open anchored creation popover
  const handleDoubleClickDate = useCallback((date: Date, anchorRect: DOMRect) => {
    setPopoverDate(date);
    setPopoverAnchor(anchorRect);
    setPopoverEventToEdit(null);
    setPopoverOpen(true);
  }, []);

  // Click on event pill in calendar → open inspector popover
  const handleEventClick = useCallback((event: PlannerEvent, anchorRect: DOMRect) => {
    setPopoverDate(new Date(event.date + "T00:00:00"));
    setPopoverAnchor(anchorRect);
    setPopoverEventToEdit(event);
    setPopoverOpen(true);
  }, []);

  // Top bar add button → open popover anchored to active selection or centered
  const handleAddEvent = useCallback(() => {
    setModalEditingEvent(null);
    setDefaultStartTime("09:00");
    setDefaultEndTime("10:00");
    setModalOpen(true);
  }, []);

  // Timeline click / Add block
  const handleCreateTimelineEvent = useCallback(
    (startTime: string, endTime: string, anchorRect?: DOMRect) => {
      if (anchorRect) {
        setPopoverDate(selectedDate);
        setPopoverAnchor(anchorRect);
        setPopoverEventToEdit(null);
        setPopoverOpen(true);
      } else {
        setModalEditingEvent(null);
        setDefaultStartTime(startTime);
        setDefaultEndTime(endTime);
        setModalOpen(true);
      }
    },
    [selectedDate]
  );

  // Timeline event click → open inspector
  const handleEditTimelineEvent = useCallback((event: PlannerEvent, anchorRect?: DOMRect) => {
    if (anchorRect) {
      setPopoverDate(new Date(event.date + "T00:00:00"));
      setPopoverAnchor(anchorRect);
      setPopoverEventToEdit(event);
      setPopoverOpen(true);
    } else {
      setModalEditingEvent(event);
      setModalOpen(true);
    }
  }, []);

  // Popover save (handles both creation & update with notes)
  const handlePopoverSave = useCallback(
    (data: {
      id?: string;
      title: string;
      description?: string;
      date: string;
      startTime: string;
      endTime: string;
      subjectId: string | null;
      color: string;
    }) => {
      if (data.id) {
        updatePlannerEvent(data.id, {
          title: data.title,
          description: data.description,
          date: data.date,
          startTime: data.startTime,
          endTime: data.endTime,
          subjectId: data.subjectId,
          color: data.color,
        });
      } else {
        addPlannerEvent(
          data.title,
          data.date,
          data.startTime,
          data.endTime,
          data.color,
          data.subjectId,
          null,
          data.description
        );
      }
      setPopoverOpen(false);
      setPopoverEventToEdit(null);
    },
    [addPlannerEvent, updatePlannerEvent]
  );

  const handlePopoverDelete = useCallback(
    (id: string) => {
      deletePlannerEvent(id);
      setPopoverOpen(false);
      setPopoverEventToEdit(null);
    },
    [deletePlannerEvent]
  );

  // Modal save (handles creation & update with notes)
  const handleModalSave = useCallback(
    (data: {
      title: string;
      description?: string;
      date: string;
      startTime: string;
      endTime: string;
      subjectId: string | null;
      color: string;
    }) => {
      if (modalEditingEvent) {
        updatePlannerEvent(modalEditingEvent.id, data);
      } else {
        addPlannerEvent(
          data.title,
          data.date,
          data.startTime,
          data.endTime,
          data.color,
          data.subjectId,
          null,
          data.description
        );
      }
      setModalOpen(false);
      setModalEditingEvent(null);
    },
    [modalEditingEvent, updatePlannerEvent, addPlannerEvent]
  );

  const handleModalDelete = useCallback(() => {
    if (modalEditingEvent) {
      deletePlannerEvent(modalEditingEvent.id);
      setModalOpen(false);
      setModalEditingEvent(null);
    }
  }, [modalEditingEvent, deletePlannerEvent]);

  // Schedule task from inbox
  const handleScheduleTask = useCallback(
    (task: Task, startTime: string) => {
      const sub = subjects.find((s) => s.id === task.subjectId);
      const [h, m] = startTime.split(":").map(Number);
      const endMins = h * 60 + m + 60;
      const endTime = `${String(Math.floor(endMins / 60)).padStart(2, "0")}:${String(
        endMins % 60
      ).padStart(2, "0")}`;

      addPlannerEvent(
        task.title,
        selectedDateKey,
        startTime,
        endTime,
        sub?.color || "#00c9c8",
        task.subjectId,
        task.id,
        task.description || ""
      );
    },
    [subjects, selectedDateKey, addPlannerEvent]
  );

  if (!user) return null;

  return (
    <AppLayout noPadding>
      <div className="flex h-full animate-fade-in overflow-hidden">
        {/* Left: macOS Calendar Grid (~62%) */}
        <div className="flex-[1.6] border-r border-[var(--border-light)] flex flex-col overflow-hidden min-w-0">
          <CalendarGrid
            selectedDate={selectedDate}
            onSelectDate={handleSelectDate}
            currentMonth={currentMonth}
            onMonthChange={setCurrentMonth}
            events={plannerEvents}
            onEventClick={handleEventClick}
            onDoubleClickDate={handleDoubleClickDate}
            onAddEvent={handleAddEvent}
            subjects={subjects}
          />
        </div>

        {/* Right: Connected Daily Planner Timeline (~38%) */}
        <div className="flex-1 flex flex-col bg-[var(--bg-sidebar)] min-w-0">
          <DayTimeline
            date={selectedDate}
            events={dayEvents}
            unscheduledTasks={unscheduledTasks}
            subjects={subjects}
            onEventUpdate={updatePlannerEvent}
            onEventDelete={deletePlannerEvent}
            onCreateEvent={handleCreateTimelineEvent}
            onScheduleTask={handleScheduleTask}
            onEditEvent={handleEditTimelineEvent}
            onSelectDate={handleSelectDate}
            currentMonth={currentMonth}
            onMonthChange={setCurrentMonth}
            selectedDate={selectedDate}
          />
        </div>
      </div>

      {/* macOS Calendar-Style Anchored Event Popover */}
      <EventPopover
        isOpen={popoverOpen}
        anchorRect={popoverAnchor}
        date={popoverDate}
        onClose={() => {
          setPopoverOpen(false);
          setPopoverEventToEdit(null);
        }}
        onSave={handlePopoverSave}
        onDelete={handlePopoverDelete}
        subjects={subjects}
        eventToEdit={popoverEventToEdit}
      />

      {/* Minimalist Full Modal Dialog */}
      <EventModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setModalEditingEvent(null);
        }}
        onSave={handleModalSave}
        onDelete={modalEditingEvent ? handleModalDelete : undefined}
        isEditing={!!modalEditingEvent}
        subjects={subjects}
        initialData={
          modalEditingEvent
            ? {
                title: modalEditingEvent.title,
                description: modalEditingEvent.description,
                date: modalEditingEvent.date,
                startTime: modalEditingEvent.startTime,
                endTime: modalEditingEvent.endTime,
                subjectId: modalEditingEvent.subjectId,
                color: modalEditingEvent.color,
              }
            : {
                title: "",
                description: "",
                date: selectedDateKey,
                startTime: defaultStartTime,
                endTime: defaultEndTime,
                subjectId: null,
              }
        }
      />
    </AppLayout>
  );
}
