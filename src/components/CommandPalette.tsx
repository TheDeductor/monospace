"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Search, FileText, CheckSquare, Bookmark, FolderOpen, Compass } from "lucide-react";
import { useDatabase } from "@/context/DatabaseContext";
import { useRouter } from "next/navigation";

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Command Palette (Ctrl+K / Cmd+K)
 * Universal search interface across notes, tasks, files, web resources, and subjects.
 * Provides keyboard navigation (ArrowUp, ArrowDown, Enter, Escape) and fuzzy matching.
 */
export const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose }) => {
  const notes = useDatabase(s => s.notes);
  const tasks = useDatabase(s => s.tasks);
  const files = useDatabase(s => s.files);
  const resources = useDatabase(s => s.resources);
  const subjects = useDatabase(s => s.subjects);
  const setActiveSubjectId = useDatabase(s => s.setActiveSubjectId);
  const [search, setSearch] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);

  // Memoize compiled search items
  const items = useMemo(() => [
    ...notes.map((n) => ({ id: n.id, title: n.title, type: "note" as const, subtitle: "Notes Workspace", path: n.subjectId ? `/subject/${n.subjectId}` : "/dashboard" })),
    ...tasks.map((t) => ({ id: t.id, title: t.title, type: "task" as const, subtitle: `Priority: ${t.priority}`, path: t.subjectId ? `/subject/${t.subjectId}` : "/dashboard" })),
    ...files.map((f) => ({ id: f.id, title: f.name, type: "file" as const, subtitle: `FileVault • ${(f.size / 1024 / 1024).toFixed(2)}MB`, path: f.subjectId ? `/subject/${f.subjectId}` : "/dashboard" })),
    ...resources.map((r) => ({ id: r.id, title: r.title, type: "resource" as const, subtitle: `Resources • ${r.type}`, path: r.subjectId ? `/subject/${r.subjectId}` : "/dashboard" })),
    ...subjects.map((s) => ({ id: s.id, title: s.name, type: "subject" as const, subtitle: "Subject Filter", path: `/subject/${s.id}` })),
  ], [notes, tasks, files, resources, subjects]);

  // Memoize filtered results
  const filteredResults = useMemo(() => {
    const lowerSearch = search.toLowerCase();
    return items.filter((item) => item.title.toLowerCase().includes(lowerSearch));
  }, [items, search]);

  const handleSelect = useCallback((item: typeof items[number]) => {
    onClose();
    if (item.type === "subject") {
      setActiveSubjectId(item.id);
      router.push("/dashboard");
    } else {
      router.push(item.path);
    }
  }, [onClose, setActiveSubjectId, router]);

  // Keyboard listener to close or navigate — uses refs for filteredResults to avoid stale closure
  const filteredResultsRef = useRef(filteredResults);
  useEffect(() => {
    filteredResultsRef.current = filteredResults;
  }, [filteredResults]);

  const selectedIndexRef = useRef(selectedIndex);
  useEffect(() => {
    selectedIndexRef.current = selectedIndex;
  }, [selectedIndex]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          Math.max(0, Math.min(prev + 1, filteredResultsRef.current.length - 1))
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(prev - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        // Select outside the state updater: updaters must stay pure, otherwise
        // navigation can fire twice under StrictMode / concurrent rendering.
        const item = filteredResultsRef.current[selectedIndexRef.current];
        if (item) handleSelect(item);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleSelect, onClose]);

  // Click outside to close
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const getIcon = (type: string) => {
    switch (type) {
      case "note":
        return <FileText className="w-4 h-4 text-[var(--text-muted)]" />;
      case "task":
        return <CheckSquare className="w-4 h-4 text-teal-500" />;
      case "file":
        return <FolderOpen className="w-4 h-4 text-indigo-500" />;
      case "resource":
        return <Bookmark className="w-4 h-4 text-purple-500" />;
      case "subject":
        return <Compass className="w-4 h-4 text-emerald-500" />;
      default:
        return <Search className="w-4 h-4 text-slate-400" />;
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[15vh] bg-black/60 backdrop-blur-xs animate-fade-in">
      <div
        ref={containerRef}
        className="w-full max-w-xl overflow-hidden bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-[var(--radius-lg)] shadow-[var(--shadow-premium)]"
      >
        {/* Search Input */}
        <div className="flex items-center px-4 py-3 border-b border-[var(--border-light)]">
          <Search className="w-5 h-5 mr-3 text-[var(--text-muted)]" />
          <input
            type="text"
            className="flex-1 text-sm bg-transparent outline-hidden text-[var(--text-primary)] placeholder-[var(--text-muted)]"
            placeholder="Type a command or search workspace..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setSelectedIndex(0);
            }}
            autoFocus
          />
          <kbd className="hidden sm:inline-flex items-center gap-0.5 px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)] bg-[var(--bg-sidebar)] border border-[var(--border-light)] rounded-sm">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div className="max-h-[350px] overflow-y-auto py-2">
          {filteredResults.length > 0 ? (
            filteredResults.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <div
                  key={`${item.type}-${item.id}`}
                  className={`flex items-center justify-between px-4 py-2.5 mx-2 rounded-lg cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-sidebar)]"
                  }`}
                  onClick={() => handleSelect(item)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                >
                  <div className="flex items-center space-x-3">
                    <div className="flex-shrink-0">{getIcon(item.type)}</div>
                    <div>
                      <div className="text-sm font-medium">{item.title}</div>
                      <div className="text-xs text-[var(--text-muted)]">{item.subtitle}</div>
                    </div>
                  </div>
                  <div className="text-[10px] uppercase font-semibold text-[var(--text-muted)] tracking-wider">
                    {item.type}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <Search className="w-8 h-8 mb-2 text-[var(--text-muted)]" />
              <p className="text-sm text-[var(--text-secondary)]">No results found for &ldquo;{search}&rdquo;</p>
              <p className="text-xs text-[var(--text-muted)] mt-1">Try searching notes, tasks, or vault files</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
