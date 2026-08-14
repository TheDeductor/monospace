"use client";

import React, { useState, useEffect, useRef } from "react";
import { X, Trash2, Clock, BookOpen } from "lucide-react";
import type { Subject } from "@/context/DatabaseContext";

interface EventModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: {
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    subjectId: string | null;
    color: string;
  }) => void;
  onDelete?: () => void;
  subjects: Subject[];
  initialData?: {
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    subjectId: string | null;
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

export const EventModal: React.FC<EventModalProps> = ({
  isOpen,
  onClose,
  onSave,
  onDelete,
  subjects,
  initialData,
}) => {
  const [title, setTitle] = useState(initialData?.title || "");
  const [date, setDate] = useState(initialData?.date || "");
  const [startTime, setStartTime] = useState(initialData?.startTime || "09:00");
  const [endTime, setEndTime] = useState(initialData?.endTime || "10:00");
  const [subjectId, setSubjectId] = useState<string | null>(initialData?.subjectId || null);
  const [closing, setClosing] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTitle(initialData?.title || "");
      setDate(initialData?.date || "");
      setStartTime(initialData?.startTime || "09:00");
      setEndTime(initialData?.endTime || "10:00");
      setSubjectId(initialData?.subjectId || null);
      setClosing(false);
      setTimeout(() => titleRef.current?.focus(), 50);
    }
  }, [isOpen, initialData]);

  if (!isOpen) return null;

  const selectedSubject = subjects.find((s) => s.id === subjectId);
  const color = selectedSubject?.color || "#00c9c8";

  const handleClose = () => {
    setClosing(true);
    setTimeout(() => onClose(), 130);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date) return;
    onSave({ title: title.trim(), date, startTime, endTime, subjectId, color });
    setClosing(true);
    setTimeout(() => onClose(), 130);
  };

  const handleDelete = () => {
    if (onDelete) {
      onDelete();
      setClosing(true);
      setTimeout(() => onClose(), 130);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm ${closing ? "animate-popover-out" : "animate-fade-in"}`}
      onClick={handleClose}
    >
      <div
        className={`w-full max-w-md ${closing ? "animate-popover-out" : "animate-popover-in"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-xl shadow-[var(--shadow-premium)] overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-light)]">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              {initialData?.title ? "Edit Event" : "New Event"}
            </h3>
            <button
              onClick={handleClose}
              className="w-6 h-6 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] transition-all duration-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            {/* Title */}
            <div>
              <label className="block text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider mb-1.5">Title</label>
              <input
                ref={titleRef}
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Study session, Lecture, Review..."
                className="w-full px-3 py-2.5 text-sm bg-[var(--bg-sidebar)] border border-[var(--border-light)] rounded-lg outline-none text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] transition-colors"
                required
              />
            </div>

            {/* Date */}
            <div>
              <label className="block text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider mb-1.5">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2.5 text-sm bg-[var(--bg-sidebar)] border border-[var(--border-light)] rounded-lg outline-none text-[var(--text-primary)] focus:border-[var(--accent)] transition-colors"
                required
              />
            </div>

            {/* Time Row */}
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <label className="block text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider mb-1.5">
                  <Clock className="w-3 h-3 inline mr-1" />
                  Start
                </label>
                <select
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-[var(--bg-sidebar)] border border-[var(--border-light)] rounded-lg outline-none text-[var(--text-primary)] focus:border-[var(--accent)] transition-colors"
                >
                  {HOURS.map((t) => (
                    <option key={t} value={t}>{formatTimeLabel(t)}</option>
                  ))}
                </select>
              </div>
              <span className="text-[var(--text-muted)] pb-3 text-sm">→</span>
              <div className="flex-1">
                <label className="block text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider mb-1.5">End</label>
                <select
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-[var(--bg-sidebar)] border border-[var(--border-light)] rounded-lg outline-none text-[var(--text-primary)] focus:border-[var(--accent)] transition-colors"
                >
                  {HOURS.map((t) => (
                    <option key={t} value={t}>{formatTimeLabel(t)}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Subject */}
            <div>
              <label className="block text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider mb-1.5">
                <BookOpen className="w-3 h-3 inline mr-1" />
                Subject
              </label>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setSubjectId(null)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all duration-150 ${
                    !subjectId
                      ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]"
                      : "border-[var(--border-light)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-medium)]"
                  }`}
                >
                  None
                </button>
                {subjects.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSubjectId(s.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all duration-150 ${
                      subjectId === s.id
                        ? "scale-105 shadow-sm"
                        : "opacity-70 hover:opacity-100"
                    }`}
                    style={{
                      borderColor: subjectId === s.id ? s.color : "var(--border-light)",
                      backgroundColor: subjectId === s.id ? s.color + "15" : "transparent",
                      color: subjectId === s.id ? s.color : "var(--text-secondary)",
                    }}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    {s.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-[var(--border-light)]">
              {onDelete ? (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-all duration-150"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              ) : <div />}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white rounded-lg transition-all duration-150 shadow-sm"
                >
                  {initialData?.title ? "Save Changes" : "Create Event"}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
