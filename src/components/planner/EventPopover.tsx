"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Clock, FileText, Trash2, Calendar, Check, X } from "lucide-react";
import type { Subject, PlannerEvent } from "@/context/DatabaseContext";

interface EventPopoverProps {
  isOpen: boolean;
  anchorRect: DOMRect | null;
  date: Date;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    title: string;
    description?: string;
    date: string;
    startTime: string;
    endTime: string;
    subjectId: string | null;
    color: string;
  }) => void;
  onDelete?: (id: string) => void;
  subjects: Subject[];
  eventToEdit?: PlannerEvent | null;
}

const MONTH_NAMES_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const formatDateKey = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const formatTimeDisplay = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
};

const formatDuration = (start: string, end: string) => {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  const mins = eh * 60 + em - (sh * 60 + sm);
  if (!Number.isFinite(mins) || mins <= 0) return "";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
};

// 15-minute intervals throughout 24 hours
const TIME_OPTIONS: string[] = [];
for (let h = 0; h < 24; h++) {
  for (let m = 0; m < 60; m += 15) {
    TIME_OPTIONS.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
  }
}

/**
 * macOS Calendar-style Event Popover / Inspector
 *
 * Anchors directly to the clicked calendar cell or event pill with an arrow.
 * Supports:
 * - Event creation & editing
 * - Notes / description (fully readable and editable)
 * - Subject assignment and color preview
 * - Time adjustment (start / end)
 * - Esc key to dismiss immediately
 */
export const EventPopover: React.FC<EventPopoverProps> = ({
  isOpen,
  anchorRect,
  date,
  onClose,
  onSave,
  onDelete,
  subjects,
  eventToEdit,
}) => {
  const [title, setTitle] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [showTimeEdit, setShowTimeEdit] = useState(false);
  const [closing, setClosing] = useState(false);

  const popoverRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  // Sync state whenever opening or switching target event
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const [prevEventId, setPrevEventId] = useState<string | null>(null);

  const currentEventId = eventToEdit?.id || null;

  if (isOpen && (!prevIsOpen || currentEventId !== prevEventId)) {
    setPrevIsOpen(true);
    setPrevEventId(currentEventId);
    if (eventToEdit) {
      setTitle(eventToEdit.title || "");
      setStartTime(eventToEdit.startTime || "09:00");
      setEndTime(eventToEdit.endTime || "10:00");
      setSubjectId(eventToEdit.subjectId || null);
      setNotes(eventToEdit.description || "");
    } else {
      setTitle("");
      setStartTime("09:00");
      setEndTime("10:00");
      setSubjectId(null);
      setNotes("");
    }
    setShowTimeEdit(false);
    setClosing(false);
  } else if (!isOpen && prevIsOpen) {
    setPrevIsOpen(false);
    setPrevEventId(null);
  }

  // Auto-focus title input when popover opens
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => titleRef.current?.focus(), 80);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const handleClose = useCallback(() => {
    setClosing(true);
    setTimeout(() => onClose(), 120);
  }, [onClose]);

  const handleSave = useCallback(() => {
    if (!title.trim()) return;
    const selectedSubject = subjects.find((s) => s.id === subjectId);
    const color = selectedSubject?.color || eventToEdit?.color || "#00c9c8";

    onSave({
      id: eventToEdit?.id,
      title: title.trim(),
      description: notes.trim(),
      date: eventToEdit ? eventToEdit.date : formatDateKey(date),
      startTime,
      endTime,
      subjectId,
      color,
    });
    setClosing(true);
    setTimeout(() => onClose(), 120);
  }, [title, notes, eventToEdit, date, startTime, endTime, subjectId, subjects, onSave, onClose]);

  const handleDelete = useCallback(() => {
    if (eventToEdit && onDelete) {
      onDelete(eventToEdit.id);
      setClosing(true);
      setTimeout(() => onClose(), 120);
    }
  }, [eventToEdit, onDelete, onClose]);

  // Close on Escape or Enter
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleClose();
      } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleClose, handleSave]);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        if (title.trim()) {
          handleSave();
        } else {
          handleClose();
        }
      }
    };
    const timer = setTimeout(() => {
      window.addEventListener("mousedown", handleClickOutside);
    }, 150);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, title, handleClose, handleSave]);

  // Determine active color
  const selectedSubject = subjects.find((s) => s.id === subjectId);
  const activeColor = selectedSubject?.color || eventToEdit?.color || "#00c9c8";

  // Calculate smart anchor coordinates
  const positioning = useMemo(() => {
    if (!anchorRect) return null;

    const viewportW = typeof window !== "undefined" ? window.innerWidth : 1200;
    const viewportH = typeof window !== "undefined" ? window.innerHeight : 800;
    const popoverWidth = 350;
    const popoverHeight = 390;

    const spaceRight = viewportW - anchorRect.right;
    const spaceLeft = anchorRect.left;

    let placement: "right" | "left" | "bottom" | "top";
    let top = 0;
    let left = 0;
    let arrowTop = 0;
    let arrowLeft = 0;

    // Prefer side placement (macOS Calendar style)
    if (spaceRight >= popoverWidth + 16) {
      placement = "right";
      left = anchorRect.right + 10;
      top = anchorRect.top + Math.min(30, anchorRect.height / 2) - 45;
      top = Math.max(16, Math.min(top, viewportH - popoverHeight - 16));
      arrowTop = Math.max(20, Math.min(anchorRect.top + Math.min(24, anchorRect.height / 2) - top, popoverHeight - 30));
    } else if (spaceLeft >= popoverWidth + 16) {
      placement = "left";
      left = anchorRect.left - popoverWidth - 10;
      top = anchorRect.top + Math.min(30, anchorRect.height / 2) - 45;
      top = Math.max(16, Math.min(top, viewportH - popoverHeight - 16));
      arrowTop = Math.max(20, Math.min(anchorRect.top + Math.min(24, anchorRect.height / 2) - top, popoverHeight - 30));
    } else {
      // Narrow viewport fallback (below or above)
      const spaceBelow = viewportH - anchorRect.bottom;
      if (spaceBelow >= popoverHeight + 16) {
        placement = "bottom";
        top = anchorRect.bottom + 8;
        left = Math.max(12, Math.min(anchorRect.left + anchorRect.width / 2 - popoverWidth / 2, viewportW - popoverWidth - 12));
        arrowLeft = Math.max(20, Math.min(anchorRect.left + anchorRect.width / 2 - left - 6, popoverWidth - 28));
      } else {
        placement = "top";
        top = Math.max(12, anchorRect.top - popoverHeight - 8);
        left = Math.max(12, Math.min(anchorRect.left + anchorRect.width / 2 - popoverWidth / 2, viewportW - popoverWidth - 12));
        arrowLeft = Math.max(20, Math.min(anchorRect.left + anchorRect.width / 2 - left - 6, popoverWidth - 28));
      }
    }

    return { placement, top, left, arrowTop, arrowLeft, popoverWidth };
  }, [anchorRect]);

  if (!isOpen || !anchorRect || !positioning) return null;

  const eventDate = eventToEdit ? new Date(eventToEdit.date + "T00:00:00") : date;
  const dateStr = `${eventDate.getDate()} ${MONTH_NAMES_SHORT[eventDate.getMonth()]} ${eventDate.getFullYear()}`;

  return (
    <div className="fixed inset-0 z-[200]" style={{ pointerEvents: "none" }}>
      <div
        ref={popoverRef}
        className={`absolute ${closing ? "animate-popover-out" : "animate-popover-in"}`}
        style={{
          top: positioning.top,
          left: positioning.left,
          width: positioning.popoverWidth,
          pointerEvents: "auto",
        }}
      >
        {/* Pointer Arrow */}
        <div
          className={`popover-arrow ${positioning.placement}`}
          style={
            positioning.placement === "right" || positioning.placement === "left"
              ? { top: positioning.arrowTop }
              : { left: positioning.arrowLeft }
          }
        />

        {/* Popover Card */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-xl shadow-[var(--shadow-premium)] overflow-hidden flex flex-col text-[var(--text-primary)]">
          
          {/* Header with Color Indicator Strip & Title */}
          <div className="p-4 pb-3 border-b border-[var(--border-light)] flex items-start gap-3 bg-[var(--bg-sidebar)]/50">
            {/* Color accent bar */}
            <div
              className="w-1.5 self-stretch rounded-full shrink-0 min-h-[32px] transition-colors"
              style={{ backgroundColor: activeColor }}
            />

            <div className="flex-1 min-w-0">
              <input
                ref={titleRef}
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Event Title..."
                className="w-full text-base font-semibold bg-transparent outline-none text-[var(--text-primary)] placeholder-[var(--text-muted)]"
              />
              <div className="text-[11px] text-[var(--text-muted)] mt-0.5 flex items-center gap-1.5">
                <Calendar className="w-3 h-3" />
                <span>{dateStr}</span>
              </div>
            </div>

            {/* Close button */}
            <button
              type="button"
              onClick={handleClose}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1 rounded hover:bg-[var(--bg-active)] transition-colors"
              title="Close (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body content */}
          <div className="p-4 space-y-3.5 text-xs">
            
            {/* Subject Selector */}
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] font-semibold mb-1">
                Subject / Course
              </label>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setSubjectId(null)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-all ${
                    subjectId === null
                      ? "bg-[var(--text-primary)] text-[var(--bg-primary)] border-[var(--text-primary)]"
                      : "bg-[var(--bg-surface)] border-[var(--border-light)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  General
                </button>
                {subjects.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSubjectId(sub.id)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-all ${
                      subjectId === sub.id
                        ? "bg-[var(--bg-active)] border-[var(--border-medium)] text-[var(--text-primary)] shadow-xs"
                        : "bg-[var(--bg-surface)] border-[var(--border-light)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: sub.color }} />
                    <span className="truncate max-w-[100px]">{sub.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Time Selector */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] font-semibold flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[var(--text-muted)]" />
                  <span>Time</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowTimeEdit(!showTimeEdit)}
                  className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline font-medium"
                >
                  {showTimeEdit ? "Done" : "Change time"}
                </button>
              </div>

              {!showTimeEdit ? (
                <div className="px-3 py-2 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-light)] text-[var(--text-primary)] font-mono text-xs flex items-center justify-between">
                  <span>{formatTimeDisplay(startTime)} – {formatTimeDisplay(endTime)}</span>
                  <span className="text-[10px] text-[var(--text-muted)]">{formatDuration(startTime, endTime)}</span>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-light)]">
                  <div>
                    <span className="text-[10px] text-[var(--text-muted)] font-mono block mb-1">Starts</span>
                    <select
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full text-xs font-mono bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-md px-2 py-1.5 text-[var(--text-primary)] outline-none"
                    >
                      {TIME_OPTIONS.map((t) => (
                        <option key={`start-${t}`} value={t}>{formatTimeDisplay(t)}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <span className="text-[10px] text-[var(--text-muted)] font-mono block mb-1">Ends</span>
                    <select
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full text-xs font-mono bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-md px-2 py-1.5 text-[var(--text-primary)] outline-none"
                    >
                      {TIME_OPTIONS.map((t) => (
                        <option key={`end-${t}`} value={t}>{formatTimeDisplay(t)}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Notes / Description Field (Fully accessible and editable) */}
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] font-semibold mb-1 flex items-center gap-1">
                <FileText className="w-3 h-3 text-[var(--text-muted)]" />
                <span>Notes &amp; Details</span>
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add lecture topics, zoom links, exam chapters, or notes..."
                rows={3}
                className="w-full text-xs bg-[var(--bg-primary)] border border-[var(--border-light)] rounded-lg p-2.5 text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none focus:border-[var(--text-primary)] transition-colors resize-none leading-relaxed"
              />
            </div>

          </div>

          {/* Footer Actions */}
          <div className="p-3 border-t border-[var(--border-light)] bg-[var(--bg-sidebar)]/30 flex items-center justify-between">
            {eventToEdit && onDelete ? (
              <button
                type="button"
                onClick={handleDelete}
                className="flex items-center gap-1 text-[11px] text-rose-500 hover:text-rose-600 font-medium px-2 py-1 rounded hover:bg-rose-500/10 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium rounded-md hover:bg-[var(--bg-active)] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={!title.trim()}
                className="px-4 py-1.5 text-xs font-semibold bg-[var(--text-primary)] text-[var(--bg-primary)] hover:opacity-90 active:scale-[0.98] disabled:opacity-40 transition-all rounded-md shadow-xs flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{eventToEdit ? "Save Changes" : "Create Event"}</span>
              </button>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};
