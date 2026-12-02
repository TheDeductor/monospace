"use client";

import React, { useEffect, useState, useRef } from "react";
import { useDatabase } from "@/context/DatabaseContext";
import { ArrowLeft, CheckCircle2 } from "lucide-react";

interface FullScreenNoteEditorProps {
  noteId: string | null;
  onClose: () => void;
}

/**
 * FullScreenNoteEditor
 *
 * Provides an immersive, distraction-free writing environment for subject notes.
 * Automatically saves title and content changes with a 500ms debounce.
 */
export const FullScreenNoteEditor: React.FC<FullScreenNoteEditorProps> = ({ noteId, onClose }) => {
  const notes = useDatabase(s => s.notes);
  const updateNote = useDatabase(s => s.updateNote);

  const note = notes.find(n => n.id === noteId);

  const [prevNoteId, setPrevNoteId] = useState(noteId);
  const [title, setTitle] = useState(note?.title || "");
  const [content, setContent] = useState(note?.content || "");
  const [isSaved, setIsSaved] = useState(true);

  // Sync state when switching to a different note without cascading effect renders
  if (noteId !== prevNoteId) {
    setPrevNoteId(noteId);
    setTitle(note?.title || "");
    setContent(note?.content || "");
    setIsSaved(true);
  }

  // Autosave
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);
  const saveChanges = (newTitle: string, newContent: string) => {
    if (!noteId) return;
    setIsSaved(false);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    
    timeoutRef.current = setTimeout(() => {
      updateNote(noteId, { title: newTitle, content: newContent });
      setIsSaved(true);
    }, 500);
  };

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setTitle(val);
    saveChanges(val, content);
  };

  const handleContentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setContent(val);
    saveChanges(title, val);
  };

  // Keyboard shortcut to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && noteId) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [noteId, onClose]);

  if (!noteId || !note) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-[var(--bg-primary)] animate-fade-in flex flex-col">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-light)]">
        <button 
          onClick={onClose}
          className="flex items-center space-x-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
          <span className="font-semibold text-sm">Back to Workspace</span>
        </button>

        <div className="flex items-center space-x-2 text-[10px] uppercase tracking-wider font-bold text-[var(--text-muted)]">
          {isSaved ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              <span>Saved</span>
            </>
          ) : (
            <span>Saving...</span>
          )}
        </div>
      </div>

      {/* Editor Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-8 py-16 flex flex-col h-full">
          <input
            type="text"
            value={title}
            onChange={handleTitleChange}
            placeholder="Note Title"
            className="text-4xl font-display font-bold bg-transparent outline-hidden text-[var(--text-primary)] placeholder-[var(--text-muted)] mb-8"
          />
          <textarea
            value={content}
            onChange={handleContentChange}
            placeholder="Start typing..."
            className="flex-1 text-base leading-[1.8] bg-transparent outline-hidden text-[var(--text-secondary)] placeholder-[var(--text-muted)] resize-none"
          />
        </div>
      </div>
    </div>
  );
};
