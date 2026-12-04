import { defaultPrivateData, type PrivatePropData, type PrivateHotspot, type EvidenceCategory } from "./schema";

const DB_NAME = "lente3d-private-v1";
const DB_VERSION = 1;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("records")) db.createObjectStore("records");
      if (!db.objectStoreNames.contains("assets")) db.createObjectStore("assets");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Falha ao abrir o IndexedDB local."));
  });
}

function assetStorageKey(propId: string, revision?: string): string {
  return revision ? `${propId}::${revision}` : propId;
}

async function requestValue<T>(storeName: "records" | "assets", mode: IDBTransactionMode, key: string, value?: T): Promise<T | undefined> {
  const db = await openDatabase();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      let result: T | undefined;
      let settled = false;
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const request = mode === "readonly" ? store.get(key) : store.put(value, key);
      request.onsuccess = () => {
        result = mode === "readonly" ? request.result as T | undefined : value;
      };
      request.onerror = () => {
        if (!settled) {
          settled = true;
          reject(request.error ?? new Error("Falha de leitura/gravação local."));
        }
      };
      tx.oncomplete = () => {
        if (!settled) {
          settled = true;
          resolve(result);
        }
      };
      tx.onerror = () => {
        if (!settled) {
          settled = true;
          reject(tx.error ?? new Error("Falha na transação local."));
        }
      };
      tx.onabort = () => {
        if (!settled) {
          settled = true;
          reject(tx.error ?? new Error("Transação local cancelada."));
        }
      };
    });
  } finally {
    db.close();
  }
}

export const PrivateStore = {
  async get(propId: string): Promise<PrivatePropData> {
    try {
      const value = await requestValue<PrivatePropData>("records", "readonly", propId);
      if (!value || typeof value !== "object") return defaultPrivateData();
      return {
        ...defaultPrivateData(),
        ...value,
        schemaVersion: 1,
        hotspots: Array.isArray(value.hotspots) ? value.hotspots.filter(isPrivateHotspot).map((hotspot) => ({
          id: String(hotspot.id).slice(0, 100),
          position: [Number(hotspot.position[0]), Number(hotspot.position[1]), Number(hotspot.position[2])] as [number, number, number],
          nodeName: typeof hotspot.nodeName === "string" ? hotspot.nodeName.slice(0, 160) : undefined,
          category: hotspot.category,
          title: String(hotspot.title).slice(0, 120),
          description: String(hotspot.description).slice(0, 3000),
          privateNote: String(hotspot.privateNote ?? "").slice(0, 5000),
          status: hotspot.status,
          color: hotspot.color,
          createdAt: Number(hotspot.createdAt),
          updatedAt: Number(hotspot.updatedAt),
          author: String(hotspot.author ?? "").slice(0, 120)
        })) : [],
        tags: Array.isArray(value.tags) ? value.tags.filter((tag): tag is string => typeof tag === "string").map((tag) => tag.slice(0, 80)).slice(0, 40) : []
      };
    } catch (error) {
      console.error("LENTE 3D: falha ao carregar dados privados locais", error);
      return defaultPrivateData();
    }
  },
  async save(propId: string, data: PrivatePropData): Promise<void> {
    const safe: PrivatePropData = { ...data, schemaVersion: 1, updatedAt: Date.now() };
    await requestValue("records", "readwrite", propId, safe);
  },
  async saveLocalAsset(propId: string, revision: string, file: Blob): Promise<void> {
    await requestValue("assets", "readwrite", assetStorageKey(propId, revision), file);
  },
  async getLocalAsset(propId: string, revision?: string): Promise<Blob | undefined> {
    if (revision) {
      const versioned = await requestValue<Blob>("assets", "readonly", assetStorageKey(propId, revision));
      if (versioned) return versioned;
    }
    // Backward compatibility with previews stored before versioned asset keys.
    return requestValue<Blob>("assets", "readonly", propId);
  },
  async removeLocalAsset(propId: string, revision?: string): Promise<void> {
    const db = await openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("assets", "readwrite");
        tx.objectStore("assets").delete(assetStorageKey(propId, revision));
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("Não foi possível remover o arquivo local."));
        tx.onabort = () => reject(tx.error ?? new Error("Remoção local cancelada."));
      });
    } finally { db.close(); }
  }
};

function isPrivateHotspot(value: unknown): value is PrivateHotspot {
  if (!value || typeof value !== "object") return false;
  const hotspot = value as Partial<PrivateHotspot>;
  const categories: EvidenceCategory[] = ["fingerprint", "blood", "fiber", "hair", "residue", "impact", "cut", "scratch", "fragment", "transfer", "inscription", "serial", "compartment", "mechanism", "contamination", "custom"];
  return typeof hotspot.id === "string" && hotspot.id.length > 0 &&
    Array.isArray(hotspot.position) && hotspot.position.length === 3 && hotspot.position.every((point) => typeof point === "number" && Number.isFinite(point)) &&
    typeof hotspot.title === "string" && typeof hotspot.description === "string" &&
    typeof hotspot.privateNote === "string" && typeof hotspot.category === "string" && categories.includes(hotspot.category as EvidenceCategory) &&
    ["draft", "hidden", "revealed", "collected", "archived"].includes(String(hotspot.status)) &&
    typeof hotspot.color === "string" && /^#[0-9a-f]{6}$/i.test(hotspot.color);
}
