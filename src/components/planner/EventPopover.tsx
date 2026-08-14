"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { ChevronDown, Clock, FileText, X } from "lucide-react";
import type { Subject } from "@/context/DatabaseContext";

interface EventPopoverProps {
  isOpen: boolean;
  anchorRect: DOMRect | null;
  date: Date;
  onClose: () => void;
  onSave: (data: {
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    subjectId: string | null;
    color: string;
  }) => void;
  subjects: Subject[];
  containerRef?: React.RefObject<HTMLElement | null>;
}

const MONTH_NAMES_SHORT = [
  "Jan","Feb","Mar","Apr","May","Jun",
  "Jul","Aug","Sep","Oct","Nov","Dec",
];

const formatDateKey = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const formatTimeLabel = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
};

const HOURS: string[] = [];
for (let h = 0; h < 24; h++) {
  for (let m = 0; m < 60; m += 15) {
    HOURS.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
  }
}

export const EventPopover: React.FC<EventPopoverProps> = ({
  isOpen,
  anchorRect,
  date,
  onClose,
  onSave,
  subjects,
  containerRef,
}) => {
  const [title, setTitle] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [showNotes, setShowNotes] = useState(false);
  const [showTimeEdit, setShowTimeEdit] = useState(false);
  const [closing, setClosing] = useState(false);

  const popoverRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  // Reset state when opening
  useEffect(() => {
    if (isOpen) {
      setTitle("");
      setStartTime("09:00");
      setEndTime("10:00");
      setSubjectId(null);
      setNotes("");
      setShowNotes(false);
      setShowTimeEdit(false);
      setClosing(false);
      setTimeout(() => titleRef.current?.focus(), 100);
    }
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleClose();
      } else if (e.key === "Enter" && !e.shiftKey) {
        handleSave();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, title, startTime, endTime, subjectId]);

  // Close on click outside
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
    // Delay to avoid the double-click that opened us from immediately closing
    const timer = setTimeout(() => {
      window.addEventListener("mousedown", handleClickOutside);
    }, 200);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, title, startTime, endTime, subjectId]);

  const handleClose = useCallback(() => {
    setClosing(true);
    setTimeout(() => onClose(), 130);
  }, [onClose]);

  const handleSave = useCallback(() => {
    if (!title.trim()) return;
    const selectedSubject = subjects.find((s) => s.id === subjectId);
    const color = selectedSubject?.color || "#00c9c8";
    onSave({
      title: title.trim(),
      date: formatDateKey(date),
      startTime,
      endTime,
      subjectId,
      color,
    });
    setClosing(true);
    setTimeout(() => onClose(), 130);
  }, [title, date, startTime, endTime, subjectId, subjects, onSave, onClose]);

  if (!isOpen || !anchorRect) return null;

  // Position the popover relative to the anchor cell
  const viewportH = typeof window !== "undefined" ? window.innerHeight : 800;
  const viewportW = typeof window !== "undefined" ? window.innerWidth : 1200;
  const popoverWidth = 320;
  const popoverHeight = 340;

  // Determine if popover goes above or below
  const spaceBelow = viewportH - anchorRect.bottom;
  const showBelow = spaceBelow > popoverHeight + 20;

  // Calculate top/left
  let top: number;
  let arrowPosition: "top" | "bottom";

  if (showBelow) {
    top = anchorRect.bottom + 8;
    arrowPosition = "top";
  } else {
    top = anchorRect.top - popoverHeight - 8;
    arrowPosition = "bottom";
  }

  let left = anchorRect.left + anchorRect.width / 2 - popoverWidth / 2;
  // Clamp to viewport
  left = Math.max(8, Math.min(left, viewportW - popoverWidth - 8));

  const arrowLeft = anchorRect.left + anchorRect.width / 2 - left - 6;

  const dateStr = `${date.getDate()} ${MONTH_NAMES_SHORT[date.getMonth()]} ${date.getFullYear()}`;

  return (
    <div className="fixed inset-0 z-[200]" style={{ pointerEvents: "none" }}>
      <div
        ref={popoverRef}
        className={`absolute ${closing ? "animate-popover-out" : "animate-popover-in"}`}
        style={{
          top,
          left,
          width: popoverWidth,
          pointerEvents: "auto",
        }}
      >
        {/* Arrow */}
        <div
          className={`popover-arrow ${arrowPosition}`}
          style={{ left: Math.max(12, Math.min(arrowLeft, popoverWidth - 24)) }}
        />

        {/* Popover body */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-xl shadow-[var(--shadow-premium)] overflow-hidden">
          {/* Title input */}
          <div className="p-4 pb-2">
            <div className="flex items-start justify-between gap-2">
              <input
                ref={titleRef}
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="New Event"
                className="flex-1 text-lg font-semibold bg-transparent outline-none text-[var(--text-primary)] placeholder-[var(--text-muted)]"
              />
              {/* Subject color dot selector */}
              <div className="flex items-center gap-1 mt-1">
                {subjects.slice(0, 5).map((sub) => (
                  <button
                    key={sub.id}
                    onClick={() => setSubjectId(subjectId === sub.id ? null : sub.id)}
                    className={`w-4 h-4 rounded-sm transition-all duration-100 ${
                      subjectId === sub.id
                        ? "ring-2 ring-offset-1 ring-offset-[var(--bg-surface)] scale-110"
                        : "opacity-60 hover:opacity-100"
                    }`}
                    style={{
                      backgroundColor: sub.color,
                      ringColor: sub.color,
                    }}
                    title={sub.name}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Subject name display */}
          {subjectId && (
            <div className="px-4 pb-2">
              <span
                className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: subjects.find(s => s.id === subjectId)?.color + "20",
                  color: subjects.find(s => s.id === subjectId)?.color,
                }}
              >
                {subjects.find(s => s.id === subjectId)?.name}
              </span>
            </div>
          )}

          {/* Divider */}
          <div className="h-px bg-[var(--border-light)] mx-4" />

          {/* Date & Time */}
          <button
            className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-[var(--bg-active)] transition-colors duration-100"
            onClick={() => setShowTimeEdit(!showTimeEdit)}
          >
            <Clock className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
            <span className="text-[13px] text-[var(--text-primary)]">
              {dateStr}, {formatTimeLabel(startTime)} to {formatTimeLabel(endTime)}
            </span>
          </button>

          {/* Time editor (expandable) */}
          {showTimeEdit && (
            <div className="px-4 pb-3 flex items-center gap-2">
              <select
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="flex-1 px-2 py-1.5 text-xs bg-[var(--bg-sidebar)] border border-[var(--border-light)] rounded-lg outline-none text-[var(--text-primary)]"
              >
                {HOURS.map((t) => (
                  <option key={t} value={t}>{formatTimeLabel(t)}</option>
                ))}
              </select>
              <span className="text-[var(--text-muted)] text-xs">→</span>
              <select
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="flex-1 px-2 py-1.5 text-xs bg-[var(--bg-sidebar)] border border-[var(--border-light)] rounded-lg outline-none text-[var(--text-primary)]"
              >
                {HOURS.map((t) => (
                  <option key={t} value={t}>{formatTimeLabel(t)}</option>
                ))}
              </select>
            </div>
          )}

          {/* Add Notes */}
          <button
            className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-[var(--bg-active)] transition-colors duration-100"
            onClick={() => setShowNotes(!showNotes)}
          >
            <FileText className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
            <span className="text-[13px] text-[var(--text-muted)]">
              Add Notes
            </span>
          </button>

          {showNotes && (
            <div className="px-4 pb-3">
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Type notes here..."
                className="w-full px-3 py-2 text-xs bg-[var(--bg-sidebar)] border border-[var(--border-light)] rounded-lg outline-none text-[var(--text-primary)] placeholder-[var(--text-muted)] resize-none h-16"
              />
            </div>
          )}

          {/* Action bar */}
          <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[var(--border-light)] bg-[var(--bg-sidebar)]">
            <button
              onClick={handleClose}
              className="px-3 py-1.5 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={!title.trim()}
              className="px-4 py-1.5 text-[11px] font-bold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white rounded-md transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
            >
              Create Event
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
