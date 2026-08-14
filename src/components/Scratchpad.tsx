"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { X, Sparkles, FolderKanban, Check, Save } from "lucide-react";
import { useDatabase } from "@/context/DatabaseContext";

interface ScratchpadProps {
  isOpen: boolean;
  onClose: () => void;
}

export const Scratchpad: React.FC<ScratchpadProps> = ({ isOpen, onClose }) => {
  const addNote = useDatabase(s => s.addNote);
  const subjects = useDatabase(s => s.subjects);
  const [content, setContent] = useState("");
  const [title, setTitle] = useState("");
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");
  const [savedStatus, setSavedStatus] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);

  // Stable ref for onClose so we don't re-attach listeners when the callback identity changes
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Debounce ref for localStorage writes
  const debounceSaveRef = useRef<NodeJS.Timeout | null>(null);

  // Ref for the "saved" timeout so we can clean it up on unmount
  const savedTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Cleanup all timeouts on unmount
  useEffect(() => {
    return () => {
      if (debounceSaveRef.current) clearTimeout(debounceSaveRef.current);
      if (savedTimeoutRef.current) clearTimeout(savedTimeoutRef.current);
    };
  }, []);

  // Keyboard shortcut listener to toggle/close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  // Load draft from localStorage when opened — with try/catch on JSON.parse
  useEffect(() => {
    if (isOpen) {
      try {
        const draft = localStorage.getItem("monospace_scratch_draft");
        if (draft) {
          const parsed = JSON.parse(draft);
          setTitle(parsed.title || "");
          setContent(parsed.content || "");
          setSelectedSubjectId(parsed.subjectId || "");
        }
      } catch (e) {
        console.warn("Failed to parse scratchpad draft from localStorage", e);
      }
    }
  }, [isOpen]);

  // Debounced save helper
  const debouncedSave = useCallback((data: { title: string; content: string; subjectId: string }) => {
    if (debounceSaveRef.current) clearTimeout(debounceSaveRef.current);
    debounceSaveRef.current = setTimeout(() => {
      localStorage.setItem("monospace_scratch_draft", JSON.stringify(data));
    }, 300);
  }, []);

  const handleTextChange = (text: string) => {
    setContent(text);
    debouncedSave({ title, content: text, subjectId: selectedSubjectId });
  };

  const handleTitleChange = (t: string) => {
    setTitle(t);
    debouncedSave({ title: t, content, subjectId: selectedSubjectId });
  };

  const handleSubjectChange = (subId: string) => {
    setSelectedSubjectId(subId);
    debouncedSave({ title, content, subjectId: subId });
  };

  const handleConvertToNote = () => {
    if (!content.trim()) return;
    const finalTitle = title.trim() || "Scratchpad note";
    addNote(finalTitle, content, null, selectedSubjectId || null);

    // Clear draft
    setTitle("");
    setContent("");
    setSelectedSubjectId("");
    localStorage.removeItem("monospace_scratch_draft");

    setSavedStatus(true);
    savedTimeoutRef.current = setTimeout(() => {
      setSavedStatus(false);
      onCloseRef.current();
    }, 1200);
  };

  // Click outside to close — uses onCloseRef to avoid missing dep issues
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (drawerRef.current && !drawerRef.current.contains(e.target as Node)) {
        onCloseRef.current();
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[90] flex justify-end bg-black/40 backdrop-blur-xs animate-fade-in">
      <div
        ref={drawerRef}
        className="w-full max-w-md h-full bg-[var(--bg-surface)] border-l border-[var(--border-light)] shadow-[var(--shadow-premium)] flex flex-col transform translate-x-0 transition-transform duration-300 ease-out"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-light)]">
          <div className="flex items-center space-x-2">
            <Sparkles className="w-4 h-4 text-cyan-500" />
            <h2 className="text-sm font-semibold tracking-tight font-display text-[var(--text-primary)]">
              Quick Scratchpad
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-sidebar)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col space-y-4">
          {/* Note Title */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1 uppercase tracking-wider">
              Scratch Title
            </label>
            <input
              type="text"
              className="w-full px-3 py-2 text-sm bg-[var(--bg-sidebar)] border border-[var(--border-light)] rounded-[var(--radius-md)] outline-hidden text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500"
              placeholder="e.g. Ideas on math essay..."
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
            />
          </div>

          {/* Subject Selector */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1 uppercase tracking-wider">
              Associate Subject
            </label>
            <div className="relative">
              <select
                className="w-full px-3 py-2 text-sm bg-[var(--bg-sidebar)] border border-[var(--border-light)] rounded-[var(--radius-md)] outline-hidden text-[var(--text-primary)] focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 appearance-none cursor-pointer"
                value={selectedSubjectId}
                onChange={(e) => handleSubjectChange(e.target.value)}
              >
                <option value="">No subject association</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-[var(--text-muted)]">
                <FolderKanban className="w-4 h-4" />
              </div>
            </div>
          </div>

          {/* Editor Textarea */}
          <div className="flex-1 flex flex-col min-h-[200px]">
            <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1 uppercase tracking-wider">
              Quick Thoughts
            </label>
            <textarea
              className="flex-1 w-full p-4 text-sm bg-[var(--bg-sidebar)] border border-[var(--border-light)] rounded-[var(--radius-md)] outline-hidden text-[var(--text-primary)] placeholder-[var(--text-muted)] resize-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 font-sans"
              placeholder="Start typing your study notes, quotes, outlines... (saves automatically)"
              value={content}
              onChange={(e) => handleTextChange(e.target.value)}
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-6 border-t border-[var(--border-light)] bg-[var(--bg-sidebar)] flex items-center justify-between">
          <span className="text-xs text-[var(--text-muted)]">
            Auto-saves to browser draft
          </span>
          <button
            onClick={handleConvertToNote}
            disabled={!content.trim()}
            className={`flex items-center px-4 py-2 text-sm font-semibold rounded-[var(--radius-md)] shadow-sm transition-all duration-200 ${
              savedStatus
                ? "bg-emerald-500 text-white"
                : "bg-cyan-500 text-white hover:bg-cyan-600 active:scale-95 disabled:opacity-50 disabled:pointer-events-none"
            }`}
          >
            {savedStatus ? (
              <>
                <Check className="w-4 h-4 mr-2" />
                Saved to Notes
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                Save as Note
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
