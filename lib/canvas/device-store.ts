import { createEmptyTempCanvasState, getTempBlob, type TempCanvasState } from "./temp-store";

const PREFIX = "inspiration-canvas:grant:v1:";
const LAST = "inspiration-canvas:last:v1";
const STORE = "snapshots";
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const unavailable = () => new Error("Cannot open this canvas. Use its original browser profile and site. No replacement was created.");

type Grant = { name: string; token: string };
type Snapshot = TempCanvasState & { device: NonNullable<TempCanvasState["device"]> };

function readGrant(id: string): Grant {
  if (!ID.test(id)) throw unavailable();
  try {
    const value = JSON.parse(localStorage.getItem(PREFIX + id) || "null");
    if (typeof value?.name === "string" && typeof value.token === "string" && /^[a-f0-9]{64}$/.test(value.token)) return value;
  } catch { /* Treat inaccessible and missing records alike. */ }
  throw unavailable();
}

export function deviceCanvases(): { id: string; name: string }[] {
  const result = [];
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (!key?.startsWith(PREFIX)) continue;
    const id = key.slice(PREFIX.length);
    try { result.push({ id, name: readGrant(id).name }); }
    catch { /* Isolate damaged entries without modifying them. */ }
  }
  return result.sort((a, b) => a.name.localeCompare(b.name));
}

export function selectedDeviceCanvas(search: string): string | null {
  const params = new URLSearchParams(search);
  const explicit = params.get("canvas");
  if (explicit === null && params.get("mode") === "previous") return null;
  const id = explicit ?? localStorage.getItem(LAST);
  if (id !== null && !ID.test(id)) throw unavailable();
  return id;
}

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("inspiration-canvas-devices", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(unavailable());
  });
}

// The locator alone cannot address a record. This guards against accidental
// cross-canvas reads, not someone with access to this browser or its scripts.
async function keyFor(id: string, token: string): Promise<IDBValidKey> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [id, digest];
}

function validate(state: TempCanvasState | undefined, id: string): asserts state is Snapshot {
  if (state?.canvas?.id !== id || !state.device || !Number.isSafeInteger(state.device.revision)
    || !(state.device.originals instanceof Map) || !Array.isArray(state.mediaItems)
    || state.device.originals.size !== state.mediaItems.length) throw unavailable();
  const ids = new Set<string>();
  for (const item of state.mediaItems) {
    if (item.canvasId !== id || ids.has(item.id)
      || !(state.device.originals.get(item.storageKey) instanceof Blob)
      || (item.thumbnailStorageKey && item.thumbnailStorageKey !== item.storageKey)) throw unavailable();
    ids.add(item.id);
  }
  for (const [mediaId, comments] of Object.entries(state.commentsByMediaId)) {
    if (!ids.has(mediaId) || !Array.isArray(comments) || comments.some(c => c.mediaItemId !== mediaId)) throw unavailable();
  }
}

async function transaction(id: string, token: string, next?: Snapshot, create = false): Promise<Snapshot> {
  const key = await keyFor(id, token);
  const db = await database();
  try {
    return await new Promise<Snapshot>((resolve, reject) => {
      const tx = db.transaction(STORE, next ? "readwrite" : "readonly");
      const store = tx.objectStore(STORE);
      const request = store.get(key);
      let result: Snapshot;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(new Error("Canvas save or read failed. Check browser storage and retry."));
      request.onsuccess = () => {
        try {
          const prior: Snapshot | undefined = request.result;
          if (!create) {
            if (readGrant(id).token !== token) throw unavailable();
            validate(prior, id);
            if (!next) { result = prior; return; }
            if (next.device.revision !== prior.device.revision + 1) {
              throw new Error("Another edit was saved first. Reload this canvas before retrying.");
            }
          }
          if (!next || (create && prior)) throw unavailable();
          validate(next, id);
          result = next;
          store.put({
            ...next,
            mediaItems: next.mediaItems.map(item => ({
              ...item, url: item.storageKey, thumbnailUrl: item.thumbnailStorageKey,
            })),
          }, key);
        } catch (error) {
          reject(error);
          tx.abort();
        }
      };
    });
  } finally { db.close(); }
}

export async function createDeviceCanvas(title: string, source?: TempCanvasState): Promise<string> {
  const name = title.trim();
  if (!name || name.length > 100) throw new Error("Choose a name of 1–100 characters.");
  if (source?.device || (source && source.expiresAt <= Date.now())) throw unavailable();
  const original = source ?? createEmptyTempCanvasState();
  const id = crypto.randomUUID();
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, "0")).join("");
  const originals = new Map<string, Blob>();
  for (const item of original.mediaItems) {
    const file = await getTempBlob(item.storageKey);
    if (!file) throw new Error("A temporary file is unavailable. The original workspace has not been changed.");
    originals.set(item.storageKey, file);
  }
  const snapshot = {
    ...original,
    canvas: { ...original.canvas, id, name },
    mediaItems: original.mediaItems.map(item => ({ ...item, canvasId: id })),
    device: { revision: 1, originals },
    expiresAt: Number.MAX_SAFE_INTEGER,
  };
  if (localStorage.getItem(PREFIX + id) !== null) throw unavailable();
  const grant = JSON.stringify({ token, name });
  // Reserve token storage before writing any file. A quota failure cannot
  // leave a new snapshot without its matching grant.
  localStorage.setItem(PREFIX + id, grant);
  try {
    if (readGrant(id).token !== token) throw unavailable();
    await transaction(id, token, snapshot, true);
  } catch (error) {
    if (localStorage.getItem(PREFIX + id) === grant) localStorage.removeItem(PREFIX + id);
    throw error;
  }
  await transaction(id, token);
  rememberSelection(id);
  return id;
}

function rememberSelection(id: string) {
  // A full browser may still read existing data and open an explicit bookmark.
  try { localStorage.setItem(LAST, id); } catch { /* The grant is already saved. */ }
}

export async function openDeviceCanvas(id: string): Promise<TempCanvasState> {
  const { token } = readGrant(id);
  const state = await transaction(id, token);
  rememberSelection(id);
  const mediaItems = state.mediaItems.map(item => {
    const url = URL.createObjectURL(state.device.originals.get(item.storageKey)!);
    return { ...item, url, thumbnailUrl: item.thumbnailStorageKey ? url : null };
  });
  return { ...state, mediaItems };
}

export async function commitDeviceCanvas(state: TempCanvasState): Promise<TempCanvasState> {
  const id = state.canvas.id;
  validate(state, id);
  const { token } = readGrant(id);
  return transaction(id, token, {
    ...state,
    canvas: { ...state.canvas, updatedAt: new Date().toISOString() },
    device: { ...state.device, revision: state.device.revision + 1 },
  });
}
