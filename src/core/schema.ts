export const EXTENSION_ID = "com.onze1onze.lente3d";
export const ITEM_METADATA_KEY = `${EXTENSION_ID}/prop`;
export const BROADCAST_CHANNEL = `${EXTENSION_ID}/sync`;
export const SCHEMA_VERSION = 1;

export type AssetSource = "url" | "bundled" | "local" | "image" | "none";
export type LightingPreset = "neutral" | "cool" | "warm" | "raking" | "contrast";
export type HotspotStatus = "draft" | "hidden" | "revealed" | "collected" | "archived";
export type EvidenceCategory =
  | "fingerprint" | "blood" | "fiber" | "hair" | "residue" | "impact"
  | "cut" | "scratch" | "fragment" | "transfer" | "inscription"
  | "serial" | "compartment" | "mechanism" | "contamination" | "custom";

export interface AssetReference {
  source: AssetSource;
  uri?: string;
  label?: string;
  revision?: string;
}

export interface PublicHotspot {
  id: string;
  position: [number, number, number];
  nodeName?: string;
  category: EvidenceCategory;
  title: string;
  description: string;
  status: "revealed" | "collected";
  color: string;
  createdAt: number;
  author: string;
}

export interface ModelTransform {
  position: [number, number, number];
  rotationDeg: [number, number, number];
  scale: [number, number, number];
}

export interface PublicPropConfig {
  schemaVersion: number;
  assetRevision: number;
  modelTransform: ModelTransform;
  investigativeName: string;
  description: string;
  asset: AssetReference;
  sharingPolicy: {
    allowPlayerInspection: boolean;
    allowPlayerAnnotations: boolean;
    allowPlayerCameraControl: boolean;
  };
  viewerDefaults: {
    autoRotate: boolean;
    lighting: LightingPreset;
    background: string;
    projection: "perspective" | "orthographic";
  };
  calibrationCmPerUnit?: number;
  publicHotspots: PublicHotspot[];
}

export interface PrivateHotspot {
  id: string;
  position: [number, number, number];
  nodeName?: string;
  category: EvidenceCategory;
  title: string;
  description: string;
  privateNote: string;
  status: HotspotStatus;
  color: string;
  createdAt: number;
  updatedAt: number;
  author: string;
}

export interface PrivatePropData {
  schemaVersion: number;
  notes: string;
  tags: string[];
  hotspots: PrivateHotspot[];
  updatedAt: number;
}

export const CATEGORY_LABELS: Record<EvidenceCategory, string> = {
  fingerprint: "Impressão digital", blood: "Sangue / fluido", fiber: "Fibra",
  hair: "Cabelo / pelo", residue: "Resíduo", impact: "Marca de impacto",
  cut: "Corte / rasgo", scratch: "Arranhão", fragment: "Fragmento",
  transfer: "Material transferido", inscription: "Inscrição", serial: "Número de série",
  compartment: "Compartimento oculto", mechanism: "Mecanismo", contamination: "Contaminação",
  custom: "Personalizada"
};

export function defaultPublicConfig(): PublicPropConfig {
  return {
    schemaVersion: SCHEMA_VERSION,
    assetRevision: 1,
    modelTransform: { position: [0, 0, 0], rotationDeg: [0, 0, 0], scale: [1, 1, 1] },
    investigativeName: "",
    description: "",
    asset: { source: "none" },
    sharingPolicy: {
      allowPlayerInspection: false,
      allowPlayerAnnotations: false,
      allowPlayerCameraControl: true
    },
    viewerDefaults: {
      autoRotate: false,
      lighting: "neutral",
      background: "#191a1b",
      projection: "perspective"
    },
    publicHotspots: []
  };
}

export function readPublicConfig(metadata: unknown): PublicPropConfig {
  if (!metadata || typeof metadata !== "object") return defaultPublicConfig();
  const raw = (metadata as Record<string, unknown>)[ITEM_METADATA_KEY];
  if (!raw || typeof raw !== "object") return defaultPublicConfig();
  const value = raw as Partial<PublicPropConfig>;
  const fallback = defaultPublicConfig();
  const asset = value.asset && typeof value.asset === "object" ? value.asset : fallback.asset;
  const source = ["url", "bundled", "local", "image", "none"].includes(String(asset.source))
    ? asset.source as AssetSource : "none";
  const policy = value.sharingPolicy ?? fallback.sharingPolicy;
  const viewer = value.viewerDefaults ?? fallback.viewerDefaults;
  const allowedLighting: LightingPreset[] = ["neutral", "cool", "warm", "raking", "contrast"];
  const hotspots = Array.isArray(value.publicHotspots)
    ? value.publicHotspots.filter(isValidPublicHotspot).map(sanitizePublicHotspot)
    : [];
  return {
    schemaVersion: SCHEMA_VERSION,
    assetRevision: finiteNumber(value.assetRevision, 1),
    modelTransform: readModelTransform(value.modelTransform),
    investigativeName: safeText(value.investigativeName, 120),
    description: safeText(value.description, 4000),
    asset: {
      source,
      uri: typeof asset.uri === "string" ? asset.uri : undefined,
      label: safeText(asset.label, 160),
      revision: typeof asset.revision === "string" ? asset.revision : undefined
    },
    sharingPolicy: {
      allowPlayerInspection: policy.allowPlayerInspection === true,
      allowPlayerAnnotations: policy.allowPlayerAnnotations === true,
      allowPlayerCameraControl: policy.allowPlayerCameraControl === true
    },
    viewerDefaults: {
      autoRotate: viewer.autoRotate === true,
      lighting: allowedLighting.includes(viewer.lighting as LightingPreset)
        ? viewer.lighting as LightingPreset : "neutral",
      background: /^#[0-9a-f]{6}$/i.test(String(viewer.background)) ? String(viewer.background) : "#191a1b",
      projection: viewer.projection === "orthographic" ? "orthographic" : "perspective"
    },
    calibrationCmPerUnit: finitePositive(value.calibrationCmPerUnit) ? value.calibrationCmPerUnit : undefined,
    publicHotspots: hotspots
  };
}

const KNOWN_CATEGORIES: EvidenceCategory[] = [
  "fingerprint", "blood", "fiber", "hair", "residue", "impact", "cut", "scratch",
  "fragment", "transfer", "inscription", "serial", "compartment", "mechanism", "contamination", "custom"
];

export function isValidPublicHotspot(value: unknown): value is PublicHotspot {
  if (!value || typeof value !== "object") return false;
  const h = value as Partial<PublicHotspot>;
  return typeof h.id === "string" && h.id.length > 0 && h.id.length <= 100 &&
    Array.isArray(h.position) && h.position.length === 3 && h.position.every((entry) => typeof entry === "number" && Number.isFinite(entry)) &&
    typeof h.title === "string" && typeof h.description === "string" &&
    typeof h.category === "string" && KNOWN_CATEGORIES.includes(h.category as EvidenceCategory) &&
    typeof h.color === "string" && /^#[0-9a-f]{6}$/i.test(h.color) &&
    typeof h.author === "string" && Number.isFinite(h.createdAt) &&
    (h.status === "revealed" || h.status === "collected");
}

function sanitizePublicHotspot(value: PublicHotspot): PublicHotspot {
  return {
    id: safeText(value.id, 100),
    position: [value.position[0], value.position[1], value.position[2]],
    nodeName: safeText(value.nodeName, 160),
    category: value.category,
    title: safeText(value.title, 120),
    description: safeText(value.description, 3000),
    status: value.status,
    color: value.color,
    createdAt: Number.isFinite(value.createdAt) ? value.createdAt : Date.now(),
    author: safeText(value.author, 120)
  };
}

function readModelTransform(value: unknown): ModelTransform {
  const fallback: ModelTransform = { position: [0, 0, 0], rotationDeg: [0, 0, 0], scale: [1, 1, 1] };
  if (!value || typeof value !== "object") return fallback;
  const raw = value as Partial<ModelTransform>;
  const tuple = (candidate: unknown, fallbackValue: [number, number, number], min: number, max: number): [number, number, number] => {
    if (!Array.isArray(candidate) || candidate.length !== 3) return fallbackValue;
    if (candidate.some((entry) => typeof entry !== "number" || !Number.isFinite(entry) || entry < min || entry > max)) return fallbackValue;
    return candidate as [number, number, number];
  };
  return {
    position: tuple(raw.position, fallback.position, -10000, 10000),
    rotationDeg: tuple(raw.rotationDeg, fallback.rotationDeg, -1000000, 1000000),
    scale: tuple(raw.scale, fallback.scale, 0.001, 1000)
  };
}

export function isValidHttpsAsset(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && Boolean(url.hostname) && url.username === "" && url.password === "";
  } catch {
    return false;
  }
}

/**
 * Reject common non-model resources before handing a URL to GLTFLoader.
 * In particular, an extension manifest is JSON, not a GLB/GLTF asset.
 * Extensionless HTTPS model endpoints remain supported.
 */
export function isValidModelAsset(raw: string): boolean {
  if (!isValidHttpsAsset(raw)) return false;
  const pathname = new URL(raw).pathname.toLowerCase();
  return !/\.(?:json|html?|svg|mjs?|js|css|png|jpe?g|webp|gif|pdf)$/i.test(pathname);
}

export function safeText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").slice(0, maxLength);
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function finitePositive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function defaultPrivateData(): PrivatePropData {
  return { schemaVersion: SCHEMA_VERSION, notes: "", tags: [], hotspots: [], updatedAt: Date.now() };
}
