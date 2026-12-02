"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { StateStorage } from "zustand/middleware";
import { get as idbGet, set as idbSet, del as idbDel } from "idb-keyval";

// ---------------------------------------------------------------------------
// Stable local device ID – generated once, reused forever.
// Kept on all entity types so the schema is forward-compatible with opt-in
// cloud sync in a future version.
// ---------------------------------------------------------------------------
const getOrCreateDeviceId = (): string => {
  const KEY = "monospace_device_id";
  if (typeof window === "undefined") return "server";
  const existing = localStorage.getItem(KEY);
  if (existing) return existing;
  const id = crypto.randomUUID();
  localStorage.setItem(KEY, id);
  return id;
};

const generateId = () => crypto.randomUUID();

/**
 * Key under which the whole workspace payload is persisted (IndexedDB via
 * idb-keyval). Exported so backup/restore writes to the exact same place the
 * store reads from.
 */
export const DB_STORAGE_KEY = "monospace_db";

/**
 * Mirrors the theme into localStorage so the inline script in the root layout can
 * apply it before first paint (the store itself hydrates from IndexedDB too late).
 */
const THEME_HINT_KEY = "monospace_theme";

const applyTheme = (theme: "light" | "dark") => {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", theme);
  try {
    localStorage.setItem(THEME_HINT_KEY, theme);
  } catch {
    // Storage unavailable — the attribute is still applied for this session.
  }
};

/** Roll a recurring task's due date forward to its next occurrence. */
const advanceDate = (dateKey: string, recurrence: "daily" | "weekly") => {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + (recurrence === "daily" ? 1 : 7));
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${mm}-${dd}`;
};

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface User {
  id: string;
  name: string;
  avatarColor: string;
  theme: "light" | "dark";
  createdAt: string;
}

export interface Subject {
  id: string;
  userId: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface Folder {
  id: string;
  userId: string;
  name: string;
  parentId: string | null;
  subjectId: string | null;
  createdAt: string;
}

export interface FileEntry {
  id: string;
  userId: string;
  name: string;
  /** blob: URL (revoked on reload) or empty string – actual bytes live in IndexedDB keyed by id */
  url: string;
  size: number;
  type: "pdf" | "image" | "document" | "other";
  folderId: string | null;
  subjectId: string | null;
  isFavorite: boolean;
  lastOpenedAt: string;
  createdAt: string;
}

export interface Note {
  id: string;
  userId: string;
  title: string;
  content: string;
  folderId: string | null;
  subjectId: string | null;
  isFavorite: boolean;
  lastOpenedAt: string;
  createdAt: string;
}

export interface Task {
  id: string;
  userId: string;
  title: string;
  description: string;
  dueDate: string;
  priority: "low" | "medium" | "high" | "urgent";
  status: "todo" | "in-progress" | "completed";
  recurrence: "none" | "daily" | "weekly";
  subjectId: string | null;
  createdAt: string;
  subtasks: { id: string; title: string; completed: boolean }[];
}

export interface Resource {
  id: string;
  userId: string;
  title: string;
  url: string;
  description: string;
  type: "youtube" | "article" | "website" | "course" | "pdf";
  subjectId: string | null;
  isFavorite: boolean;
  status: "pinned" | "watched" | "to-review" | "none";
  createdAt: string;
}

export interface FocusLog {
  id: string;
  userId: string;
  subjectId: string | null;
  durationSeconds: number;
  createdAt: string;
}

export interface PlannerEvent {
  id: string;
  userId: string;
  title: string;
  description?: string;
  date: string;
  startTime: string;
  endTime: string;
  color: string;
  subjectId: string | null;
  taskId: string | null;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// State + Actions interfaces
// ---------------------------------------------------------------------------

interface DatabaseState {
  user: User | null;
  subjects: Subject[];
  folders: Folder[];
  files: FileEntry[];
  notes: Note[];
  tasks: Task[];
  resources: Resource[];
  focusLogs: FocusLog[];
  plannerEvents: PlannerEvent[];
  activeSubjectId: string | null;
}

interface DatabaseActions {
  /** Create or update the local user profile */
  setProfile: (name: string, avatarColor: string, initialSubjects?: string[]) => void;
  /** Change global UI theme */
  setTheme: (theme: "light" | "dark") => void;
  /** Set active subject filter */
  setActiveSubjectId: (id: string | null) => void;
  /** Wipe everything – used by Reset and first-run. Also deletes stored file bytes. */
  resetDatabase: () => Promise<void>;
  /** Clear the user profile so the FirstRunModal shows again on next visit. */
  logout: () => void;

  // Subject CRUD
  addSubject: (name: string, color: string) => Subject;
  deleteSubject: (id: string) => void;

  // Folder CRUD
  addFolder: (name: string, parentId: string | null, subjectId: string | null) => void;
  deleteFolder: (id: string) => void;

  // File CRUD (actual bytes stored separately in IndexedDB)
  addFile: (
    name: string,
    size: number,
    type: FileEntry["type"],
    folderId: string | null,
    subjectId: string | null,
    fileData: File | Blob
  ) => Promise<string>; // returns new file id
  updateFile: (id: string, updates: Partial<FileEntry>) => void;
  deleteFile: (id: string) => Promise<void>;
  toggleFavoriteFile: (id: string) => void;
  /** Retrieve the raw blob for a file from IndexedDB */
  getFileBlob: (id: string) => Promise<Blob | undefined>;

  // Note CRUD
  addNote: (title: string, content: string, folderId: string | null, subjectId: string | null) => Note;
  updateNote: (id: string, updates: Partial<Note>) => void;
  deleteNote: (id: string) => void;
  toggleFavoriteNote: (id: string) => void;

  // Task CRUD
  addTask: (
    title: string,
    description: string,
    dueDate: string,
    priority: Task["priority"],
    recurrence: Task["recurrence"],
    subjectId: string | null
  ) => Task;
  updateTask: (id: string, updates: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  reorderTasks: (taskId: string, targetTaskId: string) => void;

  // Resource CRUD
  addResource: (
    title: string,
    url: string,
    description: string,
    type: Resource["type"],
    subjectId: string | null
  ) => void;
  updateResource: (id: string, updates: Partial<Resource>) => void;
  deleteResource: (id: string) => void;

  // Focus Logs
  addFocusSeconds: (subjectId: string | null, seconds: number) => void;

  // Planner Events
  addPlannerEvent: (
    title: string,
    date: string,
    startTime: string,
    endTime: string,
    color: string,
    subjectId: string | null,
    taskId: string | null,
    description?: string
  ) => PlannerEvent;
  updatePlannerEvent: (id: string, updates: Partial<PlannerEvent>) => void;
  deletePlannerEvent: (id: string) => void;
}

// ---------------------------------------------------------------------------
// idb-keyval storage adapter for Zustand persist
// ---------------------------------------------------------------------------

const idbStateStorage: StateStorage = {
  getItem: async (key: string): Promise<string | null> => {
    const val = await idbGet<string>(key);
    return val ?? null;
  },
  setItem: async (key: string, value: string): Promise<void> => {
    await idbSet(key, value);
  },
  removeItem: async (key: string): Promise<void> => {
    await idbDel(key);
  },
};

const idbStorage = createJSONStorage<any>(() => idbStateStorage); // eslint-disable-line @typescript-eslint/no-explicit-any


// ---------------------------------------------------------------------------
// Empty / initial state
// ---------------------------------------------------------------------------
const EMPTY_STATE: DatabaseState = {
  user: null,
  subjects: [],
  folders: [],
  files: [],
  notes: [],
  tasks: [],
  resources: [],
  focusLogs: [],
  plannerEvents: [],
  activeSubjectId: null,
};

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------
export const useDatabase = create<DatabaseState & DatabaseActions>()(
  persist(
    (set, get) => ({
      ...EMPTY_STATE,

      setProfile: (name, avatarColor, initialSubjects = []) =>
        set((state) => {
          const userId = state.user?.id || getOrCreateDeviceId();
          const newSubjects = [...state.subjects];
          for (const subName of initialSubjects) {
            if (subName.trim()) {
              newSubjects.push({
                id: generateId(),
                userId,
                name: subName.trim(),
                color: ["#00c9c8", "#8b5cf6", "#ec4899", "#f59e0b", "#3b82f6", "#10b981"][
                  Math.floor(Math.random() * 6)
                ],
                createdAt: new Date().toISOString(),
              });
            }
          }
          return {
            user: {
              id: userId,
              name: name.trim() || state.user?.name || "Student",
              avatarColor,
              theme: state.user?.theme ?? "light",
              createdAt: state.user?.createdAt ?? new Date().toISOString(),
            },
            subjects: newSubjects,
          };
        }),

      /** Alias kept so existing callers (settings page) don't break */
      login: (name: string, avatarColor: string, initialSubjects: string[]) =>
        (get() as DatabaseActions & DatabaseState).setProfile(name, avatarColor, initialSubjects),

      setTheme: (theme) => {
        applyTheme(theme);
        set((state) => (state.user ? { user: { ...state.user, theme } } : {}));
      },

      setActiveSubjectId: (id) => set({ activeSubjectId: id }),

      resetDatabase: async () => {
        const storedFiles = get().files;
        set({ ...EMPTY_STATE });
        await Promise.all(
          storedFiles.map(async (file) => {
            if (file.url?.startsWith("blob:")) URL.revokeObjectURL(file.url);
            try {
              await idbDel(`file-blob-${file.id}`);
            } catch {
              // Best effort — a failed delete must not block the reset.
            }
          })
        );
      },

      /** Clear the user profile so the FirstRunModal shows again on next visit. */
      logout: () =>
        set((state) => ({ ...state, user: null })),

      // ----- Subjects -----
      addSubject: (name, color) => {
        const userId = get().user?.id || getOrCreateDeviceId();
        const subject: Subject = {
          id: generateId(),
          userId,
          name,
          color,
          createdAt: new Date().toISOString(),
        };
        set((state) => ({ subjects: [...state.subjects, subject] }));
        return subject;
      },

      deleteSubject: (id) =>
        set((state) => {
          const folderIds = new Set(
            state.folders.filter((f) => f.subjectId === id).map((f) => f.id)
          );
          const clearFolder = (folderId: string | null) =>
            folderId && folderIds.has(folderId) ? null : folderId;

          return {
            subjects: state.subjects.filter((s) => s.id !== id),
            // The subject's folders go with it; their contents survive at root.
            folders: state.folders.filter((f) => f.subjectId !== id),
            notes: state.notes.map((n) => {
              const folderId = clearFolder(n.folderId);
              if (n.subjectId !== id && folderId === n.folderId) return n;
              return { ...n, subjectId: n.subjectId === id ? null : n.subjectId, folderId };
            }),
            tasks: state.tasks.map((t) => (t.subjectId === id ? { ...t, subjectId: null } : t)),
            files: state.files.map((f) => {
              const folderId = clearFolder(f.folderId);
              if (f.subjectId !== id && folderId === f.folderId) return f;
              return { ...f, subjectId: f.subjectId === id ? null : f.subjectId, folderId };
            }),
            resources: state.resources.map((r) =>
              r.subjectId === id ? { ...r, subjectId: null } : r
            ),
            focusLogs: state.focusLogs.map((l) =>
              l.subjectId === id ? { ...l, subjectId: null } : l
            ),
            plannerEvents: state.plannerEvents.map((e) =>
              e.subjectId === id ? { ...e, subjectId: null } : e
            ),
            activeSubjectId: state.activeSubjectId === id ? null : state.activeSubjectId,
          };
        }),

      // ----- Folders -----
      addFolder: (name, parentId, subjectId) =>
        set((state) => ({
          folders: [
            ...state.folders,
            {
              id: generateId(),
              userId: state.user?.id || getOrCreateDeviceId(),
              name,
              parentId,
              subjectId,
              createdAt: new Date().toISOString(),
            },
          ],
        })),

      deleteFolder: (id) =>
        set((state) => {
          const idsToDelete = new Set<string>([id]);
          let changed = true;
          while (changed) {
            changed = false;
            for (const f of state.folders) {
              if (f.parentId && idsToDelete.has(f.parentId) && !idsToDelete.has(f.id)) {
                idsToDelete.add(f.id);
                changed = true;
              }
            }
          }
          return {
            folders: state.folders.filter((f) => !idsToDelete.has(f.id)),
            files: state.files.map((file) =>
              file.folderId && idsToDelete.has(file.folderId)
                ? { ...file, folderId: null }
                : file
            ),
            notes: state.notes.map((note) =>
              note.folderId && idsToDelete.has(note.folderId)
                ? { ...note, folderId: null }
                : note
            ),
          };
        }),

      // ----- Files -----
      addFile: async (name, size, type, folderId, subjectId, fileData) => {
        const id = generateId();
        const userId = get().user?.id || getOrCreateDeviceId();

        // Store bytes in IndexedDB (no size limit)
        await idbSet(`file-blob-${id}`, fileData);

        // Create an ephemeral blob URL for the current session
        const blobUrl = URL.createObjectURL(fileData);

        set((state) => ({
          files: [
            ...state.files,
            {
              id,
              userId,
              name,
              url: blobUrl,
              size,
              type,
              folderId,
              subjectId,
              isFavorite: false,
              lastOpenedAt: new Date().toISOString(),
              createdAt: new Date().toISOString(),
            },
          ],
        }));

        return id;
      },

      getFileBlob: async (id) => {
        return idbGet<Blob>(`file-blob-${id}`);
      },

      updateFile: (id, updates) =>
        set((state) => ({
          files: state.files.map((f) => (f.id === id ? { ...f, ...updates } : f)),
        })),

      deleteFile: async (id) => {
        const file = get().files.find((f) => f.id === id);
        // Revoke ephemeral blob URL if still alive
        if (file?.url?.startsWith("blob:")) URL.revokeObjectURL(file.url);
        // Remove bytes from IndexedDB
        await idbDel(`file-blob-${id}`);
        set((state) => ({ files: state.files.filter((f) => f.id !== id) }));
      },

      toggleFavoriteFile: (id) =>
        set((state) => ({
          files: state.files.map((f) => (f.id === id ? { ...f, isFavorite: !f.isFavorite } : f)),
        })),

      // ----- Notes -----
      addNote: (title, content, folderId, subjectId) => {
        let newNote!: Note;
        set((state) => {
          newNote = {
            id: generateId(),
            userId: state.user?.id || getOrCreateDeviceId(),
            title,
            content,
            folderId,
            subjectId,
            isFavorite: false,
            lastOpenedAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
          };
          return { notes: [newNote, ...state.notes] };
        });
        return newNote;
      },

      updateNote: (id, updates) =>
        set((state) => ({
          notes: state.notes.map((n) =>
            n.id === id ? { ...n, ...updates, lastOpenedAt: new Date().toISOString() } : n
          ),
        })),

      deleteNote: (id) =>
        set((state) => ({ notes: state.notes.filter((n) => n.id !== id) })),

      toggleFavoriteNote: (id) =>
        set((state) => ({
          notes: state.notes.map((n) =>
            n.id === id ? { ...n, isFavorite: !n.isFavorite } : n
          ),
        })),

      // ----- Tasks -----
      addTask: (title, description, dueDate, priority, recurrence, subjectId) => {
        let newTask!: Task;
        set((state) => {
          newTask = {
            id: generateId(),
            userId: state.user?.id || getOrCreateDeviceId(),
            title,
            description,
            dueDate,
            priority,
            status: "todo",
            recurrence,
            subjectId,
            subtasks: [],
            createdAt: new Date().toISOString(),
          };
          return { tasks: [newTask, ...state.tasks] };
        });
        return newTask;
      },

      updateTask: (id, updates) =>
        set((state) => ({
          tasks: state.tasks.map((t) => {
            if (t.id !== id) return t;
            const next = { ...t, ...updates };
            // A recurring task never stays done: completing it rolls the due date
            // forward and reopens it.
            if (updates.status === "completed" && next.recurrence !== "none" && next.dueDate) {
              next.dueDate = advanceDate(next.dueDate, next.recurrence);
              next.status = "todo";
            }
            return next;
          }),
        })),

      deleteTask: (id) =>
        set((state) => ({ tasks: state.tasks.filter((t) => t.id !== id) })),

      reorderTasks: (taskId, targetTaskId) =>
        set((state) => {
          const oldIndex = state.tasks.findIndex((t) => t.id === taskId);
          const newIndex = state.tasks.findIndex((t) => t.id === targetTaskId);
          if (oldIndex === -1 || newIndex === -1) return state;
          // This array is global: reordering across subjects would reshuffle the
          // other subject's list too, so keep drag-reorder within one subject.
          if (state.tasks[oldIndex].subjectId !== state.tasks[newIndex].subjectId) return state;
          const newTasks = [...state.tasks];
          const [moved] = newTasks.splice(oldIndex, 1);
          newTasks.splice(newIndex, 0, moved);
          return { tasks: newTasks };
        }),

      // ----- Resources -----
      addResource: (title, url, description, type, subjectId) =>
        set((state) => ({
          resources: [
            {
              id: generateId(),
              userId: state.user?.id || getOrCreateDeviceId(),
              title,
              url,
              description,
              type,
              subjectId,
              isFavorite: false,
              status: "none",
              createdAt: new Date().toISOString(),
            },
            ...state.resources,
          ],
        })),

      updateResource: (id, updates) =>
        set((state) => ({
          resources: state.resources.map((r) => (r.id === id ? { ...r, ...updates } : r)),
        })),

      deleteResource: (id) =>
        set((state) => ({ resources: state.resources.filter((r) => r.id !== id) })),

      // ----- Focus Logs -----
      addFocusSeconds: (subjectId, seconds) =>
        set((state) => ({
          focusLogs: [
            ...state.focusLogs,
            {
              id: generateId(),
              userId: state.user?.id || getOrCreateDeviceId(),
              subjectId,
              durationSeconds: seconds,
              createdAt: new Date().toISOString(),
            },
          ],
        })),

      // ----- Planner Events -----
      addPlannerEvent: (title, date, startTime, endTime, color, subjectId, taskId, description) => {
        let newEvent!: PlannerEvent;
        set((state) => {
          newEvent = {
            id: generateId(),
            userId: state.user?.id || getOrCreateDeviceId(),
            title,
            description: description || "",
            date,
            startTime,
            endTime,
            color,
            subjectId,
            taskId,
            createdAt: new Date().toISOString(),
          };
          return { plannerEvents: [...state.plannerEvents, newEvent] };
        });
        return newEvent;
      },

      updatePlannerEvent: (id, updates) =>
        set((state) => ({
          plannerEvents: state.plannerEvents.map((e) =>
            e.id === id ? { ...e, ...updates } : e
          ),
        })),

      deletePlannerEvent: (id) =>
        set((state) => ({
          plannerEvents: state.plannerEvents.filter((e) => e.id !== id),
        })),
    }),
    {
      name: DB_STORAGE_KEY,
      storage: idbStorage,
      partialize: (state) => ({
        user: state.user,
        subjects: state.subjects,
        folders: state.folders,
        // Don't persist ephemeral blob: URLs — getFileBlob() regenerates them
        files: state.files.map((f) => ({ ...f, url: "" })),
        notes: state.notes,
        tasks: state.tasks,
        resources: state.resources,
        focusLogs: state.focusLogs,
        plannerEvents: state.plannerEvents,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          if (state.files && Array.isArray(state.files)) {
            state.files = state.files.map((f) =>
              f.url?.startsWith("blob:") ? { ...f, url: "" } : f
            );
          }
          applyTheme(state.user?.theme ?? "light");
        }
      },
    }
  )
);
