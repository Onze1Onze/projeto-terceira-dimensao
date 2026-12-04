import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export function resolveManifestAsset(resource, baseUrl) {
  if (typeof resource !== "string" || !resource.trim()) {
    throw new Error("Manifest resource paths must be non-empty strings.");
  }

  const base = new URL(baseUrl);
  if (base.protocol !== "https:" || !base.pathname.endsWith("/")) {
    throw new Error("LENTE3D_ASSET_BASE_URL must be an HTTPS directory URL ending in /.");
  }

  const resolved = new URL(resource, base);
  if (resolved.origin !== base.origin || !resolved.pathname.startsWith(base.pathname)) {
    throw new Error(`Manifest resource escapes the release directory: ${resource}`);
  }
  return resolved.href;
}

export function normalizeOwlbearManifest(manifest, baseUrl, version) {
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    throw new Error("The Owlbear manifest root must be a JSON object.");
  }
  if (manifest.manifest_version !== 1) throw new Error("Only Owlbear manifest_version 1 is supported.");
  if (typeof manifest.name !== "string" || manifest.name.length < 1 || manifest.name.length > 45) {
    throw new Error("Manifest name must contain 1–45 characters.");
  }
  if (typeof manifest.description !== "string" || manifest.description.length > 128) {
    throw new Error("Manifest description must contain at most 128 characters.");
  }
  if (!manifest.action || typeof manifest.action !== "object") {
    throw new Error("Manifest action is required for the LENTE 3D extension.");
  }

  const next = structuredClone(manifest);
  next.version = version;
  next.icon = resolveManifestAsset(next.icon, baseUrl);
  next.background_url = resolveManifestAsset(next.background_url, baseUrl);
  next.action.icon = resolveManifestAsset(next.action.icon, baseUrl);
  next.action.popover = resolveManifestAsset(next.action.popover, baseUrl);

  if (!Number.isInteger(next.action.width) || !Number.isInteger(next.action.height)) {
    throw new Error("Manifest action width and height must be integers.");
  }
  return next;
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const dist = path.join(root, "dist");
  const manifestPath = path.join(dist, "manifest.json");
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const baseUrl = process.env.LENTE3D_ASSET_BASE_URL ??
    `https://rawcdn.githack.com/Onze1Onze/projeto-terceira-dimensao/v${packageJson.version}/`;

  if (!fs.existsSync(manifestPath)) throw new Error("dist/manifest.json not found. Run vite build first.");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const normalized = normalizeOwlbearManifest(manifest, baseUrl, packageJson.version);

  for (const url of [
    normalized.icon,
    normalized.background_url,
    normalized.action.icon,
    normalized.action.popover
  ]) {
    const relative = decodeURIComponent(new URL(url).pathname.slice(new URL(baseUrl).pathname.length));
    const localPath = path.resolve(dist, relative);
    if (!localPath.startsWith(dist + path.sep) || !fs.existsSync(localPath)) {
      throw new Error(`Manifest resource is missing from dist/: ${relative}`);
    }
  }

  fs.writeFileSync(manifestPath, `${JSON.stringify(normalized, null, 2)}\n`, "utf8");
  console.log(`Validated Owlbear manifest ${normalized.name} ${normalized.version}`);
  console.log(`Release base: ${baseUrl}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error("Manifest preparation failed:", error);
    process.exitCode = 1;
  });
}
