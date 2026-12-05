"use client";

export type TicketMediaKind = "before" | "after";

const STORAGE_PREFIX = "rw_media_";
const INDEX_KEY = "rw_media_lru_index";
const MAX_CACHED_IMAGES = 10;
const MAX_WIDTH = 960;
const JPEG_QUALITY = 0.82;

function getStorageKey(ticketCode: string, kind: TicketMediaKind): string {
  return `${STORAGE_PREFIX}${ticketCode}_${kind}`;
}

function readLruIndex(): string[] {
  try {
    const raw = window.localStorage.getItem(INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function writeLruIndex(keys: string[]): void {
  try {
    window.localStorage.setItem(INDEX_KEY, JSON.stringify(keys));
  } catch {
    // Ignore storage write failures
  }
}

function compressFileToJpegDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || typeof document === "undefined") {
      resolve(null);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
    };

    img.onload = () => {
      try {
        const naturalWidth = img.naturalWidth || img.width;
        const naturalHeight = img.naturalHeight || img.height;
        if (naturalWidth <= 0 || naturalHeight <= 0) {
          cleanup();
          resolve(null);
          return;
        }

        const scale = naturalWidth > MAX_WIDTH ? MAX_WIDTH / naturalWidth : 1;
        const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
        const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

        const canvas = document.createElement("canvas");
        canvas.width = targetWidth;
        canvas.height = targetHeight;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          cleanup();
          resolve(null);
          return;
        }

        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
        cleanup();
        resolve(dataUrl);
      } catch {
        cleanup();
        resolve(null);
      }
    };

    img.onerror = () => {
      cleanup();
      resolve(null);
    };

    img.src = objectUrl;
  });
}

export async function cacheTicketMedia(
  ticketCode: string,
  kind: TicketMediaKind,
  file: File,
): Promise<void> {
  if (typeof window === "undefined" || !ticketCode) {
    return;
  }

  try {
    const dataUrl = await compressFileToJpegDataUrl(file);
    if (!dataUrl) {
      return;
    }

    const key = getStorageKey(ticketCode, kind);
    const lru = readLruIndex().filter((existing) => existing !== key);

    // Enforce LRU cap of MAX_CACHED_IMAGES (10)
    while (lru.length >= MAX_CACHED_IMAGES) {
      const oldest = lru.shift();
      if (oldest) {
        try {
          window.localStorage.removeItem(oldest);
        } catch {
          // Ignore removal errors
        }
      }
    }

    // Attempt write, evicting oldest entries if storage quota is tight
    let stored = false;
    while (!stored) {
      try {
        window.localStorage.setItem(key, dataUrl);
        stored = true;
      } catch {
        const oldest = lru.shift();
        if (!oldest) {
          break;
        }
        try {
          window.localStorage.removeItem(oldest);
        } catch {
          break;
        }
      }
    }

    if (stored) {
      lru.push(key);
      writeLruIndex(lru);
    }
  } catch {
    // Ignore localStorage quota or privacy-mode errors gracefully
  }
}

export function getCachedTicketMedia(
  ticketCode: string,
  kind: TicketMediaKind,
): string | null {
  if (typeof window === "undefined" || !ticketCode) {
    return null;
  }

  const key = getStorageKey(ticketCode, kind);

  try {
    const dataUrl = window.localStorage.getItem(key);
    if (dataUrl) {
      // Refresh LRU order on read
      const lru = readLruIndex().filter((existing) => existing !== key);
      lru.push(key);
      writeLruIndex(lru);
      return dataUrl;
    }
  } catch {
    // Ignore localStorage access errors
  }

  return null;
}
