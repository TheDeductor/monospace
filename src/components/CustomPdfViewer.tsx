"use client";

/**
 * CustomPdfViewer — Virtual-Windowed PDF Viewer with Text Layer
 *
 * Architecture:
 *  • Page dimensions pre-fetched (no pixels) → accurate scrollbar for 500-page docs
 *  • Virtual window: MAX_RENDERED_PAGES canvases live at any time; rest are placeholders
 *  • Text Layer (pdfjs-dist v6 TextLayer class) overlaid per rendered page:
 *      - Real text selection + copy  ✓
 *      - Crisp text appearance       ✓
 *      - Teal ::selection highlight  ✓
 *  • On zoom: TextLayer.update({ viewport }) rescales text positions instantly
 *  • On recycle: TextLayer.cancel() + div cleared → memory freed
 *  • On unmount: loadingTask.destroy() kills the web worker
 */

import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  useLayoutEffect,
} from "react";
import {
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Maximize,
  Minimize,
  RotateCw,
  FileText,
  Loader,
  AlertCircle,
  CornerDownRight,
} from "lucide-react";
import type * as PDFJS from "pdfjs-dist";
import { useDatabase } from "@/context/DatabaseContext";

// ── Memoized Page Component to isolate Canvas & TextLayer refs ────────────────
interface PdfPageRowProps {
  pageNum: number;
  dim?: { width: number; height: number };
  scale: number;
  isLive: boolean;
  onCanvasMount: (pageNum: number, el: HTMLCanvasElement | null) => void;
  onTextLayerMount: (pageNum: number, el: HTMLDivElement | null) => void;
}

const PdfPageRow: React.FC<PdfPageRowProps> = React.memo(function PdfPageRow({
  pageNum,
  dim,
  scale,
  isLive,
  onCanvasMount,
  onTextLayerMount,
}) {
  const canvasRef = useCallback((el: HTMLCanvasElement | null) => {
    onCanvasMount(pageNum, el);
  }, [pageNum, onCanvasMount]);

  const textLayerRef = useCallback((el: HTMLDivElement | null) => {
    onTextLayerMount(pageNum, el);
  }, [pageNum, onTextLayerMount]);

  return (
    <div
      data-page={pageNum}
      className="pdf-page-wrapper"
      style={{
        width: dim ? `${dim.width}px` : "100%",
        height: dim ? `${dim.height}px` : "400px",
        "--scale-factor": scale,
      } as React.CSSProperties}
    >
      <canvas ref={canvasRef} className="pdf-canvas" />
      <div ref={textLayerRef} className="pdf-text-layer" />
      {!isLive && (
        <div className="pdf-page-placeholder">
          <span className="pdf-page-num">{pageNum}</span>
        </div>
      )}
    </div>
  );
});

// ── Props ──────────────────────────────────────────────────────────────────────
interface CustomPdfViewerProps {
  file?: string | Uint8Array | ArrayBuffer | Blob;
  fileId?: string;
  fileName?: string;
  onFullscreenToggle?: () => void;
  isFullscreen?: boolean;
}

// ── Constants ──────────────────────────────────────────────────────────────────
const ZOOM_MIN       = 0.4;
const ZOOM_MAX       = 3.5;
const ZOOM_STEP      = 0.2;
const ZOOM_PRESETS   = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
const MAX_RENDERED_PAGES = 7;
const RECYCLE_DISTANCE   = 4;
const RENDER_BUFFER      = 2;
const PAGE_GAP           = 16;
const SCROLL_PADDING_TOP = 56;
const SCROLL_PADDING_BOT = 32;

function nearestPreset(scale: number): number {
  return ZOOM_PRESETS.reduce((prev, curr) =>
    Math.abs(curr - scale) < Math.abs(prev - scale) ? curr : prev
  );
}

interface PageDimension { width: number; height: number; }

// ── Component ──────────────────────────────────────────────────────────────────
export function CustomPdfViewer({
  file,
  fileId,
  fileName,
  onFullscreenToggle,
  isFullscreen = false,
}: CustomPdfViewerProps) {

  // ── Refs ───────────────────────────────────────────────────────────────────
  const containerRef      = useRef<HTMLDivElement>(null);
  const pdfDocRef         = useRef<PDFJS.PDFDocumentProxy | null>(null);
  const loadingTaskRef    = useRef<PDFJS.PDFDocumentLoadingTask | null>(null);
  const renderTasksRef    = useRef<Map<number, PDFJS.RenderTask>>(new Map());
  const canvasRefs        = useRef<Map<number, HTMLCanvasElement>>(new Map());
  const textLayerDivRefs  = useRef<Map<number, HTMLDivElement>>(new Map());
  const textLayerInstRef  = useRef<Map<number, { render: () => Promise<void>; cancel: () => void }>>(new Map());   // TextLayer instances
  const renderedSetRef    = useRef<Set<number>>(new Set());
  const renderingRef      = useRef<Map<number, number>>(new Map());
  const observerRef       = useRef<IntersectionObserver | null>(null);
  const zoomAnchorRef     = useRef<{ page: number; fraction: number } | null>(null);
  const renderGenRef      = useRef(0);
  const didInitialFitRef  = useRef(false);
  // Stores the last viewport per page so we can call TextLayer.update() on zoom
  const viewportCacheRef  = useRef<Map<number, PDFJS.PageViewport>>(new Map());

  // ── State ──────────────────────────────────────────────────────────────────
  const [numPages,    setNumPages]    = useState(0);
  const [pageDims,    setPageDims]    = useState<PageDimension[]>([]);
  const [isLoading,   setIsLoading]   = useState(true);
  const [dimLoading,  setDimLoading]  = useState(false);
  const [error,       setError]       = useState<string | null>(null);
  const [scale,       setScale]       = useState(1.0);
  const [rotation,    setRotation]    = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [livePages,   setLivePages]   = useState<Set<number>>(new Set());
  const [jumpInput,   setJumpInput]   = useState("");
  const [isJumping,   setIsJumping]   = useState(false);
  const [isToolbarOpen, setIsToolbarOpen] = useState(true);

  // ── Clear one page (canvas + text layer) ──────────────────────────────────
  const clearPage = useCallback((pageNum: number) => {
    // Cancel render task
    const task = renderTasksRef.current.get(pageNum);
    if (task) { try { task.cancel(); } catch { /* noop */ } renderTasksRef.current.delete(pageNum); }
    renderingRef.current.delete(pageNum);

    // Free canvas GPU memory
    const canvas = canvasRefs.current.get(pageNum);
    if (canvas) { canvas.width = 0; canvas.height = 0; }

    // Cancel and clear text layer
    const tl = textLayerInstRef.current.get(pageNum);
    if (tl) { try { tl.cancel(); } catch { /* noop */ } textLayerInstRef.current.delete(pageNum); }
    const tlDiv = textLayerDivRefs.current.get(pageNum);
    if (tlDiv) { tlDiv.innerHTML = ""; }

    viewportCacheRef.current.delete(pageNum);
    renderedSetRef.current.delete(pageNum);
    setLivePages(prev => { const n = new Set(prev); n.delete(pageNum); return n; });
  }, []);

  const handleCanvasMount = useCallback((pageNum: number, el: HTMLCanvasElement | null) => {
    if (el) canvasRefs.current.set(pageNum, el);
    else canvasRefs.current.delete(pageNum);
  }, []);

  const handleTextLayerMount = useCallback((pageNum: number, el: HTMLDivElement | null) => {
    if (el) textLayerDivRefs.current.set(pageNum, el);
    else textLayerDivRefs.current.delete(pageNum);
  }, []);

  // ── Render canvas + text layer for one page ────────────────────────────────
  const renderPage = useCallback(async (pageNum: number) => {
    const pdf    = pdfDocRef.current;
    const canvas = canvasRefs.current.get(pageNum);
    const tlDiv  = textLayerDivRefs.current.get(pageNum);
    if (!pdf || !canvas || !tlDiv) return;
    if (renderedSetRef.current.has(pageNum)) return;   // already done at this zoom
    if (renderingRef.current.has(pageNum))  return;    // in progress — lock guard

    const myGen = renderGenRef.current;
    const stale = () => renderingRef.current.get(pageNum) !== myGen;

    // Cancel any stale task
    const existing = renderTasksRef.current.get(pageNum);
    if (existing) { try { existing.cancel(); } catch { /* noop */ } renderTasksRef.current.delete(pageNum); }
    // Cancel stale text layer
    const existingTl = textLayerInstRef.current.get(pageNum);
    if (existingTl) { try { existingTl.cancel(); } catch { /* noop */ } textLayerInstRef.current.delete(pageNum); }

    renderingRef.current.set(pageNum, myGen);
    try {
      const pdfjsLib = await import("pdfjs-dist");
      if (stale()) return;  // cleared while importing

      const page     = await pdf.getPage(pageNum);
      if (stale()) return;  // cleared while awaiting page

      const viewport = page.getViewport({ scale, rotation });
      
      const MAX_CANVAS_PIXELS = 2 ** 24;  // ~16.7M, same as pdf.js default
      const MAX_CANVAS_SIDE   = 8192;
      let outputScale = window.devicePixelRatio || 1;
      const area = viewport.width * viewport.height;
      if (area * outputScale ** 2 > MAX_CANVAS_PIXELS) {
        outputScale = Math.sqrt(MAX_CANVAS_PIXELS / area);
      }
      const side = Math.max(viewport.width, viewport.height) * outputScale;
      if (side > MAX_CANVAS_SIDE) {
        outputScale *= MAX_CANVAS_SIDE / side;
      }

      // ── Canvas ───────────────────────────────────────────────────────────
      canvas.width        = Math.floor(viewport.width  * outputScale);
      canvas.height       = Math.floor(viewport.height * outputScale);
      canvas.style.width  = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;

      const ctx = canvas.getContext("2d");
      if (!ctx) { renderingRef.current.delete(pageNum); return; }

      const renderTask = page.render({ 
        canvasContext: ctx, 
        viewport,
        transform: [outputScale, 0, 0, outputScale, 0, 0]
      } as unknown as Parameters<typeof page.render>[0]);
      renderTasksRef.current.set(pageNum, renderTask);
      await renderTask.promise;
      renderTasksRef.current.delete(pageNum);
      if (stale()) return;  // recycled mid-render

      // ── Text Layer ───────────────────────────────────────────────────────
      // Clear any stale content
      tlDiv.innerHTML = "";
      tlDiv.style.setProperty("--scale-round-x", "1px");
      tlDiv.style.setProperty("--scale-round-y", "1px");

      const textContent = await page.streamTextContent({ includeMarkedContent: true });
      if (stale()) return;

      // TextLayer constructor (pdfjs-dist v6)
      const textLayer = new pdfjsLib.TextLayer({
        textContentSource: textContent,
        container: tlDiv,
        viewport,
      });

      textLayerInstRef.current.set(pageNum, textLayer);
      viewportCacheRef.current.set(pageNum, viewport);

      await textLayer.render();
      
      if (stale()) return;
      
      const eoc = document.createElement("div");
      eoc.className = "endOfContent";
      tlDiv.append(eoc);

      // Mark as live
      renderedSetRef.current.add(pageNum);
      setLivePages(prev => new Set(prev).add(pageNum));

      // Defer cleanup: calling page.cleanup() synchronously after render/textLayer
      // can race with PDF.js's internal WorkerTransport finalisation, causing
      // "startCleanup: Page N is currently rendering". A macrotask delay lets
      // the engine finish its own teardown first.
      setTimeout(() => {
        try { page.cleanup(); } catch { /* already cleaned up */ }
      }, 0);
    } catch (err: unknown) {
      const name = (err as { name?: string })?.name;
      if (name !== "RenderingCancelledException" && name !== "AbortException") {
        console.warn(`[PDF] render error page ${pageNum}:`, err);
      }
    } finally {
      if (!stale()) renderingRef.current.delete(pageNum);
    }
  }, [scale, rotation]);

  // ── Recycle distant pages ─────────────────────────────────────────────────
  const recycleDistant = useCallback((center: number) => {
    const recycle = (pageNum: number) => {
      if (Math.abs(pageNum - center) > RECYCLE_DISTANCE) clearPage(pageNum);
    };
    renderedSetRef.current.forEach(recycle);
    Array.from(renderingRef.current.keys()).forEach(recycle);
  }, [clearPage]);

  // ── Load PDF ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!file && !fileId) {
      return;
    }
    let cancelled = false;

    // Destroy previous
    if (loadingTaskRef.current)  { try { loadingTaskRef.current.destroy();  } catch { /* noop */ } loadingTaskRef.current  = null; }
    pdfDocRef.current = null;
    renderTasksRef.current.forEach(t => { try { t.cancel(); } catch { /* noop */ } });
    renderTasksRef.current.clear();
    textLayerInstRef.current.forEach(tl => { try { tl.cancel(); } catch { /* noop */ } });
    textLayerInstRef.current.clear();
    renderedSetRef.current.clear();
    renderingRef.current.clear();
    viewportCacheRef.current.clear();
    canvasRefs.current.clear();
    textLayerDivRefs.current.clear();
    didInitialFitRef.current = false;

    (async () => {
      try {
        setIsLoading(true);
        setError(null);
        setNumPages(0);
        setPageDims([]);
        setLivePages(new Set());
        setCurrentPage(1);

        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        // Convert blob/data URLs, Blobs, ArrayBuffers, or Uint8Arrays into TypedArray data
        // because PDF.js Web Worker cannot fetch blob: URLs across contexts via XMLHttpRequest (results in status 0).
        let docInit: Parameters<typeof pdfjsLib.getDocument>[0] | null = null;

        if (typeof file === "string" && file) {
          if (file.startsWith("blob:") || file.startsWith("data:")) {
            try {
              const res = await fetch(file);
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              const buffer = await res.arrayBuffer();
              if (cancelled) return;
              docInit = { data: new Uint8Array(buffer) };
            } catch (blobFetchErr) {
              // If fetching blob URL failed (e.g. revoked), try direct IndexedDB recovery
              if (fileId) {
                console.warn("[PDF] Blob fetch failed, falling back to IndexedDB for fileId:", fileId, blobFetchErr);
                const rawBlob = await useDatabase.getState().getFileBlob(fileId);
                if (rawBlob) {
                  const buffer = await rawBlob.arrayBuffer();
                  if (cancelled) return;
                  docInit = { data: new Uint8Array(buffer) };
                }
              }
              if (!docInit) throw blobFetchErr;
            }
          } else {
            docInit = { url: file };
          }
        } else if (file instanceof Blob) {
          const buffer = await file.arrayBuffer();
          if (cancelled) return;
          docInit = { data: new Uint8Array(buffer) };
        } else if (file instanceof ArrayBuffer) {
          docInit = { data: new Uint8Array(file) };
        } else if (file instanceof Uint8Array) {
          docInit = { data: file };
        }

        // If docInit is not ready yet, but fileId is available, load directly from IndexedDB
        if (!docInit && fileId) {
          const rawBlob = await useDatabase.getState().getFileBlob(fileId);
          if (rawBlob) {
            const buffer = await rawBlob.arrayBuffer();
            if (cancelled) return;
            docInit = { data: new Uint8Array(buffer) };
          }
        }

        if (!docInit) {
          // File is still being prepared
          setIsLoading(true);
          return;
        }

        let loadingTask: PDFJS.PDFDocumentLoadingTask;
        let pdfDoc: PDFJS.PDFDocumentProxy;

        try {
          loadingTask = pdfjsLib.getDocument(docInit);
          loadingTaskRef.current = loadingTask;
          pdfDoc = await loadingTask.promise;
        } catch (initialErr) {
          // If initial attempt with URL failed (e.g. status 0, CORS, or range error), fallback to main-thread fetch
          if (typeof file === "string" && !("data" in (docInit as object))) {
            console.warn("[PDF] Direct URL load failed, falling back to fetch:", initialErr);
            const res = await fetch(file);
            if (!res.ok) throw initialErr;
            const fallbackBuffer = await res.arrayBuffer();
            if (cancelled) return;
            loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(fallbackBuffer) });
            loadingTaskRef.current = loadingTask;
            pdfDoc = await loadingTask.promise;
          } else {
            throw initialErr;
          }
        }

        if (cancelled) return;

        pdfDocRef.current = pdfDoc;
        setNumPages(pdfDoc.numPages);
        setIsLoading(false);

        // Pre-fetch all page dimensions (no pixel data)
        setDimLoading(true);
        const total = pdfDoc.numPages;
        const dims: PageDimension[] = new Array(total);
        const BATCH = 20;
        for (let start = 1; start <= total && !cancelled; start += BATCH) {
          const end = Math.min(start + BATCH - 1, total);
          await Promise.all(
            Array.from({ length: end - start + 1 }, async (_, i) => {
              const n    = start + i;
              const page = await pdfDoc.getPage(n);
              const vp   = page.getViewport({ scale: 1, rotation: 0 });
              dims[n - 1] = { width: vp.width, height: vp.height };
              // Deferred to avoid "startCleanup: Page is currently rendering" race
              setTimeout(() => { try { page.cleanup(); } catch { /* noop */ } }, 0);
            })
          );
          if (!cancelled) setPageDims([...dims.slice(0, end)]);
        }
        if (!cancelled) { setDimLoading(false); pdfDoc.cleanup(); }
      } catch (err) {
        if (!cancelled) {
          console.error("[PDF] load error:", err);
          setError("Failed to load PDF. The file may be corrupted or unsupported.");
          setIsLoading(false);
          setDimLoading(false);
        }
      }
    })();

    return () => { cancelled = true; };
   
  }, [file, fileId]);

  // ── Destroy on unmount ────────────────────────────────────────────────────
  useEffect(() => {
    const renderTasks = renderTasksRef.current;
    const textLayerInst = textLayerInstRef.current;
    return () => {
      renderTasks.forEach(t => { try { t.cancel(); } catch { /* noop */ } });
      textLayerInst.forEach(tl => { try { tl.cancel(); } catch { /* noop */ } });
      if (loadingTaskRef.current) { try { loadingTaskRef.current.destroy(); } catch { /* noop */ } }
    };
  }, []);

  // ── On scale / rotation change: re-render all live pages ─────────────────
  useLayoutEffect(() => {
    if (!pdfDocRef.current || numPages === 0 || pageDims.length === 0) return;

    renderGenRef.current += 1;

    // Invalidate all rendered pages
    const toRender = new Set(renderedSetRef.current);
    renderedSetRef.current.clear();
    setLivePages(new Set());

    renderTasksRef.current.forEach(t => { try { t.cancel(); } catch { /* noop */ } });
    renderTasksRef.current.clear();
    textLayerInstRef.current.forEach(tl => { try { tl.cancel(); } catch { /* noop */ } });
    textLayerInstRef.current.clear();
    renderingRef.current.clear();

    toRender.forEach(pageNum => {
      // Clear canvas
      const canvas = canvasRefs.current.get(pageNum);
      if (canvas) { canvas.width = 0; canvas.height = 0; }
      // Cancel text layer (will be re-created in renderPage)
      const tlDiv = textLayerDivRefs.current.get(pageNum);
      if (tlDiv) { tlDiv.innerHTML = ""; }
      viewportCacheRef.current.delete(pageNum);
    });

    // Re-render pages near current
    const center = currentPage;
    for (let p = Math.max(1, center - RENDER_BUFFER); p <= Math.min(numPages, center + RENDER_BUFFER); p++) {
      renderPage(p);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale, rotation]);

  // ── IntersectionObserver: render pages as they enter viewport ─────────────
  useEffect(() => {
    if (pageDims.length === 0) return;
    observerRef.current?.disconnect();

    const observer = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          const pageNum = Number((entry.target as HTMLElement).dataset.page);
          if (!pageNum) return;
          if (entry.isIntersecting) {
            for (let p = Math.max(1, pageNum - RENDER_BUFFER); p <= Math.min(numPages, pageNum + RENDER_BUFFER); p++) {
              renderPage(p);
            }
          }
        });
      },
      { root: containerRef.current, rootMargin: "200px 0px", threshold: 0.01 }
    );

    observerRef.current = observer;
    containerRef.current?.querySelectorAll("[data-page]").forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [pageDims, numPages, renderPage]);

  // ── Scroll → currentPage ──────────────────────────────────────────────────
  useEffect(() => {
    const container = containerRef.current;
    if (!container || numPages === 0) return;
    const handleScroll = () => {
      const wrappers = container.querySelectorAll<HTMLElement>("[data-page]");
      const mid = container.scrollTop + container.clientHeight / 2;
      let closest = 1, closestDist = Infinity;
      wrappers.forEach(el => {
        const d = Math.abs(el.offsetTop + el.offsetHeight / 2 - mid);
        if (d < closestDist) { closestDist = d; closest = Number(el.dataset.page); }
      });
      setCurrentPage(closest);
    };
    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => container.removeEventListener("scroll", handleScroll);
  }, [numPages]);

  useEffect(() => {
    if (currentPage) recycleDistant(currentPage);
  }, [currentPage, recycleDistant]);

  // ── Scroll to page (instant = no animation, for zoom restores) ────────────
  const scrollToPage = useCallback((pageNum: number, instant = false) => {
    const el = containerRef.current?.querySelector<HTMLElement>(`[data-page="${pageNum}"]`);
    if (el) el.scrollIntoView({ behavior: instant ? "instant" : "smooth", block: "start" });
  }, []);

  // ── Fit width ─────────────────────────────────────────────────────────────
  const fitWidth = useCallback(() => {
    if (!containerRef.current || pageDims.length === 0) return;
    const containerW = containerRef.current.clientWidth - 48;
    const rot = ((rotation % 360) + 360) % 360;
    const swap = rot === 90 || rot === 270;
    const w = swap ? pageDims[0].height : pageDims[0].width;
    const newScale = containerW / w;
    setScale(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, parseFloat(newScale.toFixed(2)))));
  }, [pageDims, rotation]);

  useLayoutEffect(() => {
    if (!isLoading && pageDims.length > 0 && !didInitialFitRef.current) {
      didInitialFitRef.current = true;
      fitWidth();
    }
   
  }, [isLoading, pageDims.length, fitWidth]);

  // ── Zoom (save anchor page so we scroll back after DOM re-layout) ─────────
  const captureZoomAnchor = () => {
    const container = containerRef.current;
    if (!container) return;
    const el = container.querySelector<HTMLElement>(`[data-page="${currentPage}"]`);
    if (!el) {
      zoomAnchorRef.current = { page: currentPage, fraction: 0 };
      return;
    }
    const visibleTop = Math.max(0, container.scrollTop - el.offsetTop);
    const fraction = visibleTop / el.offsetHeight;
    zoomAnchorRef.current = { page: currentPage, fraction };
  };

  const zoomIn = () => {
    captureZoomAnchor();
    setScale(s => Math.min(ZOOM_MAX, parseFloat((s + ZOOM_STEP).toFixed(2))));
  };
  const zoomOut = () => {
    captureZoomAnchor();
    setScale(s => Math.max(ZOOM_MIN, parseFloat((s - ZOOM_STEP).toFixed(2))));
  };

  // After scale/rotation commit, scroll back to anchor page
  useLayoutEffect(() => {
    const anchor = zoomAnchorRef.current;
    if (anchor === null) return;
    zoomAnchorRef.current = null;
    const container = containerRef.current;
    if (!container) return;
    const el = container.querySelector<HTMLElement>(`[data-page="${anchor.page}"]`);
    if (el) {
      container.scrollTop = el.offsetTop + (el.offsetHeight * anchor.fraction);
    }
   
  }, [scale, rotation]);

  // ── Keyboard shortcuts ────────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === "INPUT" ||
          document.activeElement?.tagName === "TEXTAREA") return;
      if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomIn(); }
      if (e.key === "-")                  { e.preventDefault(); zoomOut(); }
      if (e.key === "ArrowRight" || e.key === "ArrowDown")
        scrollToPage(Math.min(numPages, currentPage + 1));
      if (e.key === "ArrowLeft" || e.key === "ArrowUp")
        scrollToPage(Math.max(1, currentPage - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, numPages, scrollToPage]);

  // ── Page jump ─────────────────────────────────────────────────────────────
  const handleJump = (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseInt(jumpInput, 10);
    if (!isNaN(n) && n >= 1 && n <= numPages) scrollToPage(n);
    setIsJumping(false);
    setJumpInput("");
  };

  // ── Computed scaled dimensions ────────────────────────────────────────────
  const rot = ((rotation % 360) + 360) % 360;
  const swap = rot === 90 || rot === 270;
  const scaledDims = pageDims.map(d => ({
    width:  (swap ? d.height : d.width)  * scale,
    height: (swap ? d.width  : d.height) * scale,
  }));

  // ── Error state ───────────────────────────────────────────────────────────
  if (error) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[var(--bg-primary)] text-[var(--text-muted)]">
        <AlertCircle className="w-8 h-8 text-red-400" />
        <p className="text-sm font-medium text-[var(--text-primary)]">Could not load PDF</p>
        <p className="text-xs text-center max-w-[280px] px-4">{error}</p>
      </div>
    );
  }

  const pageLabel = numPages > 0 ? `${currentPage} / ${numPages}` : "—";
  const zoomPct   = Math.round(scale * 100);
  const liveCount = livePages.size;

  return (
    <div className="pdf-viewer-root absolute inset-0 flex flex-col bg-[var(--bg-primary)]">

      {/* ── Floating Toolbar ───────────────────────────────────────────────── */}
      <div className="pdf-toolbar-wrapper">
        <div className={`pdf-toolbar ${isToolbarOpen ? 'open' : 'collapsed'}`}>
          {/* Left: filename */}
        <div className="pdf-toolbar-left">
          <FileText className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
          {fileName && (
            <span className="text-[11px] font-medium text-[var(--text-secondary)] truncate max-w-[140px]" title={fileName}>
              {fileName}
            </span>
          )}
        </div>

        {/* Centre controls */}
        <div className="pdf-toolbar-center">
          <button className="pdf-btn" onClick={() => scrollToPage(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1} title="Previous page (←)">
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          {isJumping ? (
            <form onSubmit={handleJump} className="flex items-center gap-1">
              <input
                autoFocus type="number" min={1} max={numPages}
                value={jumpInput} onChange={e => setJumpInput(e.target.value)}
                onBlur={() => { setIsJumping(false); setJumpInput(""); }}
                className="pdf-jump-input" placeholder={String(currentPage)}
              />
              <button type="submit" className="pdf-btn pdf-btn-icon" title="Go">
                <CornerDownRight className="w-3 h-3" />
              </button>
            </form>
          ) : (
            <button className="pdf-page-label"
              onClick={() => { setIsJumping(true); setJumpInput(String(currentPage)); }}
              title="Click to jump to page">
              {pageLabel}
            </button>
          )}

          <button className="pdf-btn" onClick={() => scrollToPage(Math.min(numPages, currentPage + 1))}
            disabled={currentPage >= numPages} title="Next page (→)">
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          <div className="pdf-divider" />

          <button className="pdf-btn" onClick={zoomOut} disabled={scale <= ZOOM_MIN} title="Zoom out (−)">
            <ZoomOut className="w-3.5 h-3.5" />
          </button>

          <button className="pdf-zoom-label"
            onClick={() => {
              captureZoomAnchor();
              const cur = nearestPreset(scale);
              const idx = ZOOM_PRESETS.indexOf(cur);
              setScale(ZOOM_PRESETS[(idx + 1) % ZOOM_PRESETS.length]);
            }}
            title="Click to cycle zoom presets">
            {zoomPct}%
          </button>

          <button className="pdf-btn" onClick={zoomIn} disabled={scale >= ZOOM_MAX} title="Zoom in (+)">
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <div className="pdf-divider" />

          <button className="pdf-btn pdf-btn-text" onClick={() => { captureZoomAnchor(); fitWidth(); }} title="Fit to width">Fit</button>

          <button className="pdf-btn"
            onClick={() => { captureZoomAnchor(); setRotation(r => (r + 90) % 360); }}
            title="Rotate 90°">
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right: fullscreen */}
        <div className="pdf-toolbar-right">
          {numPages > 50 && (
            <span className="pdf-mem-badge" title={`${liveCount} of ${numPages} pages rendered`}>
              {liveCount}/{MAX_RENDERED_PAGES}
            </span>
          )}
          {onFullscreenToggle && (
            <button className="pdf-btn" onClick={onFullscreenToggle}
              title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}>
              {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
            </button>
          )}
          <div className="pdf-divider" />
          <button className="pdf-btn" onClick={() => setIsToolbarOpen(false)} title="Collapse Toolbar">
             <ChevronUp className="w-4 h-4" />
          </button>
        </div>
      </div>
      
      <button 
        className={`pdf-toolbar-tab ${isToolbarOpen ? 'hidden' : ''}`} 
        onClick={() => setIsToolbarOpen(true)}
        title="Open Toolbar"
      >
        <ChevronDown className="w-4 h-4" />
      </button>
    </div>

      {/* ── Scrollable Canvas Area ─────────────────────────────────────────── */}
      <div ref={containerRef} className="pdf-canvas-area">

        {isLoading && (
          <div className="flex flex-col items-center justify-center gap-3 py-20 text-[var(--text-muted)]">
            <Loader className="w-6 h-6 animate-spin text-teal-500" />
            <span className="text-xs">Loading document…</span>
          </div>
        )}

        {dimLoading && pageDims.length > 0 && pageDims.length < numPages && (
          <div className="pdf-dim-progress">
            <div className="pdf-dim-bar" style={{ width: `${(pageDims.length / numPages) * 100}%` }} />
            <span className="pdf-dim-text">Indexing {pageDims.length} / {numPages} pages…</span>
          </div>
        )}

        {/* Virtual page list */}
        {pageDims.length > 0 && Array.from({ length: pageDims.length }, (_, i) => i + 1).map(pageNum => (
          <PdfPageRow
            key={pageNum}
            pageNum={pageNum}
            dim={scaledDims[pageNum - 1]}
            scale={scale}
            isLive={livePages.has(pageNum)}
            onCanvasMount={handleCanvasMount}
            onTextLayerMount={handleTextLayerMount}
          />
        ))}

        {/* Skeleton placeholders for tail pages not yet dim-fetched */}
        {!isLoading && numPages > pageDims.length &&
          Array.from({ length: numPages - pageDims.length }, (_, i) => pageDims.length + i + 1).map(pageNum => (
            <div key={pageNum} data-page={pageNum} className="pdf-page-wrapper pdf-page-skeleton"
              style={{ width: scaledDims[0] ? `${scaledDims[0].width}px` : "700px", height: "400px" }}>
              <span className="pdf-page-num">{pageNum}</span>
            </div>
          ))
        }
      </div>

      {/* ── Styles ─────────────────────────────────────────────────────────── */}
      <style>{`
        .pdf-viewer-root {
          font-family: var(--font-sans, system-ui, sans-serif);
          contain: strict;
        }

        /* ── Toolbar ── */
        .pdf-toolbar-wrapper {
          position: absolute;
          top: 0;
          left: 50%;
          transform: translateX(-50%);
          z-index: 30;
          display: flex;
          flex-direction: column;
          align-items: center;
          padding-top: 12px;
          pointer-events: none;
        }

        .pdf-toolbar {
          display: flex;
          align-items: center;
          gap: 2px;
          background: var(--bg-surface);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          border: 1px solid var(--border-light);
          border-radius: 10px;
          padding: 4px 6px;
          box-shadow: 0 4px 20px -4px rgba(0,0,0,0.15), 0 0 0 1px var(--border-light) inset;
          min-width: max-content;
          transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          pointer-events: auto;
        }

        .pdf-toolbar.collapsed {
          opacity: 0;
          pointer-events: none;
          transform: translateY(-150%);
          position: absolute;
        }

        .pdf-toolbar-tab {
          position: absolute;
          top: 0;
          background: var(--bg-surface);
          border: 1px solid var(--border-light);
          border-top: none;
          border-radius: 0 0 8px 8px;
          width: 48px;
          height: 24px;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          box-shadow: 0 4px 12px rgba(0,0,0,0.1);
          color: var(--text-secondary);
          transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          pointer-events: auto;
        }
        
        .pdf-toolbar-tab:hover {
          background: rgba(0,201,200,0.10);
          color: #00c9c8;
        }

        .pdf-toolbar-tab.hidden {
          opacity: 0;
          pointer-events: none;
          transform: translateY(-100%);
        }

        .pdf-toolbar-left, .pdf-toolbar-right {
          display: flex; align-items: center; gap: 4px; padding: 0 4px;
        }
        .pdf-toolbar-center {
          display: flex; align-items: center; gap: 1px; flex: 1; justify-content: center;
        }

        /* Buttons */
        .pdf-btn {
          display: flex; align-items: center; justify-content: center;
          width: 28px; height: 28px; border-radius: 6px;
          color: var(--text-secondary); background: transparent; border: none;
          cursor: pointer; transition: background 0.15s, color 0.15s; flex-shrink: 0;
        }
        .pdf-btn:hover:not(:disabled) { background: rgba(0,201,200,0.10); color: #00c9c8; }
        .pdf-btn:disabled { opacity: 0.35; cursor: not-allowed; }
        .pdf-btn-text { width: auto; padding: 0 8px; font-size: 11px; font-weight: 600; letter-spacing: 0.02em; }
        .pdf-btn-icon { width: 22px; height: 22px; }

        .pdf-page-label {
          font-size: 11px; font-weight: 600; color: var(--text-primary);
          min-width: 56px; text-align: center; padding: 0 6px; height: 28px;
          display: flex; align-items: center; justify-content: center;
          border-radius: 6px; cursor: pointer; user-select: none;
          border: none; background: none; transition: background 0.15s;
        }
        .pdf-page-label:hover { background: var(--bg-active); }

        .pdf-jump-input {
          width: 48px; height: 24px; font-size: 11px; font-weight: 600;
          text-align: center; border: 1.5px solid #00c9c8; border-radius: 5px;
          outline: none; color: var(--text-primary); background: transparent; padding: 0 4px;
          -moz-appearance: textfield;
        }
        .pdf-jump-input::-webkit-inner-spin-button,
        .pdf-jump-input::-webkit-outer-spin-button { -webkit-appearance: none; }

        .pdf-zoom-label {
          font-size: 11px; font-weight: 700; color: #00c9c8;
          min-width: 36px; text-align: center; padding: 0 4px;
          cursor: pointer; background: none; border: none; border-radius: 4px;
          transition: background 0.15s; user-select: none;
          height: 28px; display: flex; align-items: center; justify-content: center;
        }
        .pdf-zoom-label:hover { background: rgba(0,201,200,0.10); }

        .pdf-divider { width: 1px; height: 16px; background: var(--border-medium); margin: 0 3px; flex-shrink: 0; }

        .pdf-mem-badge {
          font-size: 9px; font-weight: 700; color: var(--text-muted);
          padding: 2px 5px; background: var(--bg-active);
          border-radius: 4px; user-select: none; letter-spacing: 0.02em;
        }

        /* ── Scroll area ── */
        .pdf-canvas-area {
          flex: 1; overflow-y: auto; overflow-x: auto;
          display: flex; flex-direction: column; align-items: center;
          padding: ${SCROLL_PADDING_TOP}px 24px ${SCROLL_PADDING_BOT}px;
          gap: ${PAGE_GAP}px;
          will-change: scroll-position;
        }

        /* ── Page wrapper ── */
        .pdf-page-wrapper {
          position: relative; flex-shrink: 0;
          border-radius: 3px; overflow: hidden;
          box-shadow: 0 1px 3px rgba(0,0,0,0.10), 0 4px 16px rgba(0,0,0,0.06);
          background: #fff; transition: box-shadow 0.2s;
          scroll-margin-top: 60px;
        }
        .pdf-page-wrapper:hover {
          box-shadow: 0 2px 8px rgba(0,0,0,0.12), 0 8px 24px rgba(0,0,0,0.08);
        }

        /* Canvas */
        .pdf-canvas { display: block; position: relative; z-index: 1; }

        /* ── Text Layer ── */
        /* Positioned exactly over the canvas; spans are invisible but selectable */
        .pdf-text-layer {
          position: absolute;
          inset: 0;
          z-index: 2;
          overflow: hidden;
          /* PDF.js sets width/height via setLayerDimensions */
          line-height: 1;
          
          /* Full variable chain to support pdfjs-dist v6 */
          --user-unit: 1;
          --total-scale-factor: calc(var(--scale-factor) * var(--user-unit));
          --text-scale-factor: calc(var(--total-scale-factor) * var(--min-font-size-inv, 1));
          
          /* Prevent global resets from breaking glyph alignment */
          letter-spacing: normal;
          word-spacing: normal;
          text-size-adjust: none;
        }
        /* All text spans inside the layer */
        .pdf-text-layer span,
        .pdf-text-layer br {
          color: transparent;
          position: absolute;
          white-space: pre;
          cursor: text;
          transform-origin: 0% 0%;
          user-select: text;
        }
        /* Teal selection highlight matching your theme */
        .pdf-text-layer ::selection {
          background: rgba(0, 201, 200, 0.28);
          color: transparent;
        }
        .pdf-text-layer ::-moz-selection {
          background: rgba(0, 201, 200, 0.28);
          color: transparent;
        }
        /* CSS custom properties used by PDF.js TextLayer */
        .pdf-text-layer span {
          font-size: calc(var(--font-height) * var(--text-scale-factor));
          transform: rotate(var(--rotate, 0deg)) scaleX(var(--scale-x, 1));
        }
        /* markedContent grouping spans */
        .pdf-text-layer .markedContent { display: contents; }
        .pdf-text-layer .endOfContent { display: block; position: absolute; left: 0; top: 100%; right: 0; bottom: 0; z-index: -1; cursor: default; }

        /* Placeholder */
        .pdf-page-placeholder {
          position: absolute; inset: 0;
          display: flex; align-items: center; justify-content: center;
          background: var(--bg-sidebar); z-index: 0;
        }
        .pdf-page-num { font-size: 13px; font-weight: 500; color: var(--text-muted); user-select: none; }

        /* Skeleton shimmer for tail pages */
        .pdf-page-skeleton {
          background: linear-gradient(90deg, var(--bg-sidebar) 25%, var(--border-light) 50%, var(--bg-sidebar) 75%);
          background-size: 200% 100%;
          animation: pdf-shimmer 1.4s ease-in-out infinite;
          display: flex; align-items: center; justify-content: center;
        }
        @keyframes pdf-shimmer {
          0%   { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }

        /* Progress bar for large doc indexing */
        .pdf-dim-progress {
          position: fixed; bottom: 12px; left: 50%; transform: translateX(-50%);
          z-index: 50; width: 200px; background: var(--bg-surface);
          border: 1px solid var(--border-light); border-radius: 8px; padding: 6px 10px;
          box-shadow: 0 4px 12px rgba(0,0,0,0.08); overflow: hidden;
        }
        .pdf-dim-bar {
          position: absolute; inset: 0;
          background: rgba(0,201,200,0.08); transition: width 0.3s ease; border-radius: 8px;
        }
        .pdf-dim-text { position: relative; font-size: 10px; font-weight: 600; color: var(--text-secondary); white-space: nowrap; }
      `}</style>
    </div>
  );
}
