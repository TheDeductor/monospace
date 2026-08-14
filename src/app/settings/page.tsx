"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useDatabase } from "@/context/DatabaseContext";
import { AppLayout } from "@/components/AppLayout";
import {
  User,
  Trash2,
  Download,
  Upload,
  Palette,
  ShieldAlert,
  Check,
  LogOut,
  UserX,
  HardDrive
} from "lucide-react";

export default function SettingsPage() {
  const user = useDatabase(s => s.user);
  const login = useDatabase(s => s.login);
  const resetDatabase = useDatabase(s => s.resetDatabase);
  const setTheme = useDatabase(s => s.setTheme);
  const logout = useDatabase(s => s.logout);
  const subjects = useDatabase(s => s.subjects);
  const folders = useDatabase(s => s.folders);
  const files = useDatabase(s => s.files);
  const notes = useDatabase(s => s.notes);
  const tasks = useDatabase(s => s.tasks);
  const resources = useDatabase(s => s.resources);
  const focusLogs = useDatabase(s => s.focusLogs);

  const [name, setName] = useState(user?.name || "");
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor || "#00c9c8");
  const [savedProfile, setSavedProfile] = useState(false);
  const [importedStatus, setImportedStatus] = useState<"none" | "success" | "error">("none");

  // Track timeouts for cleanup on unmount
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const importTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      if (importTimerRef.current) clearTimeout(importTimerRef.current);
    };
  }, []);

  const colors = ["#00c9c8", "#8b5cf6", "#ec4899", "#f59e0b", "#3b82f6", "#10b981"];

  const handleProfileSave = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    
    // login(name, avatarColor, []) is safe: the rewritten login spreads
    // prev.subjects and only appends from the initialSubjects array.
    // Passing [] means existing subjects are fully preserved.
    login(name.trim(), avatarColor, []);
    setSavedProfile(true);
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => setSavedProfile(false), 1500);
  }, [name, avatarColor, login]);

  // Export database as JSON
  const handleExportData = useCallback(async () => {
    const backup = {
      user,
      subjects,
      folders,
      files,
      notes,
      tasks,
      resources,
      focusLogs
    };

    const element = document.createElement("a");
    const fileBlob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const objectUrl = URL.createObjectURL(fileBlob);
    element.href = objectUrl;
    element.download = `monospace_backup_${new Date().toISOString().split("T")[0]}.json`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    // Revoke the object URL to free memory
    URL.revokeObjectURL(objectUrl);
  }, [user, subjects, folders, files, notes, tasks, resources, focusLogs]);

  // Import database from JSON
  const handleImportData = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileReader = new FileReader();
    const filesList = e.target.files;
    if (!filesList || filesList.length === 0) return;

    fileReader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        
        let stateData = null;
        let isWrapped = false;
        
        if (parsed.state && parsed.state.user) {
          stateData = parsed.state;
          isWrapped = true;
        } else if (parsed.user && parsed.subjects) {
          stateData = parsed;
        }

        if (stateData) {

          const payload = isWrapped ? parsed : { state: stateData, version: 0 };
          localStorage.setItem("monospace_db", JSON.stringify(payload));
          
          setImportedStatus("success");
          if (importTimerRef.current) clearTimeout(importTimerRef.current);
          importTimerRef.current = setTimeout(() => {
            setImportedStatus("none");
            window.location.reload(); // Reload to refresh contexts
          }, 1500);
        } else {
          setImportedStatus("error");
          if (importTimerRef.current) clearTimeout(importTimerRef.current);
          importTimerRef.current = setTimeout(() => setImportedStatus("none"), 2000);
        }
      } catch (err) {
        setImportedStatus("error");
        if (importTimerRef.current) clearTimeout(importTimerRef.current);
        importTimerRef.current = setTimeout(() => setImportedStatus("none"), 2000);
      }
    };
    fileReader.readAsText(filesList[0]);
  }, []);

  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteAccount = async () => {
    if (!user) return;
    const confirmDelete = confirm("Are you absolutely sure you want to permanently delete your account? This will wipe all cloud data and local data and cannot be undone.");
    if (!confirmDelete) return;

    setIsDeleting(true);

    try {
      const res = await fetch("/api/auth/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id })
      });

      if (!res.ok) {
        const err = await res.json();
        alert(`Failed to delete account: ${err.error}`);
        setIsDeleting(false);
        return;
      }

      // If successful, wipe local data and sign out
      resetDatabase();
      await logout();
      window.location.href = "/";
    } catch (err) {
      alert("An unexpected error occurred while deleting your account.");
      setIsDeleting(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    window.location.href = "/";
  };

  return (
    <AppLayout>
      <div className="max-w-2xl mx-auto space-y-8 animate-slide-up">
        {/* Header Block */}
        <div>
          <h1 className="text-xl font-bold font-display text-[var(--text-primary)]">Workspace Settings</h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Manage your user profile details, database backups, and data imports.
          </p>
        </div>

        {/* 1. Profile customization form */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-[var(--radius-lg)] p-6 space-y-4 shadow-xs">
          <div className="flex items-center space-x-2.5 pb-2 border-b border-[var(--border-light)]">
            <User className="w-4 h-4 text-cyan-500" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">User Profile</h2>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold text-[var(--text-muted)] uppercase mb-1">Your Name</label>
              <input
                type="text"
                className="w-full px-3 py-2 text-xs bg-[var(--bg-sidebar)] border border-[var(--border-light)] rounded-[var(--radius-md)] outline-hidden text-[var(--text-primary)] focus:border-cyan-500"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="block text-[10px] font-bold text-[var(--text-muted)] uppercase">Avatar color</label>
              <div className="flex items-center space-x-2">
                {colors.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setAvatarColor(color)}
                    className={`w-6 h-6 rounded-full border border-black/5 cursor-pointer transition-transform ${
                      avatarColor === color ? "scale-115 ring-2 ring-cyan-500/40" : ""
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              className={`flex items-center px-4 py-2 text-xs font-bold rounded-md shadow-xs transition-colors cursor-pointer ${
                savedProfile ? "bg-emerald-500 text-white" : "bg-cyan-500 hover:bg-cyan-600 text-white"
              }`}
            >
              {savedProfile ? (
                <>
                  <Check className="w-3.5 h-3.5 mr-1" />
                  <span>Profile Saved</span>
                </>
              ) : (
                <span>Save Changes</span>
              )}
            </button>
          </form>
        </div>

        {/* 2. Appearance */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-[var(--radius-lg)] p-6 space-y-4 shadow-xs">
          <div className="flex items-center space-x-2.5 pb-2 border-b border-[var(--border-light)]">
            <Palette className="w-4 h-4 text-cyan-500" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">Appearance</h2>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-[var(--text-primary)]">Theme Preference</p>
              <p className="text-[11px] text-[var(--text-muted)] mt-1">Switch between light and dark modes across the workspace.</p>
            </div>
            <div className="flex items-center bg-[var(--bg-sidebar)] p-1 rounded-lg border border-[var(--border-light)] self-start sm:self-auto">
              <button
                onClick={() => setTheme("light")}
                className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all ${user?.theme !== "dark" ? "bg-[var(--bg-surface)] shadow-xs text-[var(--text-primary)]" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"}`}
              >
                Light
              </button>
              <button
                onClick={() => setTheme("dark")}
                className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all ${user?.theme === "dark" ? "bg-[var(--bg-surface)] shadow-xs text-[var(--text-primary)]" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"}`}
              >
                Dark
              </button>
            </div>
          </div>
        </div>

        {/* 3. Database Backup & Restore */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-[var(--radius-lg)] p-6 space-y-4 shadow-xs">
          <div className="flex items-center space-x-2.5 pb-2 border-b border-[var(--border-light)]">
            <HardDrive className="w-4 h-4 text-cyan-500" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">Data Backup</h2>
          </div>

          <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
            Your notes, tasks, files list, and focus records are compiled into a JSON file so that you can import them on other machines or restore from disk backups.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              onClick={handleExportData}
              className="flex items-center space-x-1.5 px-4 py-2 text-xs font-semibold bg-[var(--bg-sidebar)] border border-[var(--border-light)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] rounded-md transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Workspace Data</span>
            </button>

            <label className="flex items-center space-x-1.5 px-4 py-2 text-xs font-semibold bg-[var(--bg-sidebar)] border border-[var(--border-light)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] rounded-md transition-colors cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Import Data</span>
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={handleImportData}
              />
            </label>
          </div>

          {importedStatus === "success" && (
            <p className="text-[10px] text-emerald-500 font-semibold animate-pulse">
              Workspace imported successfully. Reloading...
            </p>
          )}
          {importedStatus === "error" && (
            <p className="text-[10px] text-rose-500 font-semibold">
              Failed to import data. Please verify the JSON schema matches a valid Monospace database backup.
            </p>
          )}
        </div>

        {/* 3. Dangerous resetting area */}
        <div className="bg-[var(--bg-surface)] border border-rose-500/20 rounded-[var(--radius-lg)] p-6 space-y-4 shadow-xs">
          <div className="flex items-center space-x-2.5 pb-2 border-b border-rose-500/10">
            <ShieldAlert className="w-4 h-4 text-rose-500" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-rose-500">Danger Zone</h2>
          </div>

          <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
            Resetting your workspace will completely wipe all local notes, uploaded files, Pomodoro records, and tasks. Default seed variables will overwrite database states.
          </p>

          <button
            onClick={() => {
              if (confirm("Are you absolutely sure you want to reset your database? This action cannot be undone.")) {
                resetDatabase();
                window.location.href = "/";
              }
            }}
            className="flex items-center space-x-1.5 px-4 py-2 text-xs font-bold bg-rose-500/10 hover:bg-rose-500 text-rose-500 hover:text-white rounded-md transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reset Local Database</span>
          </button>
          
          <div className="pt-4 border-t border-rose-500/10 flex flex-col sm:flex-row gap-3">
            <button
              onClick={handleLogout}
              className="flex items-center justify-center space-x-1.5 px-4 py-2 text-xs font-bold bg-[var(--bg-sidebar)] border border-[var(--border-light)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] rounded-md transition-colors cursor-pointer w-full sm:w-auto"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Log Out</span>
            </button>

            <button
              onClick={handleDeleteAccount}
              disabled={isDeleting}
              className="flex items-center justify-center space-x-1.5 px-4 py-2 text-xs font-bold bg-rose-500 hover:bg-rose-600 text-white disabled:opacity-50 rounded-md transition-colors cursor-pointer w-full sm:w-auto"
            >
              <UserX className="w-3.5 h-3.5" />
              <span>{isDeleting ? "Deleting..." : "Permanently Delete Account"}</span>
            </button>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
