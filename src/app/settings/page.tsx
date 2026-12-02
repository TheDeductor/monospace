"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { set as idbSet } from "idb-keyval";
import { useDatabase, DB_STORAGE_KEY } from "@/context/DatabaseContext";
import {
  buildBackupPayload,
  clearBackupHandle,
  ensurePersistentStorage,
  getBackupHandle,
  hasWritePermission,
  isBackupSupported,
  lastBackupAt,
  pickBackupFile,
  readFileBlobs,
  restoreFileBlobs,
  storageStatus as readStorageStatus,
  writeBackup,
  type BackupState,
  type StorageStatus,
} from "@/lib/backup";
import { AppLayout } from "@/components/AppLayout";
import {
  User,
  Trash2,
  Download,
  Upload,
  Palette,
  ShieldAlert,
  Check,
  HardDrive,
  LogOut
} from "lucide-react";

/**
 * User Settings & Workspace Management
 * Provides:
 * - Profile customization (name, signature theme color)
 * - Theme selection (light paper tint vs deep space dark)
 * - Full JSON workspace export / backup and restore
 * - Account deletion (wipes both local IndexedDB/localStorage and Supabase Cloud)
 */
export default function SettingsPage() {
  const user = useDatabase(s => s.user);
  const setProfile = useDatabase(s => s.setProfile);
  const resetDatabase = useDatabase(s => s.resetDatabase);
  const logout = useDatabase(s => s.logout);
  const setTheme = useDatabase(s => s.setTheme);

  // Data-safety status (offline cache, persistent storage, automatic backup)
  const [swActive, setSwActive] = useState(false);
  const [storage, setStorage] = useState<StorageStatus>("unsupported");
  const [backupSupported, setBackupSupported] = useState(false);
  const [backupName, setBackupName] = useState<string | null>(null);
  const [lastBackup, setLastBackup] = useState<string | null>(null);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);

  // `null` means "untouched": fall back to the stored name, which is only
  // available after the store hydrates from IndexedDB.
  const [name, setName] = useState<string | null>(null);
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
    const nextName = (name ?? user?.name ?? "").trim();
    if (!nextName) return;
    setProfile(nextName, avatarColor, []);
    setSavedProfile(true);
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => setSavedProfile(false), 1500);
  }, [name, user?.name, avatarColor, setProfile]);

  const refreshDataSafety = useCallback(async () => {
    setStorage(await readStorageStatus());
    setBackupSupported(isBackupSupported());
    setBackupName((await getBackupHandle())?.name ?? null);
    setLastBackup(lastBackupAt());
  }, []);

  useEffect(() => {
    // Deferred so the effect body itself performs no state updates on mount.
    const id = setTimeout(() => {
      setSwActive(!!navigator.serviceWorker?.controller);
      void refreshDataSafety();
    }, 0);
    const poll = setInterval(() => setLastBackup(lastBackupAt()), 5000);
    return () => {
      clearTimeout(id);
      clearInterval(poll);
    };
  }, [refreshDataSafety]);

  const handleProtectStorage = useCallback(async () => {
    setStorage(await ensurePersistentStorage());
  }, []);

  const handleChooseBackup = useCallback(async () => {
    try {
      const handle = await pickBackupFile();
      if (!handle) return;
      setBackupMessage(`Automatic backups will be written to ${handle.name}.`);
      await refreshDataSafety();
    } catch {
      setBackupMessage("Couldn't create the backup file. Try again.");
    }
  }, [refreshDataSafety]);

  const handleBackupNow = useCallback(async () => {
    const handle = await getBackupHandle();
    if (!handle) return;
    if (!(await hasWritePermission(handle, true))) {
      setBackupMessage("Permission expired — choose the backup file again.");
      return;
    }
    setBackupMessage("Backing up…");
    const { blobs, omitted } = await readFileBlobs();
    await writeBackup(handle, buildBackupPayload(useDatabase.getState() as unknown as BackupState, blobs, omitted));
    setLastBackup(lastBackupAt());
    setBackupMessage(omitted ? "Backed up — files above 25 MB were skipped." : "Backed up.");
  }, []);

  const handleDisableBackup = useCallback(async () => {
    await clearBackupHandle();
    setBackupName(null);
    setBackupMessage("Automatic backups are off.");
  }, []);

  // Export database as JSON — same payload the automatic backup writes
  const handleExportData = useCallback(async () => {
    const { blobs, omitted } = await readFileBlobs();
    const backup = buildBackupPayload(
      useDatabase.getState() as unknown as BackupState,
      blobs,
      omitted
    );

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
  }, []);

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

          // Backups may carry uploaded file bytes as base64. Write those into
          // IndexedDB first, then persist only the file metadata.
          const incomingFiles = (payload.state.files ?? []) as Array<{ id: string; data?: string }>;
          if (incomingFiles.some((f) => f.data)) {
            await restoreFileBlobs(incomingFiles);
            payload.state.files = incomingFiles.map((file) => {
              const copy = { ...file };
              delete copy.data;
              return copy;
            });
          }

          // Zustand persist keeps the workspace in IndexedDB (see DatabaseContext),
          // so the backup must be written there — localStorage is never read.
          await idbSet(DB_STORAGE_KEY, JSON.stringify(payload));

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
      } catch {
        setImportedStatus("error");
        if (importTimerRef.current) clearTimeout(importTimerRef.current);
        importTimerRef.current = setTimeout(() => setImportedStatus("none"), 2000);
      }
    };
    fileReader.readAsText(filesList[0]);
  }, []);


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
            <User className="w-4 h-4 text-[var(--text-muted)]" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">User Profile</h2>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold text-[var(--text-muted)] uppercase mb-1">Your Name</label>
              <input
                type="text"
                className="w-full px-3 py-2 text-xs bg-[var(--bg-sidebar)] border border-[var(--border-light)] rounded-[var(--radius-md)] outline-hidden text-[var(--text-primary)] focus:border-[var(--text-primary)]"
                value={name ?? user?.name ?? ""}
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
                      avatarColor === color ? "scale-115 ring-2 ring-[var(--text-primary)]/30" : ""
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              className={`flex items-center px-4 py-2 text-xs font-bold rounded-md shadow-xs transition-colors cursor-pointer ${
                savedProfile ? "bg-emerald-500 text-white" : "bg-[var(--text-primary)] text-[var(--bg-primary)] hover:opacity-90"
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
            <Palette className="w-4 h-4 text-[var(--text-muted)]" />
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

        {/* 3. Data safety: offline cache, persistent storage, automatic backup */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-[var(--radius-lg)] p-6 space-y-5 shadow-xs">
          <div className="flex items-center space-x-2.5 pb-2 border-b border-[var(--border-light)]">
            <HardDrive className="w-4 h-4 text-[var(--text-muted)]" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">Data Safety</h2>
          </div>

          {/* Offline cache */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
            <div className="sm:pr-6">
              <p className="text-sm font-bold text-[var(--text-primary)]">Offline cache</p>
              <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-relaxed">
                The app shell is stored on this device, so an installed copy opens without a network
                connection. Your notes and files never leave this browser.
              </p>
            </div>
            <span
              className={`shrink-0 px-2 py-1 text-[10px] font-bold uppercase tracking-wide rounded-md ${
                swActive
                  ? "bg-emerald-500/10 text-emerald-500"
                  : "bg-[var(--bg-sidebar)] text-[var(--text-muted)]"
              }`}
            >
              {swActive ? "Active" : "Inactive"}
            </span>
          </div>

          {/* Persistent storage */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
            <div className="sm:pr-6">
              <p className="text-sm font-bold text-[var(--text-primary)]">Persistent storage</p>
              <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-relaxed">
                Asks the browser not to evict your workspace when the disk fills up. Clearing
                &ldquo;cookies and other site data&rdquo; still deletes it — clearing only the cache does not.
              </p>
            </div>
            {storage === "granted" ? (
              <span className="shrink-0 px-2 py-1 text-[10px] font-bold uppercase tracking-wide rounded-md bg-emerald-500/10 text-emerald-500">
                Granted
              </span>
            ) : (
              <button
                onClick={handleProtectStorage}
                disabled={storage === "unsupported"}
                className="shrink-0 px-3 py-1.5 text-[11px] font-semibold bg-[var(--bg-sidebar)] border border-[var(--border-light)] rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {storage === "unsupported" ? "Not supported" : "Protect storage"}
              </button>
            )}
          </div>

          {/* Automatic backup */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
            <div className="sm:pr-6">
              <p className="text-sm font-bold text-[var(--text-primary)]">Automatic backup</p>
              <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-relaxed">
                {backupName
                  ? `Every change is written to ${backupName}, including uploaded files. Point it at a synced folder (Dropbox, iCloud, OneDrive) and your data survives anything this browser does.`
                  : "Pick a file once and every change is written to it, including uploaded files. Point it at a synced folder and your data survives anything this browser does."}
              </p>
              {lastBackup && (
                <p className="text-[10px] text-[var(--text-muted)] mt-1">
                  Last backup: {new Date(lastBackup).toLocaleString()}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {backupName ? (
                <>
                  <button
                    onClick={handleBackupNow}
                    className="px-3 py-1.5 text-[11px] font-semibold bg-[var(--text-primary)] text-[var(--bg-primary)] rounded-md hover:opacity-90 transition-colors cursor-pointer"
                  >
                    Back up now
                  </button>
                  <button
                    onClick={handleDisableBackup}
                    className="px-3 py-1.5 text-[11px] font-semibold bg-[var(--bg-sidebar)] border border-[var(--border-light)] rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] transition-colors cursor-pointer"
                  >
                    Turn off
                  </button>
                </>
              ) : (
                <button
                  onClick={handleChooseBackup}
                  disabled={!backupSupported}
                  className="px-3 py-1.5 text-[11px] font-semibold bg-[var(--bg-sidebar)] border border-[var(--border-light)] rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {backupSupported ? "Choose backup file" : "Not supported here"}
                </button>
              )}
            </div>
          </div>

          {!backupSupported && (
            <p className="text-[10px] text-[var(--text-muted)] leading-relaxed">
              This browser can&apos;t write to a file directly (Chrome and Edge can). Use
              &ldquo;Export Workspace Data&rdquo; below to keep a backup by hand.
            </p>
          )}
          {backupMessage && (
            <p className="text-[10px] text-[var(--text-secondary)] font-semibold">{backupMessage}</p>
          )}
        </div>

        {/* 4. Database Backup & Restore */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-[var(--radius-lg)] p-6 space-y-4 shadow-xs">
          <div className="flex items-center space-x-2.5 pb-2 border-b border-[var(--border-light)]">
            <HardDrive className="w-4 h-4 text-[var(--text-muted)]" />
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

        {/* Danger Zone */}
        <div className="bg-[var(--bg-surface)] border border-rose-500/20 rounded-[var(--radius-lg)] p-6 space-y-4 shadow-xs">
          <div className="flex items-center space-x-2.5 pb-2 border-b border-rose-500/10">
            <ShieldAlert className="w-4 h-4 text-rose-500" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-rose-500">Danger Zone</h2>
          </div>

          <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
            Resetting your workspace will permanently wipe all local notes, files, tasks, and focus records. This cannot be undone.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              onClick={async () => {
                if (!confirm("Are you absolutely sure you want to reset your workspace? This action cannot be undone.")) return;
                // Wait for the stored file bytes to be deleted before reloading.
                await resetDatabase();
                window.location.href = "/dashboard";
              }}
              className="flex items-center space-x-1.5 px-4 py-2 text-xs font-bold bg-rose-500/10 hover:bg-rose-500 text-rose-500 hover:text-white rounded-md transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Reset Local Workspace</span>
            </button>

            <button
              onClick={() => {
                if (confirm("Log out of your profile? Your data will remain on this device, but you will need to set up your name and avatar again on next visit.")) {
                  logout();
                  window.location.href = "/";
                }
              }}
              className="flex items-center space-x-1.5 px-4 py-2 text-xs font-bold bg-[var(--bg-sidebar)] border border-[var(--border-light)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] rounded-md transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
