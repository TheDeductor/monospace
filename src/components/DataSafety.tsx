"use client";

import { useCallback, useEffect, useRef } from "react";
import { useDatabase } from "@/context/DatabaseContext";
import {
  buildBackupPayload,
  ensurePersistentStorage,
  getBackupHandle,
  hasWritePermission,
  readFileBlobs,
  writeBackup,
  type BackupFileHandle,
  type BackupState,
} from "@/lib/backup";

/** Edits are usually bursty; wait for a pause before touching the disk. */
export const BACKUP_DEBOUNCE_MS = 2500;

/** Serialise writes so two rapid backups can never interleave. */
let writeChain: Promise<void> = Promise.resolve();

/**
 * Mounted once inside the app shell. Two jobs:
 *  - ask the browser to make storage persistent (so a full disk cannot evict it)
 *  - mirror the workspace to the user's chosen backup file after edits
 *
 * It renders nothing; the controls live in Settings.
 */
export function DataSafety() {
  const handleRef = useRef<BackupFileHandle | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const runBackup = useCallback(async () => {
    const handle = handleRef.current;
    if (!handle) return;
    if (!(await hasWritePermission(handle))) return;
    const state = useDatabase.getState() as unknown as BackupState;
    const { blobs, omitted } = await readFileBlobs();
    await writeBackup(handle, buildBackupPayload(state, blobs, omitted));
  }, []);

  // Ask for persistent storage once per session.
  useEffect(() => {
    void ensurePersistentStorage();
  }, []);

  // Pick up a backup file chosen in an earlier session.
  useEffect(() => {
    let cancelled = false;
    void getBackupHandle().then((handle) => {
      if (!cancelled) handleRef.current = handle;
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * Subscribed exactly once on purpose. Depending on the current `user` (or any
   * other piece of state) would re-run this effect on every change, and its
   * cleanup clears the pending debounce timer — which silently cancelled the
   * backup for exactly the edits that changed your profile or theme.
   */
  useEffect(() => {
    const unsubscribe = useDatabase.subscribe((state, previous) => {
      if (!state.user) return;

      const changed =
        state.subjects !== previous.subjects ||
        state.folders !== previous.folders ||
        state.files !== previous.files ||
        state.notes !== previous.notes ||
        state.tasks !== previous.tasks ||
        state.resources !== previous.resources ||
        state.focusLogs !== previous.focusLogs ||
        state.plannerEvents !== previous.plannerEvents ||
        state.user !== previous.user;
      if (!changed || !handleRef.current) return;

      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        writeChain = writeChain.then(() => runBackup()).catch(() => {
          /* a failed write (permission revoked, disk full) is surfaced in Settings */
        });
      }, BACKUP_DEBOUNCE_MS);
    });

    return () => {
      unsubscribe();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [runBackup]);

  return null;
}
