import { describe, expect, it } from "vitest";
import { defaultPublicConfig, isValidHttpsAsset, isValidModelAsset, readPublicConfig, ITEM_METADATA_KEY } from "../src/core/schema";

describe("public prop schema", () => {
  it("provides safe defaults for an unconfigured prop", () => {
    const config = readPublicConfig({});
    expect(config.schemaVersion).toBe(1);
    expect(config.asset.source).toBe("none");
    expect(config.publicHotspots).toEqual([]);
    expect(config.sharingPolicy.allowPlayerInspection).toBe(false);
    expect(config.sharingPolicy.allowPlayerCameraControl).toBe(true);
    expect(config.modelTransform).toEqual({ position: [0, 0, 0], rotationDeg: [0, 0, 0], scale: [1, 1, 1] });
  });

  it("preserves only valid published hotspots", () => {
    const config = defaultPublicConfig();
    const raw = {
      [ITEM_METADATA_KEY]: {
        ...config,
        publicHotspots: [
          { id: "safe", position: [0, 1, 2], category: "blood", title: "Pista", description: "Pública", status: "revealed", color: "#d5a75e", createdAt: 1, author: "Mestre" },
          { id: "invalid", position: [0, "x", 2], category: "blood", title: "Pista", description: "", status: "revealed", color: "#d5a75e", createdAt: 1, author: "Mestre" },
          { id: "draft", position: [0, 0, 0], category: "blood", title: "Segredo", description: "", status: "draft", color: "#d5a75e", createdAt: 1, author: "Mestre" }
        ]
      }
    };
    expect(readPublicConfig(raw).publicHotspots).toHaveLength(1);
    expect(readPublicConfig(raw).publicHotspots[0].id).toBe("safe");
  });

  it("sanitizes persisted object transforms", () => {
    const config = readPublicConfig({
      [ITEM_METADATA_KEY]: {
        ...defaultPublicConfig(),
        modelTransform: { position: [2, 3, 4], rotationDeg: [0, 90, 360], scale: [2, 0, 4] }
      }
    });
    expect(config.modelTransform).toEqual({ position: [2, 3, 4], rotationDeg: [0, 90, 360], scale: [1, 1, 1] });
  });

  it("accepts only public HTTPS asset URLs", () => {
    expect(isValidHttpsAsset("https://cdn.example.com/prop.glb")).toBe(true);
    expect(isValidHttpsAsset("http://cdn.example.com/prop.glb")).toBe(false);
    expect(isValidHttpsAsset("https://user:pass@example.com/prop.glb")).toBe(false);
    expect(isValidHttpsAsset("not a url")).toBe(false);
  });

  it("rejects manifest and document URLs as 3D model assets", () => {
    expect(isValidModelAsset("https://cdn.example.com/prop.glb")).toBe(true);
    expect(isValidModelAsset("https://cdn.example.com/scene.gltf?download=1")).toBe(true);
    expect(isValidModelAsset("https://cdn.example.com/model/123")).toBe(true);
    expect(isValidModelAsset("https://cdn.example.com/manifest.json")).toBe(false);
    expect(isValidModelAsset("https://cdn.example.com/index.html")).toBe(false);
    expect(isValidModelAsset("https://cdn.example.com/texture.png")).toBe(false);
    expect(isValidModelAsset("http://cdn.example.com/prop.glb")).toBe(false);
  });
});
