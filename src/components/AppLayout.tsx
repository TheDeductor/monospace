"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Search,
  Command,
  LogOut,
  Menu,
  X,
  CalendarDays,
} from "lucide-react";
import { useDatabase } from "@/context/DatabaseContext";
import { CommandPalette } from "@/components/CommandPalette";
import { LogoIcon } from "@/components/LogoIcon";

export const AppLayout: React.FC<{ children: React.ReactNode, noPadding?: boolean }> = ({ children, noPadding }) => {
  const user = useDatabase(s => s.user);
  const subjects = useDatabase(s => s.subjects);
  const activeSubjectId = useDatabase(s => s.activeSubjectId);
  const setActiveSubjectId = useDatabase(s => s.setActiveSubjectId);
  const addSubject = useDatabase(s => s.addSubject);
  const logout = useDatabase(s => s.logout);

  const pathname = usePathname();
  const router = useRouter();

  // Overlay states
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Quick subject create state
  const [newSubName, setNewSubName] = useState("");
  const [isAddingSub, setIsAddingSub] = useState(false);

  // Keyboard shortcut listener
  useEffect(() => {
    const handleGlobalShortcuts = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleGlobalShortcuts);
    return () => window.removeEventListener("keydown", handleGlobalShortcuts);
  }, []);

  useEffect(() => {
    if (!user && pathname !== "/" && pathname !== "/onboarding") {
      router.push("/");
    }
  }, [user, pathname, router]);

  if (!user && pathname !== "/") {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[var(--bg-primary)]">
        <div className="flex flex-col items-center space-y-4">
          <div className="w-8 h-8 rounded-full border-2 border-cyan-500 border-t-transparent animate-spin" />
          <span className="text-xs text-[var(--text-muted)] font-medium">Restoring workspace...</span>
        </div>
      </div>
    );
  }

  const handleAddSubjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubName.trim()) return;
    const colors = ["#00c9c8", "#8b5cf6", "#ec4899", "#f59e0b", "#3b82f6", "#10b981"];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];
    addSubject(newSubName.trim(), randomColor);
    setNewSubName("");
    setIsAddingSub(false);
  };

  const isHomeActive = pathname === "/dashboard";
  const isPlannerActive = pathname === "/planner";

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--bg-primary)] font-sans">
      {/* 1. Desktop Left Sidebar */}
      <aside className="hidden md:flex flex-col w-[220px] bg-[var(--bg-sidebar)] border-r border-[var(--border-light)] select-none">
        {/* Logo and Brand */}
        <div className="flex items-center px-6 py-4 border-b border-[var(--border-light)]">
          <div className="logo-wrapper">
            <LogoIcon />
            <span className="logo-text">Monospace</span>
          </div>
        </div>

        {/* Primary Navigation Links */}
        <nav className="mt-4 px-3 space-y-1">
          <Link
            href="/dashboard"
            className={`flex items-center px-3 py-2 text-sm font-medium transition-colors ${
              isHomeActive
                ? "text-[var(--text-primary)] font-semibold"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Home
          </Link>
        </nav>

        {/* Subjects Section */}
        <div className="flex-1 overflow-y-auto px-3 py-4 mt-2">
          <div className="flex items-center justify-between px-3 mb-2 text-[11px] letter-spacing-[0.08em] uppercase text-[var(--text-muted)]">
            <span>Subjects</span>
          </div>

          <div className="space-y-[2px]">
            {subjects.map((sub) => {
              const isSelected = activeSubjectId === sub.id && pathname.startsWith(`/subject/${sub.id}`);
              return (
                <button
                  key={sub.id}
                  onClick={() => {
                    setActiveSubjectId(sub.id);
                    router.push(`/subject/${sub.id}`);
                  }}
                  className={`flex items-center justify-between w-full px-3 py-2 text-sm font-medium transition-colors border-l-2 ${
                    isSelected
                      ? "border-cyan-500 text-[var(--text-primary)] font-semibold"
                      : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: sub.color }}
                    />
                    <span className="truncate">{sub.name}</span>
                  </div>
                </button>
              );
            })}

            {isAddingSub ? (
              <form onSubmit={handleAddSubjectSubmit} className="px-3 mt-2 flex flex-col gap-2 border-l-2 border-transparent">
                <input
                  type="text"
                  value={newSubName}
                  onChange={(e) => setNewSubName(e.target.value)}
                  placeholder="Subject name"
                  className="w-full text-sm px-2 py-1.5 bg-transparent border-b border-[var(--border-light)] outline-hidden text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-cyan-500"
                  autoFocus
                />
                <div className="flex items-center space-x-2">
                  <button
                    type="submit"
                    className="text-xs font-semibold text-cyan-500 hover:text-cyan-600"
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAddingSub(false)}
                    className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <button
                onClick={() => setIsAddingSub(true)}
                className="flex items-center px-3 py-2 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors border-l-2 border-transparent"
              >
                + Add Subject
              </button>
            )}
          </div>
        </div>

        {/* Bottom Navigation */}
        <div className="pb-4 px-3 space-y-1">
          <Link
            href="/planner"
            className={`flex items-center px-3 py-2 text-sm font-medium transition-colors ${
              isPlannerActive
                ? "text-[var(--text-primary)] font-semibold"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <CalendarDays className="w-4 h-4 mr-2" />
            Planner
          </Link>
          <Link
            href="/settings"
            className={`flex items-center px-3 py-2 text-sm font-medium transition-colors ${
              pathname === "/settings"
                ? "text-[var(--text-primary)] font-semibold"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Settings
          </Link>
        </div>
      </aside>

      {/* 2. Mobile Bottom Navigation & Header */}
      <div className="flex flex-col flex-1 h-full overflow-hidden">
        {/* Mobile top bar */}
        <header className="md:hidden flex items-center justify-between px-4 py-3 bg-[var(--bg-sidebar)] border-b border-[var(--border-light)]">
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              className="p-1 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-active)]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="logo-wrapper">
              <LogoIcon />
              <span className="logo-text">Monospace</span>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setIsSearchOpen(true)}
              className="p-1.5 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-active)]"
            >
              <Search className="w-4 h-4" />
            </button>
            <span
              className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white uppercase"
              style={{ backgroundColor: user?.avatarColor || "#00c9c8" }}
            >
              {user?.name ? user.name[0] : "U"}
            </span>
          </div>
        </header>

        {/* Mobile Sidebar Overlay Drawer */}
        {isMobileMenuOpen && (
          <div className="md:hidden fixed inset-0 z-50 flex bg-black/60 backdrop-blur-xs animate-fade-in">
            <div className="w-64 h-full bg-[var(--bg-sidebar)] border-r border-[var(--border-light)] flex flex-col p-4">
              <div className="flex items-center justify-between mb-6 pb-2 border-b border-[var(--border-light)]">
                <span className="font-bold text-sm font-sans">Monospace Subjects</span>
                <button
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="p-1 rounded-md text-[var(--text-muted)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-2 mb-4">
                <Link
                  href="/dashboard"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`flex items-center space-x-3 w-full px-2 py-2 text-sm font-medium rounded-lg transition-colors ${
                    isHomeActive ? "text-cyan-500 bg-cyan-500/10" : "text-[var(--text-secondary)] hover:bg-[var(--bg-active)]"
                  }`}
                >
                  Home
                </Link>
              </div>

              {/* Subject list */}
              <div className="flex-grow overflow-y-auto">
                <span className="block text-[10px] uppercase font-semibold text-[var(--text-muted)] tracking-wider mb-2 px-2">
                  Subjects
                </span>
                {subjects.map((sub) => (
                  <button
                    key={sub.id}
                    onClick={() => {
                      setActiveSubjectId(sub.id);
                      setIsMobileMenuOpen(false);
                      router.push(`/subject/${sub.id}`);
                    }}
                    className={`flex items-center space-x-3 w-full px-3 py-2 rounded-lg text-sm font-medium mb-1 transition-colors ${
                      activeSubjectId === sub.id ? "text-cyan-500" : "text-[var(--text-secondary)]"
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: sub.color }} />
                    <span>{sub.name}</span>
                  </button>
                ))}
              </div>

              <div className="px-2 mt-2">
                <Link
                  href="/planner"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`flex items-center space-x-3 w-full px-2 py-2 text-sm font-medium rounded-lg transition-colors ${
                    isPlannerActive ? "text-cyan-500 bg-cyan-500/10" : "text-[var(--text-secondary)] hover:bg-[var(--bg-active)]"
                  }`}
                >
                  <CalendarDays className="w-4 h-4 mr-3" />
                  Planner
                </Link>
              </div>

              {/* Settings / Actions */}
              <div className="border-t border-[var(--border-light)] mt-4 pt-4 px-2 space-y-1">
                <Link
                  href="/settings"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center space-x-3 w-full px-2 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-active)] rounded-lg transition-colors"
                >
                  Settings
                </Link>
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    setIsSearchOpen(true);
                  }}
                  className="flex items-center space-x-3 w-full px-2 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-active)] rounded-lg transition-colors"
                >
                  <Command className="w-4 h-4" />
                  <span>Search</span>
                </button>
                <button
                  onClick={logout}
                  className="flex items-center space-x-3 w-full px-3 py-2 text-sm font-medium text-rose-500"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Log Out</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main className={`flex-1 bg-[var(--bg-primary)] flex flex-col ${noPadding ? "overflow-hidden" : "overflow-y-auto px-4 py-6 md:px-8 md:py-8"}`}>
          {noPadding ? children : <div className="w-full max-w-6xl mx-auto">{children}</div>}
        </main>
      </div>

      <CommandPalette isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
    </div>
  );
};

