"use client";

import React, { useMemo, useCallback } from "react";
import { useDatabase } from "@/context/DatabaseContext";
import { AppLayout } from "@/components/AppLayout";
import { FirstRunModal } from "@/components/FirstRunModal";
import { ChevronRight, CalendarDays, Clock } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

/**
 * Main Workspace Dashboard
 * Central command center displaying:
 * - Time-based greeting and active subject spotlight
 * - Quick jump to recent subject workspaces
 * - Cross-subject task queue (due today and incomplete priorities)
 * - Daily calendar agenda schedule
 */
export default function DashboardPage() {
  const user = useDatabase(s => s.user);
  const tasks = useDatabase(s => s.tasks);
  const subjects = useDatabase(s => s.subjects);
  const activeSubjectId = useDatabase(s => s.activeSubjectId);
  const setActiveSubjectId = useDatabase(s => s.setActiveSubjectId);
  const updateTask = useDatabase(s => s.updateTask);
  const plannerEvents = useDatabase(s => s.plannerEvents);

  const router = useRouter();

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
  }, []);

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === activeSubjectId) || subjects[0],
    [subjects, activeSubjectId]
  );

  const recentSubjects = useMemo(() => {
    // For now, just show first 3 subjects. Ideally sorted by last accessed.
    return subjects.filter(s => s.id !== activeSubject?.id).slice(0, 3);
  }, [subjects, activeSubject]);

  // Global To-Do: tasks from all subjects
  const allIncompleteTasks = useMemo(
    () => tasks.filter((t) => t.status !== "completed").slice(0, 8),
    [tasks]
  );

  const handleTaskToggle = (taskId: string, currentStatus: string) => {
    const newStatus = currentStatus === "completed" ? "todo" : "completed";
    updateTask(taskId, { status: newStatus });
  };

  const getSubjectName = useCallback((subId: string) => {
    return subjects.find((s) => s.id === subId)?.name || "Workspace";
  }, [subjects]);

  const getSubjectColor = useCallback((subId: string) => {
    return subjects.find((s) => s.id === subId)?.color || "#9CA3AF";
  }, [subjects]);

  // Today's schedule
  const todayKey = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }, []);

  const todayEvents = useMemo(
    () => plannerEvents
      .filter((e) => e.date === todayKey)
      .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [plannerEvents, todayKey]
  );

  const todayTasks = useMemo(
    () => tasks.filter((t) => t.dueDate === todayKey && t.status !== "completed").slice(0, 5),
    [tasks, todayKey]
  );

  const formatTimeDisplay = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    const ampm = h >= 12 ? "PM" : "AM";
    const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
    return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
  };

  return (
    <>
      <FirstRunModal />
      <AppLayout>
        <div className="max-w-3xl mx-auto py-12 space-y-12 animate-slide-up">
          
          {/* Header Greeting */}
          <div className="text-center space-y-2">
            <h1 className="text-3xl font-display text-[var(--text-primary)] font-[300]">
              {greeting}{user ? `, ${user.name}` : ""}
            </h1>
          </div>

        {/* Continue Studying Card */}
        {activeSubject ? (
          <div className="flex flex-col items-center">
            <button
              onClick={() => {
                setActiveSubjectId(activeSubject.id);
                router.push(`/subject/${activeSubject.id}`);
              }}
              className="group flex items-center justify-between w-full max-w-md p-5 bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-xl hover:border-cyan-500/40 transition-colors"
            >
              <div className="flex flex-col text-left space-y-1">
                <span className="text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Continue studying
                </span>
                <div className="flex items-center space-x-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: activeSubject.color }}
                  />
                  <span className="text-lg font-medium text-[var(--text-primary)]">
                    {activeSubject.name}
                  </span>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[var(--text-muted)] group-hover:text-cyan-500 transition-colors" />
            </button>
          </div>
        ) : (
          <div className="text-center text-sm text-[var(--text-muted)]">
            No subjects yet. Add one in the sidebar.
          </div>
        )}

        {/* Today's Schedule */}
        {(todayEvents.length > 0 || todayTasks.length > 0) && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)] text-center flex items-center space-x-1.5">
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Today&apos;s Schedule</span>
              </h2>
              <Link
                href="/planner"
                className="text-[11px] font-semibold text-cyan-500 hover:text-cyan-400 transition-colors"
              >
                View Planner →
              </Link>
            </div>

            <div className="space-y-2 max-w-md mx-auto">
              {todayEvents.map((evt) => (
                <div
                  key={evt.id}
                  className="flex items-center p-3 bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-lg"
                >
                  <div
                    className="w-1 h-8 rounded-full mr-3 shrink-0"
                    style={{ backgroundColor: evt.color }}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {evt.title}
                    </p>
                    <div className="flex items-center space-x-2 mt-0.5">
                      <Clock className="w-3 h-3 text-[var(--text-muted)]" />
                      <span className="text-[10px] text-[var(--text-muted)]">
                        {formatTimeDisplay(evt.startTime)} – {formatTimeDisplay(evt.endTime)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}

              {todayTasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center p-3 bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-lg"
                >
                  <input
                    type="checkbox"
                    checked={false}
                    onChange={() => handleTaskToggle(task.id, task.status)}
                    className="w-4 h-4 rounded-sm border-[var(--border-light)] text-cyan-500 focus:ring-cyan-500 cursor-pointer flex-shrink-0"
                  />
                  <div className="ml-3 flex-1 min-w-0">
                    <p className="text-sm text-[var(--text-primary)] truncate">
                      {task.title}
                    </p>
                    <div className="flex items-center space-x-2 mt-0.5">
                      <span className={`w-1.5 h-1.5 rounded-full priority-${task.priority}`} />
                      <span className="text-[10px] text-[var(--text-muted)] capitalize">{task.priority}</span>
                      <span className="text-[var(--text-muted)] text-[10px]">·</span>
                      <span className="text-[10px] text-[var(--text-muted)]">
                        {getSubjectName(task.subjectId || "")}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recent Subjects */}
        {recentSubjects.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)] text-center">
              Recent Subjects
            </h2>
            <div className="flex flex-wrap justify-center gap-4">
              {recentSubjects.map((sub) => {
                const subTasks = tasks.filter(t => t.subjectId === sub.id && t.status !== "completed").length;
                return (
                  <button
                    key={sub.id}
                    onClick={() => {
                      setActiveSubjectId(sub.id);
                      router.push(`/subject/${sub.id}`);
                    }}
                    className="flex flex-col items-start w-40 p-4 bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-lg hover:border-cyan-500/40 transition-colors"
                  >
                    <div className="flex items-center space-x-2 mb-2">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: sub.color }}
                      />
                      <span className="text-sm font-medium text-[var(--text-primary)] truncate max-w-full">
                        {sub.name}
                      </span>
                    </div>
                    <span className="text-xs text-[var(--text-muted)]">
                      {subTasks} pending
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Global To-Do Box */}
        <div className="pt-8 max-w-2xl mx-auto">
          <div className="border-t border-[var(--border-light)] mb-4" />
          <h2 className="text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)] mb-4">
            Global Tasks
          </h2>
          
          <div className="space-y-2">
            {allIncompleteTasks.length > 0 ? (
              allIncompleteTasks.map((task) => (
                <div key={task.id} className="flex items-start p-3 bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-lg">
                  <input
                    type="checkbox"
                    checked={task.status === "completed"}
                    onChange={() => handleTaskToggle(task.id, task.status)}
                    className="w-4 h-4 mt-0.5 rounded-sm border-[var(--border-light)] text-cyan-500 focus:ring-cyan-500 cursor-pointer flex-shrink-0"
                  />
                  <div className="ml-3 flex-1">
                    <p className="text-sm text-[var(--text-primary)] leading-tight">
                      {task.title}
                    </p>
                    <div className="flex items-center space-x-2 mt-1">
                      <div className="flex items-center space-x-1">
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: getSubjectColor(task.subjectId || "") }}
                        />
                        <span className="text-[10px] text-[var(--text-muted)]">
                          {getSubjectName(task.subjectId || "")}
                        </span>
                      </div>
                      {task.dueDate && (
                        <>
                          <span className="text-[var(--text-muted)] text-[10px]">&middot;</span>
                          <span className="text-[10px] text-[var(--text-muted)]">
                            {task.dueDate}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-8">
                <p className="text-sm text-[var(--text-muted)]">Nothing due. Enjoy your free time.</p>
              </div>
            )}
          </div>
        </div>

      </div>
      </AppLayout>
    </>
  );
}
