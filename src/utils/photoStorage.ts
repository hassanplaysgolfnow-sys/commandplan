import { PhotoAttachment, PhotoAttachmentScope } from "../types";
import { generateId } from "./time";

const IDB_NAME = "commandplan-media-db";
const IDB_VERSION = 1;
const IDB_STORE = "photos";
const MAX_DIMENSION = 1800;

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable"));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        const store = db.createObjectStore(IDB_STORE, { keyPath: "id" });
        store.createIndex("by_user", "userId", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open photo database"));
  });
}

export async function loadUserPhotos(userId: string): Promise<PhotoAttachment[]> {
  try {
    const db = await openMediaDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const store = tx.objectStore(IDB_STORE);
      const index = store.index("by_user");
      const req = index.getAll(userId);
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? (req.result as PhotoAttachment[]) : [];
        resolve(list.sort((a, b) => a.createdAt - b.createdAt));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function savePhotoAttachment(photo: PhotoAttachment): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(photo);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Best-effort IndexedDB write
  }
}

export async function deletePhotoAttachment(photoId: string): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(photoId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Best-effort IndexedDB delete
  }
}

export function extractClipboardImageFiles(clipboardData: DataTransfer | null): File[] {
  if (!clipboardData) return [];
  const files: File[] = [];
  if (clipboardData.items) {
    for (let i = 0; i < clipboardData.items.length; i++) {
      const item = clipboardData.items[i];
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
  }
  if (files.length === 0 && clipboardData.files) {
    for (let i = 0; i < clipboardData.files.length; i++) {
      const file = clipboardData.files[i];
      if (file.type.startsWith("image/")) {
        files.push(file);
      }
    }
  }
  return files;
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error || new Error("Failed to read image"));
    reader.readAsDataURL(blob);
  });
}

async function normalizeImageDataUrl(
  rawDataUrl: string,
  mimeType: string
): Promise<{ dataUrl: string; mimeType: string }> {
  if (typeof Image === "undefined") {
    return { dataUrl: rawDataUrl, mimeType };
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const needsResize = img.width > MAX_DIMENSION || img.height > MAX_DIMENSION;
      if (!needsResize && rawDataUrl.length < 2_500_000) {
        resolve({ dataUrl: rawDataUrl, mimeType });
        return;
      }
      const scale = needsResize ? Math.min(MAX_DIMENSION / img.width, MAX_DIMENSION / img.height) : 1;
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve({ dataUrl: rawDataUrl, mimeType });
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const outMime = mimeType === "image/png" ? "image/png" : "image/jpeg";
      const outUrl = canvas.toDataURL(outMime, 0.88);
      resolve({ dataUrl: outUrl, mimeType: outMime });
    };
    img.onerror = () => resolve({ dataUrl: rawDataUrl, mimeType });
    img.src = rawDataUrl;
  });
}

export async function fileToPhotoAttachment(
  file: File,
  userId: string,
  scope: PhotoAttachmentScope,
  ownerId: string
): Promise<PhotoAttachment> {
  const rawUrl = await readBlobAsDataUrl(file);
  const cleanMime = file.type || "image/png";
  const normalized = await normalizeImageDataUrl(rawUrl, cleanMime);
  const ext = normalized.mimeType.includes("png")
    ? "png"
    : normalized.mimeType.includes("webp")
      ? "webp"
      : "jpg";
  const fallbackName = `pasted-image-${new Date().toISOString().slice(11, 19).replace(/:/g, "")}.${ext}`;

  return {
    id: generateId(),
    userId,
    scope,
    ownerId,
    name: file.name && file.name !== "image.png" ? file.name : fallbackName,
    mimeType: normalized.mimeType,
    dataUrl: normalized.dataUrl,
    createdAt: Date.now(),
  };
}

export function dataUrlToBase64(dataUrl: string): string {
  const idx = dataUrl.indexOf(",");
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

export async function copyImageToClipboard(dataUrl: string): Promise<{ ok: boolean; message: string }> {
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== "function" ||
    typeof ClipboardItem === "undefined"
  ) {
    return {
      ok: false,
      message: "Clipboard image copy isn't supported in this browser — use Download instead.",
    };
  }

  try {
    // Convert cleanly to image/png via canvas because Chromium ClipboardItem requires PNG
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable"));
          return;
        }
        ctx.drawImage(img, 0, 0);
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error("Failed to encode PNG"));
        }, "image/png");
      };
      img.onerror = () => reject(new Error("Failed to decode image"));
      img.src = dataUrl;
    });

    await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
    return { ok: true, message: "Copied image to clipboard!" };
  } catch {
    return {
      ok: false,
      message: "Browser blocked clipboard write here — use Download to save the image.",
    };
  }
}

export function downloadPhotoAttachment(photo: Pick<PhotoAttachment, "dataUrl" | "name">): void {
  const link = document.createElement("a");
  link.href = photo.dataUrl;
  link.download = photo.name || "commandplan-image.png";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
