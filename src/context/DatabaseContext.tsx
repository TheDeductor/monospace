"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { createClient } from "@/utils/supabase/client";

export interface User {
  id: string;
  name: string;
  email?: string;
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
  url: string;
  size: number;
  type: "pdf" | "image" | "document" | "other";
  folderId: string | null;
  subjectId: string | null;
  isFavorite: boolean;
  lastOpenedAt: string;
  createdAt: string;
  isUploading?: boolean;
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
  date: string;
  startTime: string;
  endTime: string;
  color: string;
  subjectId: string | null;
  taskId: string | null;
  createdAt: string;
}

interface DatabaseState {
  user: User | null;
  isAuthLoaded: boolean;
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
  setUserSession: (sessionUser: any | null) => void;
  initializeAuthListener: () => void;
  login: (name: string, avatarColor: string, initialSubjects: string[]) => void;
  logout: () => void;
  setTheme: (theme: "light" | "dark") => void;
  setActiveSubjectId: (id: string | null) => void;
  
  // Subject CRUD
  addSubject: (name: string, color: string) => void;
  deleteSubject: (id: string) => void;

  // Folder CRUD
  addFolder: (name: string, parentId: string | null, subjectId: string | null) => void;
  deleteFolder: (id: string) => void;

  // File CRUD
  addFile: (name: string, size: number, type: FileEntry["type"], folderId: string | null, subjectId: string | null, fileData: File | Blob) => Promise<void>;
  updateFile: (id: string, updates: Partial<FileEntry>) => void;
  deleteFile: (id: string) => Promise<void>;
  toggleFavoriteFile: (id: string) => void;

  // Note CRUD
  addNote: (title: string, content: string, folderId: string | null, subjectId: string | null) => Note;
  updateNote: (id: string, updates: Partial<Note>) => void;
  deleteNote: (id: string) => void;
  toggleFavoriteNote: (id: string) => void;

  // Task CRUD
  addTask: (title: string, description: string, dueDate: string, priority: Task["priority"], recurrence: Task["recurrence"], subjectId: string | null) => Task;
  updateTask: (id: string, updates: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  reorderTasks: (taskId: string, targetTaskId: string) => void;

  // Resource CRUD
  addResource: (title: string, url: string, description: string, type: Resource["type"], subjectId: string | null) => void;
  updateResource: (id: string, updates: Partial<Resource>) => void;
  deleteResource: (id: string) => void;

  // Focus Logs
  addFocusSeconds: (subjectId: string | null, seconds: number) => void;

  // Planner Events
  addPlannerEvent: (title: string, date: string, startTime: string, endTime: string, color: string, subjectId: string | null, taskId: string | null) => PlannerEvent;
  updatePlannerEvent: (id: string, updates: Partial<PlannerEvent>) => void;
  deletePlannerEvent: (id: string) => void;
  
  // Clear Database
  resetDatabase: () => void;
  
  // Cloud Restore
  restoreFromCloud: (data: any) => void;
}

const EMPTY_STATE: DatabaseState = {
  user: null,
  isAuthLoaded: false,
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

const generateId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

// Track in-flight uploads so they can be cancelled if the file is deleted mid-upload.
// Maps file ID → { blobUrl, cancelled }
const activeUploads = new Map<string, { blobUrl: string; cancelled: boolean }>();

export const useDatabase = create<DatabaseState & DatabaseActions>()(
  persist(
    (set, get) => ({
      ...EMPTY_STATE,

      setUserSession: (sessionUser) => set((state) => {
        if (!sessionUser) {
          return { ...EMPTY_STATE, isAuthLoaded: true };
        }
        
        // If it's a new user id, we start fresh (as requested)
        if (state.user && state.user.id !== sessionUser.id) {
          return {
            ...EMPTY_STATE,
            isAuthLoaded: true,
            user: {
              id: sessionUser.id,
              name: sessionUser.user_metadata?.name || sessionUser.email?.split("@")[0] || "User",
              email: sessionUser.email,
              avatarColor: sessionUser.user_metadata?.avatar_color || "#00c9c8",
              theme: "light",
              createdAt: sessionUser.created_at,
            }
          };
        }

        return {
          user: {
            id: sessionUser.id,
            name: sessionUser.user_metadata?.name || state.user?.name || sessionUser.email?.split("@")[0] || "User",
            email: sessionUser.email,
            avatarColor: sessionUser.user_metadata?.avatar_color || state.user?.avatarColor || "#00c9c8",
            theme: state.user?.theme || "light",
            createdAt: sessionUser.created_at || state.user?.createdAt || new Date().toISOString(),
          },
          isAuthLoaded: true,
        };
      }),

      initializeAuthListener: () => {
        const supabase = createClient();
        
        const fetchAndRestore = async (user: any) => {
           if (user) {
             try {
               const res = await fetch("/api/sync");
               if (res.ok) {
                 const data = await res.json();
                 // If local state is empty, or we want to force restore
                 const currentState = useDatabase.getState();
                 if (currentState.subjects.length === 0 && currentState.notes.length === 0 && currentState.tasks.length === 0) {
                   useDatabase.getState().restoreFromCloud(data);
                 }
               }
             } catch(err) { console.error(err); }
           }
        };

        // Get initial session
        supabase.auth.getSession().then(({ data: { session } }) => {
          if (session?.user) {
            useDatabase.getState().setUserSession(session.user);
            fetchAndRestore(session.user);
          } else {
            useDatabase.getState().setUserSession(null);
          }
        });

        // Listen for changes
        supabase.auth.onAuthStateChange((_event, session) => {
          useDatabase.getState().setUserSession(session?.user || null);
          if (session?.user) {
            fetchAndRestore(session.user);
          }
        });
      },

      login: (name, avatarColor, initialSubjects) => set((state) => {
        // This is now used mostly to scaffold initial subjects after signup
        const userId = state.user?.id || generateId("usr");
        const newSubjectsList = [...state.subjects];
        initialSubjects.forEach((subName) => {
          if (subName.trim()) {
            newSubjectsList.push({
              id: generateId("sub"),
              userId,
              name: subName.trim(),
              color: ["#00c9c8", "#8b5cf6", "#ec4899", "#f59e0b", "#3b82f6"][Math.floor(Math.random() * 5)],
              createdAt: new Date().toISOString(),
            });
          }
        });

        return {
          user: state.user ? { ...state.user, name, avatarColor } : {
            id: userId,
            name,
            avatarColor,
            theme: "light",
            createdAt: new Date().toISOString(),
          },
          subjects: newSubjectsList,
        };
      }),

      logout: async () => {
        const supabase = createClient();
        await supabase.auth.signOut();
        set({ ...EMPTY_STATE, isAuthLoaded: true });
      },

      setTheme: (theme) => {
        if (typeof document !== "undefined") {
          document.documentElement.setAttribute("data-theme", theme);
        }
        set((state) => {
          if (!state.user) return {};
          return { user: { ...state.user, theme } };
        });
      },

      setActiveSubjectId: (id) => set({ activeSubjectId: id }),

      addSubject: (name, color) => set((state) => ({
        subjects: [...state.subjects, {
          id: generateId("sub"),
          userId: state.user?.id || "unknown",
          name,
          color,
          createdAt: new Date().toISOString(),
        }]
      })),

      deleteSubject: (id) => set((state) => ({
        subjects: state.subjects.filter(s => s.id !== id),
        notes: state.notes.map(n => (n.subjectId === id ? { ...n, subjectId: null } : n)),
        tasks: state.tasks.map(t => (t.subjectId === id ? { ...t, subjectId: null } : t)),
        files: state.files.map(f => (f.subjectId === id ? { ...f, subjectId: null } : f)),
        resources: state.resources.map(r => (r.subjectId === id ? { ...r, subjectId: null } : r)),
        activeSubjectId: state.activeSubjectId === id ? null : state.activeSubjectId,
      })),

      addFolder: (name, parentId, subjectId) => set((state) => ({
        folders: [...state.folders, {
          id: generateId("fold"),
          userId: state.user?.id || "unknown",
          name,
          parentId,
          subjectId,
          createdAt: new Date().toISOString(),
        }]
      })),

      deleteFolder: (id) => set((state) => {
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
          folders: state.folders.filter(f => !idsToDelete.has(f.id)),
          files: state.files.map(file => (file.folderId && idsToDelete.has(file.folderId) ? { ...file, folderId: null } : file)),
          notes: state.notes.map(note => (note.folderId && idsToDelete.has(note.folderId) ? { ...note, folderId: null } : note)),
        };
      }),

      addFile: async (name, size, type, folderId, subjectId, fileData) => {
        const id = generateId("file");
        const state = get();
        const userId = state.user?.id || "unknown";

        const sanitizedName = encodeURIComponent(name.replace(/[^a-zA-Z0-9.-]/g, "_"));

        // Create a local blob URL immediately so the file is viewable right away
        // without waiting for the cloud upload to complete.
        const localBlobUrl = (fileData instanceof File || fileData instanceof Blob)
          ? URL.createObjectURL(fileData)
          : "";

        // Register this upload so deleteFile can cancel it if needed
        const uploadEntry = { blobUrl: localBlobUrl, cancelled: false };
        activeUploads.set(id, uploadEntry);

        set((state) => ({
          files: [...state.files, {
            id,
            userId,
            name,
            url: localBlobUrl,   // viewable instantly
            size,
            type,
            folderId,
            subjectId,
            isFavorite: false,
            lastOpenedAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
            isUploading: true,   // still uploading in background
          }]
        }));

        // Background upload — does NOT block the UI
        if (fileData instanceof File || fileData instanceof Blob) {
          const supabase = createClient();
          const filePath = `${userId}/${id}-${sanitizedName}`;
          
          const { data, error } = await supabase.storage
            .from('monospace-files')
            .upload(filePath, fileData, { upsert: true });

          // If the file was deleted while we were uploading, clean up and bail
          if (uploadEntry.cancelled) {
            activeUploads.delete(id);
            // If the upload succeeded anyway, remove the orphaned cloud file
            if (data) {
              supabase.storage.from('monospace-files').remove([filePath]).catch(() => {});
            }
            return;
          }

          if (error) {
            console.error("Upload failed", error);
            if (localBlobUrl) URL.revokeObjectURL(localBlobUrl);
            set((state) => ({ files: state.files.filter(f => f.id !== id) }));
          } else if (data) {
            const { data: publicUrlData } = supabase.storage
              .from('monospace-files')
              .getPublicUrl(filePath);

            // Swap the local blob URL with the real cloud URL
            if (localBlobUrl) URL.revokeObjectURL(localBlobUrl);
            set((state) => ({
              files: state.files.map(f =>
                f.id === id
                  ? { ...f, url: publicUrlData.publicUrl, isUploading: false }
                  : f
              )
            }));
          }

          activeUploads.delete(id);
        }
      },

      updateFile: (id, updates) => set((state) => ({
        files: state.files.map(f => f.id === id ? { ...f, ...updates } : f)
      })),

      deleteFile: async (id) => {
        const state = get();
        const fileToDelete = state.files.find(f => f.id === id);

        // Cancel any in-progress upload for this file
        const uploadEntry = activeUploads.get(id);
        if (uploadEntry) {
          uploadEntry.cancelled = true;
          if (uploadEntry.blobUrl) URL.revokeObjectURL(uploadEntry.blobUrl);
          activeUploads.delete(id);
        }
        
        set((state) => ({
          files: state.files.filter(f => f.id !== id)
        }));

        // Only try to delete from cloud if the URL is a real cloud URL (not a blob:)
        if (fileToDelete?.url && !fileToDelete.url.startsWith('blob:')) {
          const supabase = createClient();
          try {
            const urlObj = new URL(fileToDelete.url);
            const pathParts = urlObj.pathname.split('/monospace-files/');
            if (pathParts.length > 1) {
              const filePath = pathParts[1];
              await supabase.storage.from('monospace-files').remove([filePath]);
            }
          } catch(e) {
            console.error("Invalid URL format for delete", e);
          }
        }
      },

      toggleFavoriteFile: (id) => set((state) => ({
        files: state.files.map(f => (f.id === id ? { ...f, isFavorite: !f.isFavorite } : f)),
      })),

      addNote: (title, content, folderId, subjectId) => {
        let newNote: Note;
        set((state) => {
          newNote = {
            id: generateId("note"),
            userId: state.user?.id || "unknown",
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
        return newNote!;
      },

      updateNote: (id, updates) => set((state) => ({
        notes: state.notes.map(n => (n.id === id ? { ...n, ...updates, lastOpenedAt: new Date().toISOString() } : n)),
      })),

      deleteNote: (id) => set((state) => ({
        notes: state.notes.filter(n => n.id !== id)
      })),

      toggleFavoriteNote: (id) => set((state) => ({
        notes: state.notes.map(n => (n.id === id ? { ...n, isFavorite: !n.isFavorite } : n)),
      })),

      addTask: (title, description, dueDate, priority, recurrence, subjectId) => {
        let newTask: Task;
        set((state) => {
          newTask = {
            id: generateId("task"),
            userId: state.user?.id || "unknown",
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
        return newTask!;
      },

      updateTask: (id, updates) => set((state) => ({
        tasks: state.tasks.map(t => (t.id === id ? { ...t, ...updates } : t)),
      })),

      deleteTask: (id) => set((state) => ({
        tasks: state.tasks.filter(t => t.id !== id)
      })),

      reorderTasks: (taskId, targetTaskId) => set((state) => {
        const oldIndex = state.tasks.findIndex(t => t.id === taskId);
        const newIndex = state.tasks.findIndex(t => t.id === targetTaskId);
        if (oldIndex === -1 || newIndex === -1) return state;
        
        const newTasks = [...state.tasks];
        const [movedTask] = newTasks.splice(oldIndex, 1);
        newTasks.splice(newIndex, 0, movedTask);
        return { tasks: newTasks };
      }),

      addResource: (title, url, description, type, subjectId) => set((state) => ({
        resources: [{
          id: generateId("res"),
          userId: state.user?.id || "unknown",
          title,
          url,
          description,
          type,
          subjectId,
          isFavorite: false,
          status: "none",
          createdAt: new Date().toISOString(),
        }, ...state.resources]
      })),

      updateResource: (id, updates) => set((state) => ({
        resources: state.resources.map(r => (r.id === id ? { ...r, ...updates } : r)),
      })),

      deleteResource: (id) => set((state) => ({
        resources: state.resources.filter(r => r.id !== id)
      })),

      addFocusSeconds: (subjectId, seconds) => set((state) => ({
        focusLogs: [...state.focusLogs, {
          id: generateId("focus"),
          userId: state.user?.id || "unknown",
          subjectId,
          durationSeconds: seconds,
          createdAt: new Date().toISOString(),
        }]
      })),

      addPlannerEvent: (title, date, startTime, endTime, color, subjectId, taskId) => {
        let newEvent: PlannerEvent;
        set((state) => {
          newEvent = {
            id: generateId("evt"),
            userId: state.user?.id || "unknown",
            title,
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
        return newEvent!;
      },

      updatePlannerEvent: (id, updates) => set((state) => ({
        plannerEvents: state.plannerEvents.map(e => e.id === id ? { ...e, ...updates } : e),
      })),

      deletePlannerEvent: (id) => set((state) => ({
        plannerEvents: state.plannerEvents.filter(e => e.id !== id),
      })),

      resetDatabase: () => set({ ...EMPTY_STATE }),

      restoreFromCloud: (data) => set((state) => {
        if (!data || (!data.subjects?.length && !data.notes?.length && !data.tasks?.length)) return {};
        return {
          subjects: data.subjects || [],
          folders: data.folders || [],
          files: data.files || [],
          notes: data.notes || [],
          tasks: data.tasks || [],
          resources: data.resources || [],
          focusLogs: data.focusLogs || [],
          plannerEvents: data.plannerEvents || [],
        };
      }),
    }),
    {
      name: "monospace_db",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        user: state.user,
        subjects: state.subjects,
        folders: state.folders,
        // Never persist files with blob: URLs — they die on page refresh
        files: state.files.filter(f => !f.isUploading),
        notes: state.notes,
        tasks: state.tasks,
        resources: state.resources,
        focusLogs: state.focusLogs,
        plannerEvents: state.plannerEvents,
      }),
      onRehydrateStorage: () => (state) => {
        if (state && typeof document !== "undefined") {
          const theme = state.user?.theme || "light";
          document.documentElement.setAttribute("data-theme", theme);
          // Safety net: strip any zombie uploading files that somehow survived
          if (state.files?.some(f => f.isUploading || f.url?.startsWith('blob:'))) {
            state.files = state.files.filter(f => !f.isUploading && !f.url?.startsWith('blob:'));
          }
        }
      }
    }
  )
);
