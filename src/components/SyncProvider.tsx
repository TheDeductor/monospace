"use client";

import { useEffect, useRef, useState } from "react";
import { useDatabase } from "@/context/DatabaseContext";

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const user = useDatabase((s) => s.user);
  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "synced" | "error">("idle");
  
  const lastSyncedHashRef = useRef<string | null>(null);
  const syncTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // Subscribe to Zustand store changes
    const unsubscribe = useDatabase.subscribe((state) => {
      // Don't sync if not logged in
      if (!state.isAuthLoaded || !state.user) return;
      
      const payload = {
        subjects: state.subjects,
        folders: state.folders,
        // CRITICAL FIX: Exclude files that are currently uploading to avoid syncing incomplete records
        files: state.files.filter(f => !f.isUploading),
        notes: state.notes,
        tasks: state.tasks,
        resources: state.resources,
        focusLogs: state.focusLogs,
        plannerEvents: state.plannerEvents,
      };

      const currentHash = JSON.stringify(payload);

      // CRITICAL FIX: Deep compare data. If the syncable data hasn't changed, ignore the event.
      // This prevents UI state changes (like activeSubjectId) from triggering a network request.
      if (currentHash === lastSyncedHashRef.current) {
        return;
      }

      // Debounce sync for 2 seconds after the last change
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
      setSyncStatus("syncing");
      
      syncTimeoutRef.current = setTimeout(async () => {
        try {
          const res = await fetch("/api/sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: currentHash, // use the exact stringified payload
          });
          
          if (res.ok) {
            // Only update the last synced hash if the server accepted it
            lastSyncedHashRef.current = currentHash;
            setSyncStatus("synced");
            setTimeout(() => setSyncStatus("idle"), 3000);
          } else {
            setSyncStatus("error");
          }
        } catch (error) {
          console.error("Failed to sync", error);
          setSyncStatus("error");
        }
      }, 2000);
    });

    return () => {
      unsubscribe();
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    };
  }, []);

  return (
    <>
      {children}
      {/* Optional: A tiny global UI indicator for sync status */}
      {user && syncStatus !== "idle" && (
        <div className="fixed bottom-4 right-4 bg-[var(--bg-surface)] border border-[var(--border-light)] text-[11px] px-3 py-1.5 rounded-full shadow-lg z-50 flex items-center space-x-2 animate-fade-in text-[var(--text-primary)]">
          {syncStatus === "syncing" && (
            <>
              <div className="w-2 h-2 bg-cyan-500 rounded-full animate-pulse" />
              <span>Syncing...</span>
            </>
          )}
          {syncStatus === "synced" && (
            <>
              <div className="w-2 h-2 bg-green-500 rounded-full" />
              <span>Cloud Synced</span>
            </>
          )}
          {syncStatus === "error" && (
            <>
              <div className="w-2 h-2 bg-red-500 rounded-full" />
              <span>Offline (Changes saved locally)</span>
            </>
          )}
        </div>
      )}
    </>
  );
}
