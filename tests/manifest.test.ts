import { describe, expect, it } from "vitest";
import { resolveManifestAsset, normalizeOwlbearManifest } from "../scripts/prepare-manifest.mjs";

const base = "https://cdn.jsdelivr.net/gh/Onze1Onze/projeto-terceira-dimensao@lente3d-v1.1.3/";

describe("Owlbear deployment manifest", () => {
  it("resolves resources to absolute URLs inside the exact release directory", () => {
    expect(resolveManifestAsset("./background.html", base)).toBe(
      base + "background.html"
    );
    expect(resolveManifestAsset("./assets/icon.svg", base)).toBe(
      base + "assets/icon.svg"
    );
  });

  it("rejects root-relative and parent-traversal resources that escape a CDN release path", () => {
    expect(() => resolveManifestAsset("/background.html", base)).toThrow(/escapes/);
    expect(() => resolveManifestAsset("../manifest.json", base)).toThrow(/escapes/);
  });

  it("rejects external origins instead of silently loading an unrelated host", () => {
    expect(() => resolveManifestAsset("https://example.com/evil.js", base)).toThrow(/escapes/);
  });

  it("produces a complete Owlbear manifest with absolute same-release resource URLs", () => {
    const manifest = {
      name: "LENTE 3D",
      version: "1.1.2",
      manifest_version: 1,
      description: "Inspeção investigativa.",
      icon: "./lente3d.svg",
      background_url: "./background.html",
      action: {
        title: "Configurar LENTE 3D",
        icon: "./lente3d.svg",
        popover: "./index.html",
        width: 440,
        height: 640
      }
    };
    const result = normalizeOwlbearManifest(manifest, base, "1.1.3");
    expect(result.version).toBe("1.1.3");
    expect(result.icon).toBe(base + "lente3d.svg");
    expect(result.background_url).toBe(base + "background.html");
    expect(result.action.icon).toBe(base + "lente3d.svg");
    expect(result.action.popover).toBe(base + "index.html");
  });

  it("rejects an unsupported or incomplete manifest", () => {
    expect(() => normalizeOwlbearManifest({}, base, "1.1.3")).toThrow();
  });
});
