"use client";

import React, { useState, useEffect, useRef } from "react";
import { useDatabase } from "@/context/DatabaseContext";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Play, Pause, FileText, Maximize } from "lucide-react";
import { CustomPdfViewer } from "@/components/CustomPdfViewer";


export default function FocusModePage() {
  const { id: subjectId } = useParams() as { id: string };
  const searchParams = useSearchParams();
  const router = useRouter();

  const fileId = searchParams.get("fileId");
  const noteId = searchParams.get("noteId");

  const subjectFiles = useDatabase(s => s.files).filter(f => f.subjectId === subjectId);
  const subjectNotes = useDatabase(s => s.notes).filter(n => n.subjectId === subjectId);
  const updateNote = useDatabase(s => s.updateNote);

  const activeFile = subjectFiles.find(f => f.id === fileId);
  const activeNote = subjectNotes.find(n => n.id === noteId);
  const activeFileBlobUrl = activeFile?.url || null;

  // Note editor states
  const [noteTitle, setNoteTitle] = useState(activeNote?.title || "Untitled");
  const [noteContent, setNoteContent] = useState(activeNote?.content || "");
  const [saveStatus, setSaveStatus] = useState<"Saved" | "">("");

  useEffect(() => {
    if (activeNote) {
      setNoteTitle(activeNote.title);
      setNoteContent(activeNote.content);
    }
  }, [activeNote]);

  // Autosave
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  useEffect(() => {
    if (!activeNote) return;

    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => {
      updateNote(activeNote.id, { title: noteTitle, content: noteContent });
      setSaveStatus("Saved");
      setTimeout(() => setSaveStatus(""), 2000);
    }, 1000);

    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [noteTitle, noteContent, activeNote, updateNote]);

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

  // Request notification permission
  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      Notification.requestPermission();
    }
  }, []);

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isRunning) {
      timerRef.current = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            handleSessionComplete();
            return 0; // Temporarily 0, will be updated by mode switch
          }
          return prev - 1;
        });
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRunning, mode, sessionCount, focusMinutes, breakMinutes, longBreakMinutes]);

  const handleSessionComplete = () => {
    setIsRunning(false);
    
    // Notification
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      new Notification("Monospace", {
        body: mode === "focus" ? "Focus session complete! Time for a break." : "Break over! Time to focus."
      });
    }

    if (mode === "focus") {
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
  };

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
    <div className="flex flex-col h-screen w-screen bg-[var(--bg-primary)] overflow-hidden">
      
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
              <button onClick={() => setIsRunning(!isRunning)} className="p-1 hover:bg-[var(--bg-active)] rounded text-[var(--text-primary)] transition-colors">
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
            className="text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors flex items-center space-x-1"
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
      <div className="flex-1 flex overflow-hidden">
        
        {/* Left: File Viewer */}
        <div className={`${isNotesOpen ? "w-[65%]" : "w-full"} shrink-0 border-r border-[var(--border-light)] relative flex flex-col transition-all duration-300`}>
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
                {/* Non-blocking upload progress badge */}
                {activeFile.isUploading && (
                  <div className="absolute top-3 right-3 z-20 flex items-center space-x-2 bg-[var(--bg-surface)]/90 backdrop-blur-sm border border-[var(--border-light)] rounded-full px-3 py-1.5 shadow-sm">
                    <div className="w-3 h-3 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">Syncing to cloud...</span>
                  </div>
                )}
                {activeFile.type === "image" ? (
                  <div className="w-full h-full flex items-center justify-center">
                    <img src={activeFileBlobUrl || activeFile.url} alt={activeFile.name} className="max-w-full max-h-full object-contain" />
                  </div>
                ) : activeFile.name.endsWith(".mp4") || activeFile.name.endsWith(".webm") ? (
                  <video src={activeFileBlobUrl || activeFile.url} controls className="w-full h-full object-contain bg-black" />
                ) : activeFile.type === "pdf" || activeFile.name.endsWith(".pdf") ? (
                  <CustomPdfViewer
                    file={activeFileBlobUrl || activeFile.url}
                    fileName={activeFile.name}
                  />
                ) : (
                  <embed src={activeFileBlobUrl || activeFile.url} className="w-full h-full border-none bg-[var(--bg-surface)]" title={activeFile.name} />
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-[var(--text-muted)] bg-[var(--bg-surface)]">
              <span className="text-[13px] mb-4">Open a file to view it here</span>
              <button 
                onClick={() => router.push(`/subject/${subjectId}`)}
                className="px-4 py-2 bg-[var(--bg-active)] hover:bg-[var(--border-light)] text-[var(--text-primary)] text-sm rounded-md transition-colors font-medium"
              >
                Select from Subject Page
              </button>
            </div>
          )}
        </div>

        {/* Right: Notes Editor */}
        {isNotesOpen && (
          <div className="w-[35%] shrink-0 bg-[var(--bg-primary)] flex flex-col relative transition-all duration-300">
            <div className="absolute top-4 right-4 z-10 transition-opacity duration-300 pointer-events-none">
              <span className={`text-[11px] text-[var(--text-muted)] transition-opacity duration-300 ${saveStatus ? 'opacity-100' : 'opacity-0'}`}>
                {saveStatus}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-12">
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Untitled"
                className="w-full text-4xl font-display font-light text-[var(--text-primary)] bg-transparent outline-hidden mb-8 placeholder:text-[var(--text-muted)]"
              />
              <textarea
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Start typing..."
                className="w-full h-[calc(100%-100px)] resize-none bg-transparent text-[15px] leading-relaxed text-[var(--text-secondary)] outline-hidden placeholder:text-[var(--text-muted)]"
              />
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
