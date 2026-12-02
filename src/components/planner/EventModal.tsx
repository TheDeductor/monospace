"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { X, Trash2, Clock, Calendar, BookOpen, FileText, Check } from "lucide-react";
import type { Subject } from "@/context/DatabaseContext";

interface EventModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: {
    title: string;
    description?: string;
    date: string;
    startTime: string;
    endTime: string;
    subjectId: string | null;
    color: string;
  }) => void;
  onDelete?: () => void;
  /** True when editing an existing event (an untitled event is still an edit). */
  isEditing?: boolean;
  subjects: Subject[];
  initialData?: {
    title: string;
    description?: string;
    date: string;
    startTime: string;
    endTime: string;
    subjectId: string | null;
    color?: string;
  };
}

const HOURS: string[] = [];
for (let h = 0; h < 24; h++) {
  for (let m = 0; m < 60; m += 15) {
    HOURS.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
  }
}

const formatTimeLabel = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
};

/**
 * EventModal Component (Redesigned for Monospace Minimalist Theme)
 *
 * Full modal for editing/creating calendar planner events with:
 * - Clean monochrome styling matching Monospace aesthetic
 * - Full notes/description support (readable and editable)
 * - Esc key to dismiss immediately
 * - Date, time, and subject tagging
 */
export const EventModal: React.FC<EventModalProps> = ({
  isOpen,
  onClose,
  onSave,
  onDelete,
  isEditing = false,
  subjects,
  initialData,
}) => {
  const [prevOpen, setPrevOpen] = useState(isOpen);
  const [prevInitialData, setPrevInitialData] = useState(initialData);

  const [title, setTitle] = useState(initialData?.title || "");
  const [description, setDescription] = useState(initialData?.description || "");
  const [date, setDate] = useState(initialData?.date || "");
  const [startTime, setStartTime] = useState(initialData?.startTime || "09:00");
  const [endTime, setEndTime] = useState(initialData?.endTime || "10:00");
  const [subjectId, setSubjectId] = useState<string | null>(initialData?.subjectId || null);
  const [closing, setClosing] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  // Sync state when modal is opened or initialData changes
  if (isOpen && (!prevOpen || initialData !== prevInitialData)) {
    setPrevOpen(true);
    setPrevInitialData(initialData);
    setTitle(initialData?.title || "");
    setDescription(initialData?.description || "");
    setDate(initialData?.date || "");
    setStartTime(initialData?.startTime || "09:00");
    setEndTime(initialData?.endTime || "10:00");
    setSubjectId(initialData?.subjectId || null);
    setClosing(false);
  } else if (!isOpen && prevOpen) {
    setPrevOpen(false);
  }

  // Auto-focus title on modal open
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => titleRef.current?.focus(), 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const handleClose = useCallback(() => {
    setClosing(true);
    setTimeout(() => onClose(), 120);
  }, [onClose]);

  // Esc key listener
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleClose]);

  if (!isOpen) return null;

  const selectedSubject = subjects.find((s) => s.id === subjectId);
  // Keep the event's own colour unless the subject selection overrides it.
  const color = selectedSubject?.color || initialData?.color || "#00c9c8";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date) return;
    onSave({
      title: title.trim(),
      description: description.trim(),
      date,
      startTime,
      endTime,
      subjectId,
      color,
    });
    setClosing(true);
    setTimeout(() => onClose(), 120);
  };

  const handleDelete = () => {
    if (onDelete) {
      onDelete();
      setClosing(true);
      setTimeout(() => onClose(), 120);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs ${
        closing ? "animate-popover-out" : "animate-fade-in"
      }`}
      onClick={handleClose}
    >
      <div
        className={`w-full max-w-md ${closing ? "animate-popover-out" : "animate-popover-in"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-xl shadow-premium overflow-hidden text-[var(--text-primary)]">
          
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-light)] bg-[var(--bg-sidebar)]/50">
            <div className="flex items-center space-x-2.5">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: color }}
              />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {isEditing ? "Edit Planner Event" : "Create Study Block"}
              </h3>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="w-7 h-7 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] transition-colors"
              title="Close (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            {/* Title */}
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)] mb-1.5 font-semibold">
                Event Title
              </label>
              <input
                ref={titleRef}
                type="text"
                required
                placeholder="Study session, Lecture, Review..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[var(--bg-primary)] border border-[var(--border-medium)] rounded-lg text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] transition-colors"
              />
            </div>

            {/* Date */}
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)] mb-1.5 font-semibold flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                <span>Date</span>
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-[var(--bg-primary)] border border-[var(--border-medium)] rounded-lg text-[var(--text-primary)] focus:outline-none focus:border-[var(--text-primary)] transition-colors font-mono"
              />
            </div>

            {/* Start & End Times */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)] mb-1.5 font-semibold flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  <span>Start</span>
                </label>
                <select
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[var(--bg-primary)] border border-[var(--border-medium)] rounded-lg text-[var(--text-primary)] font-mono outline-none focus:border-[var(--text-primary)] transition-colors"
                >
                  {HOURS.map((h) => (
                    <option key={`start-${h}`} value={h}>
                      {formatTimeLabel(h)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)] mb-1.5 font-semibold">
                  End
                </label>
                <select
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[var(--bg-primary)] border border-[var(--border-medium)] rounded-lg text-[var(--text-primary)] font-mono outline-none focus:border-[var(--text-primary)] transition-colors"
                >
                  {HOURS.map((h) => (
                    <option key={`end-${h}`} value={h}>
                      {formatTimeLabel(h)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Subject Selector */}
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)] mb-1.5 font-semibold flex items-center gap-1">
                <BookOpen className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                <span>Subject / Course</span>
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                <button
                  type="button"
                  onClick={() => setSubjectId(null)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-all ${
                    subjectId === null
                      ? "bg-[var(--text-primary)] text-[var(--bg-primary)] border-[var(--text-primary)]"
                      : "bg-[var(--bg-primary)] border-[var(--border-light)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  None
                </button>
                {subjects.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSubjectId(sub.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-all ${
                      subjectId === sub.id
                        ? "bg-[var(--bg-active)] border-[var(--border-medium)] text-[var(--text-primary)] shadow-xs"
                        : "bg-[var(--bg-primary)] border-[var(--border-light)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: sub.color }} />
                    <span className="truncate max-w-[120px]">{sub.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Notes / Description (Accessible and fully editable) */}
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)] mb-1.5 font-semibold flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                <span>Notes &amp; Details</span>
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add lecture topics, zoom links, or study notes..."
                rows={3}
                className="w-full px-3.5 py-2.5 text-xs bg-[var(--bg-primary)] border border-[var(--border-medium)] rounded-lg text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] transition-colors resize-none leading-relaxed"
              />
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between pt-2 border-t border-[var(--border-light)]">
              {onDelete ? (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs text-rose-500 hover:text-rose-600 font-semibold rounded-md hover:bg-rose-500/10 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Event</span>
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-3.5 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium rounded-md hover:bg-[var(--bg-active)] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold bg-[var(--text-primary)] text-[var(--bg-primary)] hover:opacity-90 active:scale-[0.98] transition-all rounded-md shadow-xs flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isEditing ? "Save Changes" : "Create Event"}</span>
                </button>
              </div>
            </div>
          </form>

        </div>
      </div>
    </div>
  );
};
