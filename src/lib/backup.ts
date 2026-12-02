/**
 * Workspace backups.
 *
 * Two things live here:
 *  1. The backup payload shared by the manual export and the automatic writer,
 *     so both produce the same file. Uploaded file bytes are read out of
 *     IndexedDB and inlined as base64 (capped, see MAX_BACKUP_BLOB_BYTES).
 *  2. The File System Access handle used for automatic backups. The handle is
 *     kept in IndexedDB because it is a structured-cloneable object, not JSON.
 */

import { get as idbGet, set as idbSet, del as idbDel, keys as idbKeys } from "idb-keyval";

export const BACKUP_HANDLE_KEY = "monospace_backup_handle";
export const BACKUP_META_KEY = "monospace_backup_last";

/** Raw bytes of uploaded files above this size are left out of a backup. */
const MAX_BACKUP_BLOB_BYTES = 25 * 1024 * 1024;

export type BackupState = {
  user: unknown;
  subjects: unknown[];
  folders: unknown[];
  files: Array<{ id: string; url?: string } & Record<string, unknown>>;
  notes: unknown[];
  tasks: unknown[];
  resources: unknown[];
  focusLogs: unknown[];
  plannerEvents: unknown[];
};

export type BackupPayload = ReturnType<typeof buildBackupPayload>;

const BLOB_PREFIX = "file-blob-";

function blobKey(fileId: string) {
  return `${BLOB_PREFIX}${fileId}`;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Decode a data URL without fetch(): `fetch("data:…")` is governed by the
 * page's connect-src CSP, which only allows 'self', so restoring file bytes
 * through fetch silently failed in production.
 */
export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const match = /^data:([^;,]+)?(;base64)?,([\s\S]*)$/.exec(dataUrl);
  if (!match) throw new Error("Unsupported backup file encoding");

  const mime = match[1] || "application/octet-stream";
  const isBase64 = Boolean(match[2]);
  const body = match[3];

  if (!isBase64) return new Blob([decodeURIComponent(body)], { type: mime });

  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/**
 * Read every stored file's bytes as a data URL.
 * `omitted` is true when the library is too large to inline, so callers can
 * warn instead of silently producing an incomplete backup.
 */
export async function readFileBlobs(): Promise<{ blobs: Record<string, string>; omitted: boolean }> {
  const blobs: Record<string, string> = {};
  if (typeof indexedDB === "undefined") return { blobs, omitted: false };

  const allKeys = await idbKeys();
  let total = 0;
  let omitted = false;

  for (const key of allKeys) {
    if (typeof key !== "string" || !key.startsWith(BLOB_PREFIX)) continue;
    const blob = await idbGet<Blob>(key);
    if (!blob || typeof blob.size !== "number") continue;
    if (total + blob.size > MAX_BACKUP_BLOB_BYTES) {
      omitted = true;
      continue;
    }
    total += blob.size;
    blobs[key.slice(BLOB_PREFIX.length)] = await blobToDataUrl(blob);
  }

  return { blobs, omitted };
}

/**
 * Write the stored bytes for every file in a backup that carries them.
 * Files whose bytes were omitted keep their metadata and simply resolve to
 * nothing when opened — better than refusing the whole import.
 */
export async function restoreFileBlobs(files: Array<{ id?: string; data?: string }>): Promise<void> {
  for (const file of files) {
    if (!file || !file.id || !file.data) continue;
    try {
      await idbSet(blobKey(file.id), await dataUrlToBlob(file.data));
    } catch {
      /* a corrupt entry must not block the rest of the restore */
    }
  }
}

export function buildBackupPayload(state: BackupState, blobs: Record<string, string> = {}, blobsOmitted = false) {
  return {
    app: "monospace",
    version: 1,
    exportedAt: new Date().toISOString(),
    // blob: URLs only live for one session — the bytes travel in `data` instead.
    files: state.files.map((file) => {
      const next: Record<string, unknown> = { ...file, url: "" };
      if (blobs[file.id]) next.data = blobs[file.id];
      return next;
    }),
    user: state.user,
    subjects: state.subjects,
    folders: state.folders,
    notes: state.notes,
    tasks: state.tasks,
    resources: state.resources,
    focusLogs: state.focusLogs,
    plannerEvents: state.plannerEvents,
    blobsOmitted,
  };
}

export function backupFileName(date = new Date()) {
  return `monospace_backup_${date.toISOString().split("T")[0]}.json`;
}

// ---------------------------------------------------------------------------
// File System Access (automatic backups)
// ---------------------------------------------------------------------------

export type BackupFileHandle = {
  kind?: string;
  name: string;
  queryPermission?: (descriptor: { mode: "readwrite" }) => Promise<PermissionState>;
  requestPermission?: (descriptor: { mode: "readwrite" }) => Promise<PermissionState>;
  createWritable: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }>;
};

type SaveFilePickerWindow = Window & {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<BackupFileHandle>;
};

export function isBackupSupported(): boolean {
  return typeof window !== "undefined" && typeof (window as SaveFilePickerWindow).showSaveFilePicker === "function";
}

/** Must be called from a click: the browser requires a user gesture. */
export async function pickBackupFile(): Promise<BackupFileHandle | null> {
  if (!isBackupSupported()) return null;
  const handle = await (window as SaveFilePickerWindow).showSaveFilePicker!({
    suggestedName: backupFileName(),
    types: [{ description: "Monospace backup", accept: { "application/json": [".json"] } }],
  });
  await idbSet(BACKUP_HANDLE_KEY, handle);
  return handle;
}

export async function getBackupHandle(): Promise<BackupFileHandle | null> {
  if (typeof indexedDB === "undefined") return null;
  try {
    return ((await idbGet(BACKUP_HANDLE_KEY)) as BackupFileHandle | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function clearBackupHandle(): Promise<void> {
  await idbDel(BACKUP_HANDLE_KEY);
}

export async function hasWritePermission(handle: BackupFileHandle, request = false): Promise<boolean> {
  const descriptor = { mode: "readwrite" as const };
  // Browsers without the query API (or test doubles) are treated as granted.
  if (!handle.queryPermission || !handle.requestPermission) return true;
  try {
    if ((await handle.queryPermission(descriptor)) === "granted") return true;
    if (!request) return false;
    return (await handle.requestPermission(descriptor)) === "granted";
  } catch {
    return false;
  }
}

export async function writeBackup(handle: BackupFileHandle, payload: unknown): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(JSON.stringify(payload, null, 2));
  await writable.close();
  try {
    localStorage.setItem(BACKUP_META_KEY, new Date().toISOString());
  } catch {
    /* storage may be blocked; the backup itself already succeeded */
  }
}

export function lastBackupAt(): string | null {
  try {
    return localStorage.getItem(BACKUP_META_KEY);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Storage durability
// ---------------------------------------------------------------------------

export type StorageStatus = "unsupported" | "granted" | "denied";

/**
 * Ask the browser not to evict this origin's data when the disk gets full.
 * Installed PWAs are usually granted automatically.
 */
export async function ensurePersistentStorage(): Promise<StorageStatus> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return "unsupported";
  try {
    if (await navigator.storage.persisted()) return "granted";
    return (await navigator.storage.persist()) ? "granted" : "denied";
  } catch {
    return "denied";
  }
}

export async function storageStatus(): Promise<StorageStatus> {
  if (typeof navigator === "undefined" || !navigator.storage?.persisted) return "unsupported";
  try {
    return (await navigator.storage.persisted()) ? "granted" : "denied";
  } catch {
    return "denied";
  }
}
