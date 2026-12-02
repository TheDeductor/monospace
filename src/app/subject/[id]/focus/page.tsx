"use client";

import React, { Suspense, useState, useEffect, useRef, useCallback } from "react";
import { useDatabase } from "@/context/DatabaseContext";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Play, Pause, FileText, Maximize } from "lucide-react";
import { CustomPdfViewer } from "@/components/CustomPdfViewer";
import { useFileUrl } from "@/hooks/useFileUrl";


/**
 * useSearchParams() needs a Suspense boundary above it. Without one the route
 * cannot be prerendered and the dev server answers 404 for /subject/[id]/focus.
 */
export default function FocusModePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen w-screen items-center justify-center bg-[var(--bg-primary)]">
          <div className="w-5 h-5 rounded-full border-2 border-[var(--border-medium)] border-t-[var(--text-primary)] animate-spin" />
        </div>
      }
    >
      <FocusModeContent />
    </Suspense>
  );
}

function FocusModeContent() {
  const { id: subjectId } = useParams() as { id: string };
  const searchParams = useSearchParams();
  const router = useRouter();

  const fileId = searchParams.get("fileId");
  const requestedNoteId = searchParams.get("noteId");

  const subjectFiles = useDatabase(s => s.files).filter(f => f.subjectId === subjectId);
  const subjectNotes = useDatabase(s => s.notes).filter(n => n.subjectId === subjectId);
  const updateNote = useDatabase(s => s.updateNote);
  const addNote = useDatabase(s => s.addNote);
  const addFocusSeconds = useDatabase(s => s.addFocusSeconds);

  const activeFile = subjectFiles.find(f => f.id === fileId);

  // Fall back to the most recently opened note. Focus mode is usually opened
  // without a ?noteId=, and an editor bound to nothing silently drops input.
  const fallbackNote = subjectNotes.length
    ? subjectNotes.reduce((latest, n) => (n.lastOpenedAt > latest.lastOpenedAt ? n : latest))
    : null;
  const activeNote = subjectNotes.find(n => n.id === requestedNoteId) ?? fallbackNote;
  const noteId = activeNote?.id ?? null;

  const activeFileBlobUrl = useFileUrl(activeFile);

  // Note editor states
  const [noteTitle, setNoteTitle] = useState(activeNote?.title || "Untitled");
  const [noteContent, setNoteContent] = useState(activeNote?.content || "");
  const [saveStatus, setSaveStatus] = useState<"Saved" | "">("");

  // Sync note editor state when switching activeNote without cascading effect renders
  const [prevNoteId, setPrevNoteId] = useState(activeNote?.id);
  if (activeNote && activeNote.id !== prevNoteId) {
    setPrevNoteId(activeNote.id);
    setNoteTitle(activeNote.title);
    setNoteContent(activeNote.content);
  }

  // Autosave. Depend on primitives only: including the note object here re-armed
  // the timer after every write (updateNote() returns a new note object), which
  // looped IndexedDB writes forever.
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const savedFlashRef = useRef<NodeJS.Timeout | null>(null);
  const pendingRef = useRef<{ id: string; title: string; content: string } | null>(null);

  useEffect(() => {
    if (!noteId) {
      pendingRef.current = null;
      return;
    }

    pendingRef.current = { id: noteId, title: noteTitle, content: noteContent };
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => {
      // Read the stored copy at write time so unchanged content is never rewritten.
      const stored = useDatabase.getState().notes.find((n) => n.id === noteId);
      if (!stored) return;
      if (stored.title === noteTitle && stored.content === noteContent) return;

      updateNote(noteId, { title: noteTitle, content: noteContent });
      setSaveStatus("Saved");
      if (savedFlashRef.current) clearTimeout(savedFlashRef.current);
      savedFlashRef.current = setTimeout(() => setSaveStatus(""), 2000);
    }, 1000);

    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [noteId, noteTitle, noteContent, updateNote]);

  // Flush the last keystroke when leaving focus mode instead of dropping it.
  useEffect(
    () => () => {
      if (savedFlashRef.current) clearTimeout(savedFlashRef.current);
      const pending = pendingRef.current;
      if (!pending) return;
      const stored = useDatabase.getState().notes.find((n) => n.id === pending.id);
      if (stored && (stored.title !== pending.title || stored.content !== pending.content)) {
        useDatabase.getState().updateNote(pending.id, {
          title: pending.title,
          content: pending.content,
        });
      }
    },
    []
  );

  // Pomodoro states
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [longBreakMinutes, setLongBreakMinutes] = useState(15);
  
  const [mode, setMode] = useState<"focus" | "break" | "longBreak">("focus");
  const [timeLeft, setTimeLeft] = useState(focusMinutes * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [sessionCount, setSessionCount] = useState(0); // 0, 1, 2, 3

  const [isEditingTime, setIsEditingTime] = useState(false);
  const [isNotesOpen, setIsNotesOpen] = useState(true);

  // ── Notes Panel Resizer State & Logic ──────────────────────────────────────
  // A constant initial value keeps the server and client markup identical;
  // reading localStorage or window.innerWidth here would cause a hydration
  // mismatch. The saved width is restored after paint instead.
  const [notesWidth, setNotesWidth] = useState<number>(440);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const saved = Number(localStorage.getItem("focus_notes_width"));
      if (Number.isFinite(saved) && saved >= 260 && saved <= 1400) {
        setNotesWidth(saved);
      }
    });
    return () => cancelAnimationFrame(id);
  }, []);
  const [isDragging, setIsDragging] = useState(false);
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const dragStartXRef = useRef(0);
  const dragStartWidthRef = useRef(440);

  // Compute dynamic min and max width constraints to keep both panels readable
  const getWidthLimits = useCallback(() => {
    const containerW = splitContainerRef.current?.clientWidth || (typeof window !== "undefined" ? window.innerWidth : 1200);
    // Notes minimum: 280px (never squished)
    const minNotes = Math.max(280, Math.round(containerW * 0.2));
    // Left file viewer minimum: 380px or at least 35% of container
    const maxNotes = Math.min(
      Math.round(containerW * 0.65),
      Math.max(minNotes + 60, containerW - 380)
    );
    return { minNotes, maxNotes, containerW };
  }, []);

  // Start dragging divider
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    dragStartXRef.current = e.clientX;
    dragStartWidthRef.current = notesWidth;
  }, [notesWidth]);

  // Global mouse move & mouse up for smooth dragging across iframes / embeds
  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const { minNotes, maxNotes } = getWidthLimits();
      // Right-aligned pane: moving mouse left (deltaX < 0) expands notes
      const deltaX = e.clientX - dragStartXRef.current;
      const requestedWidth = dragStartWidthRef.current - deltaX;
      const clamped = Math.max(minNotes, Math.min(maxNotes, requestedWidth));
      setNotesWidth(clamped);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      setNotesWidth(curr => {
        try {
          localStorage.setItem("focus_notes_width", curr.toString());
        } catch {
          // localStorage unavailable
        }
        return curr;
      });
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging, getWidthLimits]);

  // Double click divider to reset to default 35% width
  const handleResetWidth = useCallback(() => {
    const containerW = splitContainerRef.current?.clientWidth || window.innerWidth;
    const defaultW = Math.round(Math.max(320, Math.min(600, containerW * 0.35)));
    setNotesWidth(defaultW);
    try {
      localStorage.setItem("focus_notes_width", defaultW.toString());
    } catch {}
  }, []);

  // Clamp width when window resizes
  useEffect(() => {
    const handleResize = () => {
      const { minNotes, maxNotes } = getWidthLimits();
      setNotesWidth(curr => Math.max(minNotes, Math.min(maxNotes, curr)));
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [getWidthLimits]);



  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Declared before the effects that depend on it, and memoised so it can sit in
  // a dependency array without re-running on every render.
  const handleSessionComplete = useCallback(() => {
    setIsRunning(false);

    // Notification
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      new Notification("Monospace", {
        body: mode === "focus" ? "Focus session complete! Time for a break." : "Break over! Time to focus."
      });
    }

    if (mode === "focus") {
      // Record the completed focus session against its subject.
      addFocusSeconds(subjectId, focusMinutes * 60);

      const newCount = sessionCount + 1;
      setSessionCount(newCount % 4);
      if (newCount > 0 && newCount % 4 === 0) {
        setMode("longBreak");
        setTimeLeft(longBreakMinutes * 60);
      } else {
        setMode("break");
        setTimeLeft(breakMinutes * 60);
      }
    } else {
      setMode("focus");
      setTimeLeft(focusMinutes * 60);
    }
  }, [mode, sessionCount, focusMinutes, breakMinutes, longBreakMinutes, subjectId, addFocusSeconds]);

  // Tick only. Side effects inside a state updater can run twice under
  // StrictMode / concurrent rendering, which double-counted the session.
  useEffect(() => {
    if (!isRunning) return;
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRunning]);

  // Session ends when the clock reaches zero (deferred a tick so the effect body
  // itself stays free of state updates).
  useEffect(() => {
    if (!isRunning || timeLeft > 0) return;
    const id = setTimeout(() => handleSessionComplete(), 0);
    return () => clearTimeout(id);
  }, [isRunning, timeLeft, handleSessionComplete]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, "0");
    const s = (seconds % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const handleSaveTimes = (e: React.FormEvent) => {
    e.preventDefault();
    setIsEditingTime(false);
    if (mode === "focus") setTimeLeft(focusMinutes * 60);
    if (mode === "break") setTimeLeft(breakMinutes * 60);
    if (mode === "longBreak") setTimeLeft(longBreakMinutes * 60);
  };

  // Handle escape to exit
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        router.push(`/subject/${subjectId}`);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [router, subjectId]);

  return (
    <div className="flex flex-col h-screen w-screen bg-[var(--bg-primary)] overflow-hidden select-none">
      
      {/* Top Bar (44px) */}
      <div className="h-[44px] shrink-0 border-b border-[var(--border-light)] flex items-center justify-between px-6 bg-[var(--bg-surface)] z-50">
        
        {/* Left: Pomodoro */}
        <div className="flex items-center space-x-6">
          <div className="flex items-center space-x-3">
            {isEditingTime ? (
              <form onSubmit={handleSaveTimes} className="flex items-center space-x-2">
                <input type="number" min="1" max="120" value={focusMinutes} onChange={(e) => setFocusMinutes(Number(e.target.value))} className="w-12 px-1 py-0.5 text-sm border rounded text-center" title="Focus Minutes" />
                <span className="text-[var(--text-muted)]">/</span>
                <input type="number" min="1" max="60" value={breakMinutes} onChange={(e) => setBreakMinutes(Number(e.target.value))} className="w-12 px-1 py-0.5 text-sm border rounded text-center" title="Break Minutes" />
                <span className="text-[var(--text-muted)]">/</span>
                <input type="number" min="1" max="120" value={longBreakMinutes} onChange={(e) => setLongBreakMinutes(Number(e.target.value))} className="w-12 px-1 py-0.5 text-sm border rounded text-center" title="Long Break Minutes" />
                <button type="submit" className="text-[11px] font-semibold text-teal-600 px-2">Save</button>
              </form>
            ) : (
              <button onClick={() => setIsEditingTime(true)} className="font-mono text-[20px] text-[var(--text-primary)] hover:text-teal-600 transition-colors cursor-text">
                {formatTime(timeLeft)}
              </button>
            )}
            
            {!isEditingTime && (
              <button
                onClick={() => {
                  // Browsers ignore permission prompts that are not tied to a gesture.
                  if (
                    !isRunning &&
                    typeof window !== "undefined" &&
                    "Notification" in window &&
                    Notification.permission === "default"
                  ) {
                    void Notification.requestPermission();
                  }
                  setIsRunning(!isRunning);
                }}
                className="p-1 hover:bg-[var(--bg-active)] rounded text-[var(--text-primary)] transition-colors"
              >
                {isRunning ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
              </button>
            )}
          </div>

          {/* Session Dots */}
          <div className="flex items-center space-x-1.5" title="Sessions until long break">
            {[0, 1, 2, 3].map(i => (
              <div 
                key={i} 
                className={`w-2 h-2 rounded-full border border-[var(--border-medium)] ${i < sessionCount ? "bg-[var(--text-primary)] border-[var(--text-primary)]" : "bg-transparent"}`} 
              />
            ))}
          </div>
        </div>

        {/* Right: Controls & Exit */}
        <div className="flex items-center space-x-4">
          <button 
            onClick={() => setIsNotesOpen(!isNotesOpen)}
            className="text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors flex items-center space-x-1 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{isNotesOpen ? "Hide Notes" : "Show Notes"}</span>
          </button>
          <div className="w-px h-3 bg-[var(--border-medium)]" />
          <Link href={`/subject/${subjectId}`} className="text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
            Exit Focus Mode
          </Link>
        </div>
      </div>

      {/* Main Split Content */}
      <div ref={splitContainerRef} className="flex-1 flex overflow-hidden relative">
        
        {/* Full-screen invisible overlay during dragging to prevent iframes/canvases/textareas from trapping mouse movement */}
        {isDragging && (
          <div className="fixed inset-0 z-50 cursor-col-resize select-none pointer-events-auto bg-transparent" />
        )}

        {/* Left: File Viewer */}
        <div className="flex-1 min-w-[340px] relative flex flex-col overflow-hidden bg-[var(--bg-surface)]">
          {activeFile ? (
            <div className="absolute inset-0 flex flex-col group bg-[var(--bg-surface)]">
              {/* Hover Toolbar — only for non-PDF files; PDFs use their own built-in toolbar */}
              {!(activeFile.type === "pdf" || activeFile.name.endsWith(".pdf")) && (
                <div className="absolute top-0 left-0 right-0 h-12 bg-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-10 flex items-center justify-between px-4 hover:bg-black/5">
                  <span className="text-[11px] font-semibold text-[var(--text-muted)] flex items-center">
                    <FileText className="w-3.5 h-3.5 mr-2 text-[var(--text-muted)]" />
                    {activeFile.name}
                  </span>
                  <div className="flex items-center space-x-2">
                    <button className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"><Maximize className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              )}

              <div className="flex-1 w-full h-full overflow-hidden relative">
                {/* An empty src would re-request the page itself, so wait for the blob. */}
                {!activeFileBlobUrl ? (
                  <div className="w-full h-full flex items-center justify-center text-[13px] text-[var(--text-muted)]">
                    Loading file…
                  </div>
                ) : activeFile.type === "image" ? (
                  <div className="w-full h-full flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={activeFileBlobUrl} alt={activeFile.name} className="max-w-full max-h-full object-contain" />
                  </div>
                ) : activeFile.name.endsWith(".mp4") || activeFile.name.endsWith(".webm") ? (
                  <video src={activeFileBlobUrl} controls className="w-full h-full object-contain bg-black" />
                ) : activeFile.type === "pdf" || activeFile.name.endsWith(".pdf") ? (
                  <CustomPdfViewer
                    file={activeFileBlobUrl}
                    fileId={activeFile.id}
                    fileName={activeFile.name}
                  />
                ) : (
                  <embed src={activeFileBlobUrl} className="w-full h-full border-none bg-[var(--bg-surface)]" title={activeFile.name} />
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-[var(--text-muted)] bg-[var(--bg-surface)]">
              <span className="text-[13px] mb-4">Open a file to view it here</span>
              <button 
                onClick={() => router.push(`/subject/${subjectId}`)}
                className="px-4 py-2 bg-[var(--bg-active)] hover:bg-[var(--border-light)] text-[var(--text-primary)] text-sm rounded-md transition-colors font-medium cursor-pointer"
              >
                Select from Subject Page
              </button>
            </div>
          )}
        </div>

        {/* Draggable Resizer Divider */}
        {isNotesOpen && (
          <div
            onMouseDown={handleMouseDown}
            onDoubleClick={handleResetWidth}
            className={`relative z-20 w-1 shrink-0 select-none cursor-col-resize transition-colors group flex items-center justify-center ${
              isDragging
                ? "bg-teal-500 shadow-sm"
                : "bg-[var(--border-light)] hover:bg-teal-500/70"
            }`}
            title="Drag to resize notes (Double-click to reset width)"
          >
            {/* Expanded 14px hit target for effortless mouse grab */}
            <div className="absolute inset-y-0 -left-1.5 -right-1.5 cursor-col-resize" />
            
            {/* Centered subtle grab handle indicator */}
            <div className={`w-0.5 h-7 rounded-full transition-all duration-150 ${
              isDragging ? "bg-white" : "bg-transparent group-hover:bg-teal-400"
            }`} />
          </div>
        )}

        {/* Right: Notes Editor */}
        {isNotesOpen && (
          <div 
            style={{ width: `${notesWidth}px` }}
            className="shrink-0 bg-[var(--bg-primary)] flex flex-col relative overflow-hidden"
          >
            <div className="absolute top-4 right-4 z-10 transition-opacity duration-300 pointer-events-none">
              <span className={`text-[11px] text-[var(--text-muted)] transition-opacity duration-300 ${saveStatus ? 'opacity-100' : 'opacity-0'}`}>
                {saveStatus}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-6 sm:p-8 lg:p-10 select-text">
              {!activeNote ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                  <FileText className="w-6 h-6 text-[var(--text-muted)]" />
                  <p className="text-[13px] text-[var(--text-muted)]">
                    No notes in this subject yet.
                  </p>
                  <button
                    onClick={() => addNote("Untitled Note", "", null, subjectId)}
                    className="px-3 py-1.5 text-xs font-semibold bg-[var(--text-primary)] text-[var(--bg-primary)] rounded-md hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    New note
                  </button>
                </div>
              ) : (
                <>
                                <input
                    type="text"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Untitled"
                    className="w-full text-2xl sm:text-3xl lg:text-4xl font-display font-light text-[var(--text-primary)] bg-transparent outline-hidden mb-6 placeholder:text-[var(--text-muted)]"
                  />
                  <textarea
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Start typing..."
                    className="w-full h-[calc(100%-80px)] resize-none bg-transparent text-[14px] sm:text-[15px] leading-relaxed text-[var(--text-secondary)] outline-hidden placeholder:text-[var(--text-muted)]"
                  />
                </>
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

