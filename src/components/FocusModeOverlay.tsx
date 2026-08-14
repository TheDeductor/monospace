"use client";

import React, { useState, useEffect, useRef } from "react";
import { useDatabase } from "@/context/DatabaseContext";
import { 
  X, Play, Pause, Menu, Maximize,
  FileText, Image as ImageIcon, Video, File as FileIconOutline, Folder as FolderIcon,
  FolderOpen, ChevronUp, ChevronDown, Plus, ExternalLink, Bookmark
} from "lucide-react";
import { FullScreenNoteEditor } from "@/components/FullScreenNoteEditor";

interface FocusModeOverlayProps {
  subjectId: string | null;
  isOpen: boolean;
  onClose: () => void;
  initialFileId?: string | null;
}

export const FocusModeOverlay: React.FC<FocusModeOverlayProps> = ({ subjectId, isOpen, onClose, initialFileId }) => {
  const user = useDatabase(s => s.user);
  const subjects = useDatabase(s => s.subjects);
  const folders = useDatabase(s => s.folders);
  const files = useDatabase(s => s.files);
  const tasks = useDatabase(s => s.tasks);
  const notes = useDatabase(s => s.notes);
  const resources = useDatabase(s => s.resources);
  const addTask = useDatabase(s => s.addTask);
  const updateTask = useDatabase(s => s.updateTask);
  const addNote = useDatabase(s => s.addNote);
  const addResource = useDatabase(s => s.addResource);
  const updateResource = useDatabase(s => s.updateResource);
  const addFocusSeconds = useDatabase(s => s.addFocusSeconds);
  const addFile = useDatabase(s => s.addFile);

  const subject = subjects.find(s => s.id === subjectId);
  const subjectFolders = folders.filter(f => f.subjectId === subjectId);
  const subjectFiles = files.filter(f => f.subjectId === subjectId);
  
  const subjectTasks = tasks.filter(t => t.subjectId === subjectId);
  const incompleteTasks = subjectTasks.filter(t => t.status !== "completed");
  const subjectNotes = notes.filter(n => n.subjectId === subjectId);
  const pinnedNote = subjectNotes.find(n => n.isFavorite) || subjectNotes[0];
  const subjectResources = resources.filter(r => r.subjectId === subjectId);

  // Phase 1 Layout states
  const [isFileTreeOpen, setIsFileTreeOpen] = useState(true);
  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Phase 2 states
  const [isTodosOpen, setIsTodosOpen] = useState(true);
  const [isNotesOpen, setIsNotesOpen] = useState(false);
  const [isResourcesOpen, setIsResourcesOpen] = useState(false);
  
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newResourceUrl, setNewResourceUrl] = useState("");
  const [newResourceTitle, setNewResourceTitle] = useState("");
  const [fullScreenNoteId, setFullScreenNoteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      const ext = file.name.split('.').pop()?.toLowerCase();
      const type = (ext === 'pdf') ? 'pdf' : (ext && ['png', 'jpg', 'jpeg', 'gif'].includes(ext)) ? 'image' : 'document';
      
      addFile(file.name, file.size, type, null, subjectId, file);
    }
    // Reset the input value so the same file can be selected again if needed
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    addTask(newTaskTitle.trim(), "", "", "medium", "none", subjectId);
    setNewTaskTitle("");
  };

  const handleAddResource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newResourceUrl.trim()) return;
    addResource(newResourceTitle.trim() || "New Resource", newResourceUrl.trim(), "", "website", subjectId);
    setNewResourceUrl("");
    setNewResourceTitle("");
  };

  // Keyboard Shortcuts
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setIsFileTreeOpen(prev => !prev);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setIsTodosOpen(false);
        setIsNotesOpen(false);
        setIsResourcesOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, activeFileId, onClose, subjectFiles]);

  useEffect(() => {
    if (isOpen) {
      // Auto-open requested file, or first file if any
      if (initialFileId) {
        setActiveFileId(initialFileId);
      } else if (!activeFileId && subjectFiles.length > 0) {
        setActiveFileId(subjectFiles[0].id);
      }
    }
  }, [isOpen, subjectId]);

  const activeFile = subjectFiles.find(f => f.id === activeFileId);

  if (!isOpen || !subject) return null;

  // File Tree Recursive Render
  const renderTree = (parentId: string | null = null, depth = 0) => {
    const childrenFolders = subjectFolders.filter(f => f.parentId === parentId);
    const childrenFiles = subjectFiles.filter(f => f.folderId === parentId);

    return (
      <div className="flex flex-col">
        {childrenFolders.map(folder => (
          <div key={folder.id}>
            <div 
              className="flex items-center px-3 py-1.5 hover:bg-[var(--bg-active)] cursor-pointer text-[13px] font-medium text-[var(--text-secondary)]"
              style={{ paddingLeft: `${depth * 12 + 12}px` }}
            >
              <FolderOpen className="w-4 h-4 mr-2 text-indigo-400 opacity-80" />
              <span className="truncate">{folder.name}</span>
            </div>
            {renderTree(folder.id, depth + 1)}
          </div>
        ))}
        {childrenFiles.map(file => {
          const isActive = file.id === activeFileId;
          let FileIcon = FileText;
          let iconColor = "text-blue-500";
          if (file.type === "image") { FileIcon = ImageIcon; iconColor = "text-emerald-500"; }
          if (file.name.endsWith(".pptx") || file.name.endsWith(".ppt")) { FileIcon = FileIconOutline; iconColor = "text-orange-500"; }
          if (file.name.endsWith(".mp4") || file.name.endsWith(".webm")) { FileIcon = Video; iconColor = "text-purple-500"; }
          
          return (
            <div 
              key={file.id} 
              onClick={() => setActiveFileId(file.id)}
              className={`flex items-center py-1.5 cursor-pointer text-[13px] border-l-2 transition-colors ${
                isActive ? "bg-cyan-50/50 border-cyan-500 text-[var(--text-primary)] font-semibold" : "border-transparent hover:bg-[var(--bg-active)] text-[var(--text-secondary)]"
              }`}
              style={{ paddingLeft: `${depth * 12 + 10}px`, paddingRight: '12px' }}
            >
              <FileIcon className={`w-3.5 h-3.5 mr-2 ${iconColor} flex-shrink-0`} />
              <span className="truncate">{file.name}</span>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[200] bg-[var(--bg-primary)] animate-slide-up flex flex-col overflow-hidden">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 h-12 border-b border-[var(--border-light)] bg-[var(--bg-surface)] z-10 shrink-0 shadow-xs">
        <div className="flex items-center space-x-3 text-sm font-semibold text-[var(--text-primary)]">
          <button 
            onClick={() => setIsFileTreeOpen(!isFileTreeOpen)}
            className="p-1.5 rounded-md hover:bg-[var(--bg-active)] text-[var(--text-secondary)] transition-colors"
            title="Toggle File Tree (Ctrl+B)"
          >
            <Menu className="w-4 h-4" />
          </button>
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: subject.color }} />
          <span>{subject.name} &mdash; File Viewer</span>
        </div>

        <div className="flex items-center space-x-2">
          <button 
            onClick={onClose}
            className="flex items-center space-x-1 px-3 py-1.5 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] transition-colors text-xs font-semibold"
          >
            <span>Exit</span>
            <X className="w-4 h-4 ml-1" />
          </button>
        </div>
      </div>

      {/* Main Split View */}
      <div className="flex flex-1 overflow-hidden relative">
        
        {/* Left Edge: File Tree */}
        <div 
          className={`shrink-0 h-full border-r border-[var(--border-light)] bg-[var(--bg-primary)] overflow-y-auto transition-all duration-200 ease-in-out ${
            isFileTreeOpen ? "w-[240px] opacity-100" : "w-0 opacity-0 overflow-hidden border-r-0"
          }`}
        >
          <div className="py-3 w-[240px]">
            <div className="text-[10px] uppercase font-bold tracking-wider text-gray-400 mb-2 px-4 flex justify-between items-center">
              <span>Explorer</span>
              <span className="text-[9px] bg-gray-100 text-gray-500 px-1.5 rounded-sm">{subjectFiles.length} files</span>
            </div>
            {renderTree(null, 0)}
            {subjectFiles.length === 0 && (
              <div className="px-4 py-8 text-xs text-gray-400 text-center border-t border-dashed mt-4 border-gray-200 mx-4">
                No files in vault.<br/>Drag files into the workspace to upload.
              </div>
            )}
          </div>
        </div>

        {/* Center: File Viewer (60%) */}
        <div className={`flex-[6] bg-[var(--bg-primary)] relative flex flex-col ${isFullscreen ? "fixed inset-0 z-[500] !flex-none" : ""}`}>
          {activeFile ? (
            <div className="absolute inset-0 flex flex-col group">
              {/* Distraction Free Toolbar (shows on hover) */}
              <div className="absolute top-0 left-0 right-0 h-12 bg-black/60 backdrop-blur-md text-white opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-10 flex items-center justify-between px-4">
                <span className="text-sm font-medium truncate flex items-center">
                  <FileText className="w-4 h-4 mr-2 text-gray-300" />
                  {activeFile.name}
                </span>
              </div>

              {/* Native Viewer Embed */}
              <div className="flex-1 w-full h-full overflow-hidden flex items-center justify-center relative">
                {/* Non-blocking upload progress badge */}
                {activeFile.isUploading && (
                  <div className="absolute top-3 right-3 z-20 flex items-center space-x-2 bg-[var(--bg-surface)]/90 backdrop-blur-sm border border-[var(--border-light)] rounded-full px-3 py-1.5 shadow-sm">
                    <div className="w-3 h-3 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">Syncing to cloud...</span>
                  </div>
                )}
                {activeFile.type === "image" ? (
                  <img src={activeFile.url} alt={activeFile.name} className="max-w-full max-h-full object-contain shadow-2xl bg-[var(--bg-surface)]" />
                ) : activeFile.name.endsWith(".mp4") || activeFile.name.endsWith(".webm") ? (
                  <video src={activeFile.url} controls className="w-full h-full object-contain bg-black" />
                ) : (
                  <embed src={activeFile.url} type={activeFile.name.endsWith(".pdf") ? "application/pdf" : undefined} className="w-full h-full border-none bg-[var(--bg-surface)]" title={activeFile.name} />
                )}
              </div>
            </div>
          ) : (
            <div 
              className="flex-1 flex flex-col items-center justify-center text-gray-400 cursor-pointer select-none"
              onDoubleClick={() => fileInputRef.current?.click()}
              title="Double-click to select a file"
            >
              <FileIconOutline className="w-16 h-16 mb-4 opacity-20" />
              <p className="text-sm">Select a file from the explorer to start reading.</p>
              <span className="text-[10px] mt-2 font-medium text-cyan-500 opacity-80">(Or double-click anywhere here to upload)</span>
              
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

        {/* Right Panel (40%) */}
        <div className="flex-[4] border-l border-[var(--border-light)] bg-[var(--bg-surface)] overflow-y-auto flex flex-col shadow-[-4px_0_15px_-5px_rgba(0,0,0,0.05)] z-20">
          <div className="p-6 space-y-4">
            
            {/* Section: TODO LIST */}
            <div className="border border-[var(--border-light)] rounded-xl bg-[var(--bg-surface)] overflow-hidden">
              <button 
                onClick={() => setIsTodosOpen(!isTodosOpen)}
                className="w-full flex items-center justify-between p-3 bg-[var(--bg-sidebar)] hover:bg-[var(--bg-active)] transition-colors"
              >
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Todo List</h3>
                {isTodosOpen ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
              </button>
              
              {isTodosOpen && (
                <div className="p-3 space-y-1">
                  {incompleteTasks.slice(0, 5).map(task => (
                    <div key={task.id} className="flex items-center p-2 hover:bg-[var(--bg-active)] rounded-lg group">
                      <input
                        type="checkbox"
                        checked={task.status === "completed"}
                        onChange={() => updateTask(task.id, { status: "completed" })}
                        className="w-4 h-4 rounded-sm border-gray-300 text-cyan-500 focus:ring-cyan-500 cursor-pointer"
                      />
                      <span className="ml-3 text-sm text-[var(--text-primary)] font-medium truncate">{task.title}</span>
                    </div>
                  ))}
                  {incompleteTasks.length === 0 && (
                    <div className="p-3 text-center text-xs text-gray-400">No tasks pending!</div>
                  )}
                  <form onSubmit={handleAddTask} className="flex items-center mt-2 px-2 py-1 bg-[var(--bg-sidebar)] rounded-md">
                    <Plus className="w-3.5 h-3.5 text-gray-400 mr-2" />
                    <input 
                      type="text" 
                      placeholder="Add task..." 
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      className="flex-1 bg-transparent text-sm outline-hidden py-1 placeholder-gray-400"
                    />
                  </form>
                </div>
              )}
            </div>

            {/* Section: NOTES */}
            <div className="border border-[var(--border-light)] rounded-xl bg-[var(--bg-surface)] overflow-hidden">
              <button 
                onClick={() => setIsNotesOpen(!isNotesOpen)}
                className="w-full flex items-center justify-between p-3 bg-[var(--bg-sidebar)] hover:bg-[var(--bg-active)] transition-colors"
              >
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Notes</h3>
                <div className="flex items-center">
                  <span onClick={(e) => { e.stopPropagation(); setFullScreenNoteId(addNote("Untitled Note", "", null, subjectId).id); }} className="text-cyan-500 hover:text-cyan-600 text-[11px] font-bold mr-3 flex items-center"><Plus className="w-3 h-3 mr-0.5" /> New</span>
                  {isNotesOpen ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                </div>
              </button>
              
              {isNotesOpen && (
                <div className="p-3 space-y-3">
                  {pinnedNote ? (
                    <div className="p-4 bg-[var(--bg-sidebar)] rounded-lg border border-[var(--border-light)]">
                      <div className="flex justify-between items-start mb-2">
                        <h4 className="font-bold text-[13px] text-[var(--text-primary)]">{pinnedNote.title}</h4>
                        <button onClick={() => setFullScreenNoteId(pinnedNote.id)} className="text-[10px] text-cyan-500 hover:underline font-semibold flex items-center">
                          Expand <Maximize className="w-3 h-3 ml-1" />
                        </button>
                      </div>
                      <p className="text-[13px] text-gray-500 leading-[1.5] line-clamp-6">
                        {pinnedNote.content || "Empty note. Click expand to start writing."}
                      </p>
                    </div>
                  ) : (
                    <div className="p-3 text-center text-xs text-gray-400">No notes yet.</div>
                  )}
                  <div className="space-y-1">
                    {subjectNotes.filter(n => n.id !== pinnedNote?.id).slice(0, 3).map(note => (
                      <div key={note.id} onClick={() => setFullScreenNoteId(note.id)} className="flex items-center p-2 hover:bg-[var(--bg-active)] rounded-lg cursor-pointer">
                        <FileText className="w-3.5 h-3.5 text-gray-400 mr-2" />
                        <span className="text-xs text-[var(--text-secondary)] font-medium truncate">{note.title}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Section: RESOURCES */}
            <div className="border border-[var(--border-light)] rounded-xl bg-[var(--bg-surface)] overflow-hidden">
              <button 
                onClick={() => setIsResourcesOpen(!isResourcesOpen)}
                className="w-full flex items-center justify-between p-3 bg-[var(--bg-sidebar)] hover:bg-[var(--bg-active)] transition-colors"
              >
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Resources</h3>
                {isResourcesOpen ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
              </button>
              
              {isResourcesOpen && (
                <div className="p-3 space-y-2">
                  {subjectResources.map(res => (
                    <div key={res.id} className="p-2.5 bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-lg group hover:-translate-y-0.5 transition-transform cursor-pointer shadow-xs flex items-center justify-between">
                      <div className="flex items-center space-x-3 overflow-hidden" onClick={() => window.open(res.url, "_blank")}>
                        <Bookmark className="w-4 h-4 text-rose-400 flex-shrink-0" />
                        <div className="overflow-hidden">
                          <input 
                            type="text" 
                            value={res.title} 
                            onChange={(e) => updateResource(res.id, { title: e.target.value })}
                            onClick={(e) => e.stopPropagation()}
                            className="text-[13px] font-semibold text-[var(--text-primary)] w-full bg-transparent outline-hidden truncate cursor-text"
                          />
                          <p className="text-[10px] text-cyan-500 truncate mt-0.5">{new URL(res.url).hostname}</p>
                        </div>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-gray-300 group-hover:text-cyan-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                  ))}
                  <form onSubmit={handleAddResource} className="flex flex-col space-y-2 mt-2 p-3 bg-[var(--bg-sidebar)] rounded-lg">
                    <input 
                      type="url" placeholder="Paste URL..." required
                      value={newResourceUrl} onChange={(e) => setNewResourceUrl(e.target.value)}
                      className="text-xs bg-[var(--bg-surface)] border border-[var(--border-light)] rounded p-1.5 outline-hidden"
                    />
                    <div className="flex space-x-2">
                      <input 
                        type="text" placeholder="Custom Title" required
                        value={newResourceTitle} onChange={(e) => setNewResourceTitle(e.target.value)}
                        className="flex-1 text-xs bg-[var(--bg-surface)] border border-[var(--border-light)] rounded p-1.5 outline-hidden"
                      />
                      <button type="submit" className="bg-black text-white px-3 text-xs font-bold rounded hover:bg-gray-800">Add</button>
                    </div>
                  </form>
                </div>
              )}
            </div>

          </div>
        </div>

      </div>
      <FullScreenNoteEditor noteId={fullScreenNoteId} onClose={() => setFullScreenNoteId(null)} />
    </div>
  );
};
