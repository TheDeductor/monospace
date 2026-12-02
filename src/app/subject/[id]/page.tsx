"use client";

import React, { useMemo, useState, useRef } from "react";
import { useDatabase } from "@/context/DatabaseContext";
import { AppLayout } from "@/components/AppLayout";
import { useParams, useRouter } from "next/navigation";
import { FullScreenNoteEditor } from "@/components/FullScreenNoteEditor";
import { CustomPdfViewer } from "@/components/CustomPdfViewer";
import { useFileUrl } from "@/hooks/useFileUrl";
import { 
  FileText, 
  FolderOpen, 
  Folder,
  Bookmark, 
  Plus, 
  ChevronRight, 
  UploadCloud, 
  Image as ImageIcon, 
  Video, 
  File as FileIconOutline, 
  FolderPlus, 
  Maximize, 
  Minimize, 
  Trash, 
  X 
} from "lucide-react";

/**
 * Subject Workspace Page
 * Central study hub for an individual subject.
 * Integrates:
 * - Nested hierarchical folder/file tree with instant client preview and drag-drop upload
 * - Markdown note cards with full-screen editor support
 * - Task list with completion toggling and status management
 * - Web resources and bookmark collection
 */
export default function SubjectWorkspacePage() {
  const { id } = useParams() as { id: string };
  const router = useRouter();

  const user = useDatabase(s => s.user);
  const subjects = useDatabase(s => s.subjects);
  const tasks = useDatabase(s => s.tasks);
  const notes = useDatabase(s => s.notes);
  const files = useDatabase(s => s.files);
  const resources = useDatabase(s => s.resources);
  
  const addTask = useDatabase(s => s.addTask);
  const updateTask = useDatabase(s => s.updateTask);
  const addNote = useDatabase(s => s.addNote);
  const deleteNote = useDatabase(s => s.deleteNote);
  const addFile = useDatabase(s => s.addFile);
  const updateFile = useDatabase(s => s.updateFile);
  const deleteFile = useDatabase(s => s.deleteFile);
  const addResource = useDatabase(s => s.addResource);
  const deleteResource = useDatabase(s => s.deleteResource);
  const folders = useDatabase(s => s.folders);
  const addFolder = useDatabase(s => s.addFolder);

  const reorderTasks = useDatabase(s => s.reorderTasks);

  const subject = useMemo(() => subjects.find(s => s.id === id), [subjects, id]);

  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newResourceUrl, setNewResourceUrl] = useState("");
  const [newResourceTitle, setNewResourceTitle] = useState("");
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  
  const [fullScreenNoteId, setFullScreenNoteId] = useState<string | null>(null);
  const [isAddingFolder, setIsAddingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [openFolderIds, setOpenFolderIds] = useState<Set<string>>(new Set());
  const newFolderInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Filtered data
  const subjectTasks = useMemo(() => tasks.filter(t => t.subjectId === id), [tasks, id]);
  const subjectNotes = useMemo(() => notes.filter(n => n.subjectId === id), [notes, id]);
  const subjectFiles = useMemo(() => files.filter(f => f.subjectId === id), [files, id]);
  const subjectFolders = useMemo(() => folders.filter(f => f.subjectId === id), [folders, id]);
  const subjectResources = useMemo(() => resources.filter(r => r.subjectId === id), [resources, id]);

  const incompleteTasks = useMemo(() => subjectTasks.filter(t => t.status !== "completed"), [subjectTasks]);

  // Drag and drop states
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const dragCounter = useRef(0);

  // File Viewer states
  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const activeFile = subjectFiles.find(f => f.id === activeFileId);
  const activeFileBlobUrl = useFileUrl(activeFile);

  if (!user) return null;
  
  if (!subject) {
    return (
      <AppLayout>
        <div className="flex flex-col items-center justify-center h-full text-[var(--text-muted)] space-y-4">
          <FolderOpen className="w-12 h-12" />
          <h2 className="text-xl font-display">Subject not found</h2>
          <button onClick={() => router.push("/dashboard")} className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline">
            Go back to Dashboard
          </button>
        </div>
      </AppLayout>
    );
  }

  const handleTaskToggle = (taskId: string, currentStatus: string) => {
    updateTask(taskId, { status: currentStatus === "completed" ? "todo" : "completed" });
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    addTask(newTaskTitle.trim(), "", "", "medium", "none", id);
    setNewTaskTitle("");
  };

  const handleAddResource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newResourceUrl.trim() || !newResourceTitle.trim()) return;
    addResource(newResourceTitle.trim(), newResourceUrl.trim(), "", "website", id);
    setNewResourceUrl("");
    setNewResourceTitle("");
  };


  const handleAddFolder = () => {
    setIsAddingFolder(true);
    setNewFolderName("");
    setTimeout(() => newFolderInputRef.current?.focus(), 0);
  };

  const handleFolderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newFolderName.trim()) {
      addFolder(newFolderName.trim(), null, id);
    }
    setIsAddingFolder(false);
    setNewFolderName("");
  };

  const fileTypeFromName = (fileName: string): "pdf" | "image" | "document" => {
    const ext = fileName.split(".").pop()?.toLowerCase();
    if (ext === "pdf") return "pdf";
    if (ext && ["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext)) return "image";
    return "document";
  };

  // Uploads every dropped/selected file; surfaces quota failures instead of
  // dropping them on the floor, and no longer silently ignores all but the first.
  const uploadFiles = async (files: FileList | File[], folderId: string | null) => {
    for (const file of Array.from(files)) {
      try {
        await addFile(file.name, file.size, fileTypeFromName(file.name), folderId, id, file);
      } catch {
        window.alert(
          `Could not save "${file.name}". This browser's storage may be full — remove some files and try again.`
        );
      }
    }
  };

  const toggleFolder = (folderId: string) => {
    setOpenFolderIds(prev => {
      const next = new Set(prev);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  };

  const renderSubjectTree = (parentId: string | null = null, depth = 0) => {
    const childrenFolders = subjectFolders.filter(f => f.parentId === parentId);
    const childrenFiles = subjectFiles.filter(f => f.folderId === parentId);

    return (
      <div className="flex flex-col">
        {childrenFolders.map(folder => {
          const isOpen = openFolderIds.has(folder.id);
          const FolderIcon = isOpen ? FolderOpen : Folder;
          return (
            <div key={folder.id}>
              <div 
                className="flex items-center py-1.5 cursor-pointer text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors group"
                style={{ paddingLeft: `${depth * 16 + 8}px` }}
                onClick={() => toggleFolder(folder.id)}
                onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const fileId = e.dataTransfer.getData("fileId");
                  if (fileId) {
                    updateFile(fileId, { folderId: folder.id });
                  } else if (e.dataTransfer.files?.length > 0) {
                    void uploadFiles(e.dataTransfer.files, folder.id);
                  }
                }}
              >
                <ChevronRight className={`w-3 h-3 mr-1.5 flex-shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-90' : ''}`} />
                <FolderIcon className="w-3.5 h-3.5 mr-2 flex-shrink-0" />
                <span className="truncate flex-1">{folder.name}</span>
              </div>
              {isOpen && renderSubjectTree(folder.id, depth + 1)}
            </div>
          );
        })}
        {childrenFiles.map(file => {
          let FileIcon = FileText;
          if (file.type === "image") FileIcon = ImageIcon;
          if (file.name.endsWith(".pptx") || file.name.endsWith(".ppt")) FileIcon = FileIconOutline;
          if (file.name.endsWith(".mp4") || file.name.endsWith(".webm")) FileIcon = Video;
          
          const isActive = file.id === activeFileId;
          
          return (
            <div 
              key={file.id} 
              draggable
              onDragStart={(e) => e.dataTransfer.setData("fileId", file.id)}
              onClick={() => setActiveFileId(file.id)}
              className={`flex items-center justify-between py-1.5 cursor-pointer text-[13px] transition-colors group ${
                isActive ? "bg-[var(--bg-active)] border-l-2 border-l-teal-500 text-[var(--text-primary)]" : "text-[var(--text-muted)] hover:text-[var(--text-primary)] border-l-2 border-l-transparent"
              }`}
              style={{ paddingLeft: `${depth * 16 + (isActive ? 20 : 22)}px`, paddingRight: '8px' }}
            >
              <div className="flex items-center overflow-hidden">
                <FileIcon className={`w-3.5 h-3.5 mr-2 flex-shrink-0 ${isActive ? "text-teal-500" : "text-[var(--text-muted)] group-hover:text-[var(--text-primary)]"}`} />
                <span className={`truncate ${isActive ? "font-medium" : "font-normal"}`}>{file.name}</span>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  if (window.confirm(`Delete "${file.name}"?`)) {
                    deleteFile(file.id);
                    if (activeFileId === file.id) setActiveFileId(null);
                  }
                }}
                className="opacity-0 group-hover:opacity-100 transition-opacity p-1 text-[var(--text-muted)] hover:text-red-500 flex-shrink-0"
              >
                <Trash className="w-3 h-3" />
              </button>
            </div>
          );
        })}
      </div>
    );
  };

  // Drag and drop for tasks

  const handleTaskDragStart = (e: React.DragEvent, taskId: string) => {
    setDraggedTaskId(taskId);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", taskId);
  };

  const handleTaskDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
  };

  const handleTaskDrop = (e: React.DragEvent, targetTaskId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!draggedTaskId || draggedTaskId === targetTaskId) return;

    reorderTasks(draggedTaskId, targetTaskId);
    setDraggedTaskId(null);
  };

  // File drag & drop over the whole page

  const handlePageDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.dataTransfer.types.includes("Files")) return;
    dragCounter.current += 1;
    setIsDraggingFile(true);
  };

  const handlePageDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Don't gate on dataTransfer.types here: it is frequently empty on dragleave,
    // which used to leave the "drop files" overlay stuck on screen.
    dragCounter.current = Math.max(0, dragCounter.current - 1);
    if (dragCounter.current === 0) {
      setIsDraggingFile(false);
    }
  };

  const handlePageDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.dataTransfer.types.includes("Files")) return;
    e.dataTransfer.dropEffect = "copy";
  };

  const handlePageDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.dataTransfer.types.includes("Files")) return;
    dragCounter.current = 0;
    setIsDraggingFile(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void uploadFiles(e.dataTransfer.files, null);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void uploadFiles(e.target.files, null);
    }
    // Reset the input value so the same file can be selected again if needed
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <AppLayout noPadding>
      <div 
        className="flex h-full animate-fade-in relative bg-[var(--bg-primary)]"
        onDragEnter={handlePageDragEnter}
        onDragOver={handlePageDragOver}
        onDragLeave={handlePageDragLeave}
        onDrop={handlePageDrop}
      >
        {isDraggingFile && (
          <div className="absolute inset-0 z-50 bg-[var(--text-primary)]/5 backdrop-blur-[2px] border-2 border-dashed border-[var(--text-primary)]/40 flex flex-col items-center justify-center pointer-events-none">
            <UploadCloud className="w-16 h-16 text-[var(--text-primary)] mb-4 animate-bounce opacity-60" />
            <span className="text-2xl font-bold text-[var(--text-primary)] opacity-70">Drop files to upload to {subject.name}</span>
          </div>
        )}

        {/* Left Column: File Tree */}
        <div className="w-[240px] shrink-0 border-r border-[var(--border-light)] bg-[var(--bg-primary)] flex flex-col">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-light)] shrink-0">
            <div className="flex items-center space-x-2 min-w-0">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: subject.color }} />
              <h1 className="font-semibold text-[13px] text-[var(--text-primary)] truncate">{subject.name}</h1>
            </div>
            <button onClick={handleAddFolder} className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors ml-2 shrink-0" title="New Folder">
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          </div>
          
          <div className="p-3 flex-1 overflow-y-auto">
            {/* Inline folder name input */}
            {isAddingFolder && (
              <form onSubmit={handleFolderSubmit} className="flex items-center mb-2 px-2">
                <FolderPlus className="w-3.5 h-3.5 mr-2 text-[var(--text-muted)] shrink-0" />
                <input
                  ref={newFolderInputRef}
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Folder name..."
                  className="flex-1 text-[13px] bg-[var(--bg-surface)] border border-[var(--border-light)] rounded px-2 py-1 outline-hidden focus:border-teal-400 text-[var(--text-primary)]"
                  onKeyDown={(e) => e.key === 'Escape' && setIsAddingFolder(false)}
                />
                <button type="button" onClick={() => setIsAddingFolder(false)} className="ml-1 p-0.5 text-[var(--text-muted)] hover:text-red-400">
                  <X className="w-3 h-3" />
                </button>
              </form>
            )}
            {renderSubjectTree(null, 0)}
            {subjectFiles.length === 0 && subjectFolders.length === 0 && !isAddingFolder && (
              <div className="text-center text-[11px] text-[var(--text-muted)] mt-8 px-4 leading-relaxed">
                Drag files here to upload,<br />or click the folder icon above
              </div>
            )}
          </div>
        </div>

        {/* Center Column: File Viewer */}
        <div className={`bg-[var(--bg-primary)] flex flex-col ${isFullscreen ? "fixed inset-0 z-[500] !w-screen !h-screen" : "flex-1 relative"}`}>
          {activeFile ? (
            <div className="absolute inset-0 flex flex-col group">
              {/* Hover Toolbar — hidden for PDFs (they have their own built-in toolbar) */}
              {!(activeFile.type === "pdf" || activeFile.name.endsWith(".pdf")) && (
                <div className="absolute top-0 left-0 right-0 h-11 opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-10 flex items-center justify-between px-4 bg-[var(--bg-surface)]/80 backdrop-blur-sm border-b border-[var(--border-light)]">
                  <span className="text-[11px] font-medium text-[var(--text-muted)] flex items-center truncate">
                    <FileText className="w-3.5 h-3.5 mr-1.5 text-[var(--text-muted)] shrink-0" />
                    <span className="truncate">{activeFile.name}</span>
                  </span>
                  <div className="flex items-center space-x-1 ml-2 shrink-0">
                    <div className="w-px h-3 bg-[var(--border-light)]" />
                    <button 
                      onClick={() => setIsFullscreen(!isFullscreen)} 
                      className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                      title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                    >
                      {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              )}

              {/* File Viewer */}
              <div className="absolute inset-0 overflow-hidden">
                {/* An empty src would re-request the page itself, so wait for the blob. */}
                {!activeFileBlobUrl ? (
                  <div className="w-full h-full flex items-center justify-center text-[13px] text-[var(--text-muted)]">
                    Loading file…
                  </div>
                ) : activeFile.type === "image" ? (
                  <div className="w-full h-full flex items-center justify-center bg-[var(--bg-surface)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={activeFileBlobUrl} alt={activeFile.name} className="max-w-full max-h-full object-contain" />
                  </div>
                ) : activeFile.name.endsWith(".mp4") || activeFile.name.endsWith(".webm") ? (
                  <video src={activeFileBlobUrl} controls className="w-full h-full object-contain bg-black" />
                ) : activeFile.type === "pdf" || activeFile.name.endsWith(".pdf") ? (
                  <CustomPdfViewer
                    file={activeFileBlobUrl}
                    fileId={activeFile.id}
                    fileName={activeFile.name}
                    onFullscreenToggle={() => setIsFullscreen(!isFullscreen)}
                    isFullscreen={isFullscreen}
                  />
                ) : (
                  <embed 
                    src={activeFileBlobUrl} 
                    className="w-full h-full border-none" 
                    title={activeFile.name} 
                  />
                )}
              </div>
            </div>
          ) : (
            <div 
              className="flex-1 flex flex-col items-center justify-center text-[var(--text-muted)] bg-[var(--bg-surface)] border-x border-[var(--border-light)] cursor-pointer select-none"
              onDoubleClick={() => fileInputRef.current?.click()}
              title="Double-click to select a file"
            >
              <FileText className="w-8 h-8 mb-3 opacity-30" />
              <span className="text-[13px]">Select a file to view it</span>
              <span className="text-[11px] mt-1 opacity-60">or drag &amp; drop files to upload</span>
              <span className="text-[10px] mt-2 font-medium text-[var(--text-muted)] opacity-80">(Double-click anywhere here to browse)</span>
              
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileSelect}
                className="hidden"
                accept=".pdf,image/*,.mp4,.webm,.ppt,.pptx,.doc,.docx"
              />
            </div>
          )}
        </div>

        {/* Right Column: Panel */}
        <div className="w-[320px] shrink-0 bg-[var(--bg-primary)] flex flex-col overflow-y-auto">
          <div className="p-4 border-b border-[var(--border-light)] flex justify-end shrink-0">
            <button 
              onClick={() => router.push(activeFileId ? `/subject/${id}/focus?fileId=${activeFileId}` : `/subject/${id}/focus`)}
              className="px-4 py-1.5 bg-black text-white rounded text-xs font-semibold hover:bg-gray-800 transition-colors shadow-xs"
            >
              Enter Focus Mode
            </button>
          </div>
          
          <div className="p-4 space-y-8">
            {/* Tasks */}
            <section className="space-y-3">
              <h2 className="text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)] font-semibold">
                Tasks
              </h2>
              {incompleteTasks.length > 0 ? (
                <div className="space-y-1">
                  {incompleteTasks.slice(0, 5).map((task) => (
                    <div 
                      key={task.id} 
                      draggable
                      onDragStart={(e) => handleTaskDragStart(e, task.id)}
                      onDragOver={handleTaskDragOver}
                      onDrop={(e) => handleTaskDrop(e, task.id)}
                      className="flex items-center group cursor-move py-1"
                    >
                      <input
                        type="checkbox"
                        checked={task.status === "completed"}
                        onChange={() => handleTaskToggle(task.id, task.status)}
                        className="w-3.5 h-3.5 rounded-sm border-[var(--border-light)] accent-black cursor-pointer flex-shrink-0"
                      />
                      <span className="ml-2 text-[13px] text-[var(--text-primary)] truncate">
                        {task.title}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[13px] text-[var(--text-muted)]">
                  No pending tasks.
                </div>
              )}
              
              <form onSubmit={handleAddTask} className="flex items-center pt-2">
                <button type="submit" className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors mr-2 p-1">
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <input 
                  type="text" 
                  placeholder="Add task..." 
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  className="flex-1 bg-transparent text-[13px] outline-hidden placeholder-[var(--text-muted)]"
                />
              </form>
            </section>

            {/* Notes */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)] font-semibold">
                  Notes
                </h2>
                <button 
                  onClick={() => {
                    const newNote = addNote("Untitled Note", "", null, id);
                    setFullScreenNoteId(newNote.id);
                  }}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors p-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              
              {subjectNotes.length > 0 ? (
                <div className="space-y-2">
                  {subjectNotes.map((note) => (
                    <div 
                      key={note.id}
                      className="p-3 bg-[var(--bg-surface)] border border-[var(--border-light)] border-l-2 border-l-teal-500 rounded-md cursor-pointer hover:shadow-xs transition-shadow relative group"
                      onClick={() => setFullScreenNoteId(note.id)}
                    >
                      <h3 className="text-[13px] font-semibold text-[var(--text-primary)] mb-0.5 pr-6 truncate">{note.title}</h3>
                      <p className="text-[11px] text-[var(--text-muted)] line-clamp-2">
                        {note.content || "Empty note. Click to start writing."}
                      </p>
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          if (window.confirm("Are you sure you want to delete this note?")) {
                            deleteNote(note.id);
                          }
                        }}
                        className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity p-1 text-[var(--text-muted)] hover:text-red-500"
                      >
                        <Trash className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[13px] text-[var(--text-muted)]">
                  No notes written yet.
                </div>
              )}
            </section>

            {/* Resources */}
            <section className="space-y-3">
              <h2 className="text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)] font-semibold">
                Resources
              </h2>
              {subjectResources.length > 0 ? (
                <div className="space-y-2">
                  {subjectResources.slice(0, 4).map(res => (
                    <div key={res.id} className="flex items-start group">
                      <Bookmark className="w-3.5 h-3.5 text-[var(--text-muted)] mt-0.5 shrink-0" />
                      <div className="ml-2 overflow-hidden flex-1">
                        <a href={res.url} target="_blank" rel="noreferrer" className="text-[13px] text-[var(--text-primary)] hover:underline truncate block">
                          {res.title}
                        </a>
                      </div>
                      <button
                        onClick={() => deleteResource(res.id)}
                        className="ml-2 opacity-0 group-hover:opacity-100 transition-opacity p-0.5 text-[var(--text-muted)] hover:text-red-500 shrink-0"
                        title="Delete link"
                      >
                        <Trash className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[13px] text-[var(--text-muted)]">
                  No saved links.
                </div>
              )}
              
              <form onSubmit={handleAddResource} className="flex flex-col space-y-2 pt-2">
                <div className="flex items-center">
                  <input 
                    type="text" 
                    placeholder="Resource name..." 
                    value={newResourceTitle}
                    onChange={(e) => setNewResourceTitle(e.target.value)}
                    className="flex-1 bg-transparent text-[13px] outline-hidden placeholder-[var(--text-muted)]"
                    required
                  />
                </div>
                <div className="flex items-center">
                  <button type="submit" className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors mr-2 p-1">
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <input 
                    type="url" 
                    placeholder="Paste URL..." 
                    value={newResourceUrl}
                    onChange={(e) => setNewResourceUrl(e.target.value)}
                    className="flex-1 bg-transparent text-[13px] outline-hidden placeholder-[var(--text-muted)]"
                    required
                  />
                </div>
              </form>
            </section>
          </div>
        </div>

      </div>
      <FullScreenNoteEditor noteId={fullScreenNoteId} onClose={() => setFullScreenNoteId(null)} />
    </AppLayout>
  );
}
