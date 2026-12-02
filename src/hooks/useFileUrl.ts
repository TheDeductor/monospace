import { useState, useEffect } from "react";
import { useDatabase, FileEntry } from "@/context/DatabaseContext";

// Cache of blob URLs created in the current page session: fileId -> blobUrl
const sessionBlobUrls = new Map<string, string>();

function isExternalUrl(url: string | undefined): url is string {
  return Boolean(url) && !url!.startsWith("blob:");
}

/**
 * Resolves a file entry to a usable URL.
 *
 * Three cases, in priority order:
 *  1. an external URL (https://… or /path) — valid as-is;
 *  2. a blob URL already created this session — reuse it, blob URLs are not
 *     persisted and a stale one from a previous session would not load;
 *  3. otherwise the bytes come from IndexedDB, asynchronously.
 *
 * While case 3 is in flight the hook returns "" so callers can render a
 * placeholder instead of mounting an element with an empty `src`.
 */
export function useFileUrl(file: FileEntry | undefined | null): string {
  const getFileBlob = useDatabase(s => s.getFileBlob);
  const updateFile = useDatabase(s => s.updateFile);

  // Tagged with the file id so a URL can never leak onto another file.
  const [loaded, setLoaded] = useState<{ id: string; url: string } | null>(null);

  const staticUrl = file && isExternalUrl(file.url) ? file.url : undefined;
  const sessionUrl = file ? sessionBlobUrls.get(file.id) : undefined;
  const asyncUrl = file && loaded && loaded.id === file.id ? loaded.url : "";

  const fileId = file?.id;
  const fileUrl = file?.url;
  const fileName = file?.name;

  useEffect(() => {
    if (!fileId) return;
    const id = fileId;

    // Reuse a blob URL from this session, and keep the stored entry in sync.
    const existing = sessionBlobUrls.get(id);
    if (existing) {
      if (fileUrl !== existing) updateFile(id, { url: existing });
      return;
    }

    // External URLs need no work here.
    if (isExternalUrl(fileUrl)) return;

    let isActive = true;
    (async () => {
      try {
        const blob = await getFileBlob(id);
        if (!isActive) return;

        if (!blob) {
          console.warn("[useFileUrl] No blob found in IndexedDB for file:", id, fileName);
          return;
        }

        const url = URL.createObjectURL(blob);
        sessionBlobUrls.set(id, url);
        updateFile(id, { url });
        setLoaded({ id, url });
      } catch (err) {
        if (isActive) console.error("[useFileUrl] Failed to load blob for file:", id, err);
      }
    })();

    return () => {
      isActive = false;
    };
  }, [fileId, fileUrl, fileName, getFileBlob, updateFile]);

  return staticUrl ?? sessionUrl ?? asyncUrl;
}
