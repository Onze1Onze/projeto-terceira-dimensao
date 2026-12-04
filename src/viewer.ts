import OBR, { isImage } from "@owlbear-rodeo/sdk";
import { SceneController } from "./three/scene-controller";
import {
  BROADCAST_CHANNEL,
  EXTENSION_ID,
  isValidModelAsset,
  readPublicConfig,
  type PublicPropConfig
} from "./core/schema";
import { PrivateStore } from "./core/private-store";
import { getRole, getProp } from "./core/obr";
import "./styles/viewer.css";

const VIEWER_MODAL_ID = EXTENSION_ID + "/viewer-modal";
const root = document.querySelector<HTMLElement>("#app")!;
const query = new URLSearchParams(window.location.search);
const propId = query.get("propId");

let role: "GM" | "PLAYER" = "PLAYER";
let item: any;
let config: PublicPropConfig;
let controller: SceneController | undefined;
let displayMode: "3D" | "2.5D" | "NONE" = "NONE";
let privateAssetUrl: string | undefined;
let unsubscribeItems: (() => void) | undefined;
let unsubscribeBroadcast: (() => void) | undefined;
let assetLoadGeneration = 0;

function renderViewer(): void {
  const shell = document.createElement("main");
  shell.className = "viewer-shell";

  const backButton = document.createElement("button");
  backButton.id = "viewer-back";
  backButton.className = "viewer-back";
  backButton.type = "button";
  backButton.textContent = "← Voltar";
  backButton.setAttribute("aria-label", "Voltar para a mesa");
  backButton.title = "Voltar para a mesa";
  backButton.addEventListener("click", closeViewer);

  const viewport = document.createElement("div");
  viewport.id = "viewport";
  viewport.className = "viewport";
  viewport.setAttribute("aria-label", "Visualizador tridimensional");

  shell.append(backButton, viewport);
  root.replaceChildren(shell);
}

function closeViewer(): void {
  if (!OBR.isAvailable) {
    window.history.back();
    return;
  }

  OBR.onReady(() => {
    void OBR.modal.close(VIEWER_MODAL_ID).catch((error) => {
      console.error("LENTE 3D: não foi possível fechar o visualizador.", error);
    });
  });
}

async function boot(): Promise<void> {
  renderViewer();

  if (!propId) {
    console.error("LENTE 3D: a rota do visualizador não recebeu o ID do prop.");
    return;
  }
  if (query.get("error")) {
    console.error("LENTE 3D: não foi possível abrir o visualizador:", query.get("error"));
    return;
  }
  if (query.get("access") === "denied") {
    console.warn("LENTE 3D: a inspeção deste prop não está autorizada.");
    return;
  }
  if (!OBR.isAvailable) {
    console.error("LENTE 3D: o visualizador precisa ser executado dentro de uma sala Owlbear Rodeo.");
    return;
  }

  OBR.onReady(async () => {
    try {
      role = await getRole();
      item = await getProp(propId);
      if (!item || item.layer !== "PROP") {
        throw new Error("O prop não foi encontrado ou não pertence mais à layer PROP.");
      }

      config = readPublicConfig(item.metadata);
      if (role !== "GM" && !config.sharingPolicy.allowPlayerInspection) {
        throw new Error("O mestre desabilitou a inspeção deste prop para jogadores.");
      }

      installSubscriptions();
      await loadAsset();
    } catch (error) {
      console.error(
        "LENTE 3D: falha ao inicializar o visualizador.",
        error instanceof Error ? error.message : error
      );
    }
  });
}

async function loadAsset(): Promise<void> {
  const generation = ++assetLoadGeneration;
  const activeConfig = config;
  const previousController = controller;
  controller = undefined;
  previousController?.dispose();
  privateAssetUrl = undefined;
  displayMode = "NONE";

  const mount = document.querySelector<HTMLElement>("#viewport");
  if (!mount) return;

  const activeController = new SceneController(mount, activeConfig.viewerDefaults.background);
  controller = activeController;
  activeController.onContextLost = () => {
    console.error("LENTE 3D: o contexto WebGL foi perdido.");
  };
  activeController.setLighting(activeConfig.viewerDefaults.lighting);
  activeController.setAutoRotate(activeConfig.viewerDefaults.autoRotate);
  activeController.setProjection(activeConfig.viewerDefaults.projection);
  activeController.setOrbitEnabled(
    role === "GM" || activeConfig.sharingPolicy.allowPlayerCameraControl
  );

  let assetError = "";

  try {
    if (activeConfig.asset.source === "url" && activeConfig.asset.uri) {
      if (!isValidModelAsset(activeConfig.asset.uri)) {
        const pathname = (() => {
          try {
            return new URL(activeConfig.asset.uri!).pathname.toLowerCase();
          } catch {
            return "";
          }
        })();

        if (pathname.endsWith(".json")) {
          throw new Error("O endereço associado é um manifesto JSON, não um modelo GLB/GLTF.");
        }
        throw new Error("A URL do asset não aponta para um modelo GLB/GLTF válido.");
      }

      const loaded = await activeController.loadGLTF(activeConfig.asset.uri);
      if (generation !== assetLoadGeneration) {
        activeController.dispose();
        return;
      }
      displayMode = "3D";
      console.info("LENTE 3D: modelo remoto carregado.", loaded.meshCount, "meshes.");
    } else if (activeConfig.asset.source === "bundled" && activeConfig.asset.uri) {
      const url = new URL(activeConfig.asset.uri, window.location.href).toString();
      const loaded = await activeController.loadGLTF(url);
      if (generation !== assetLoadGeneration) {
        activeController.dispose();
        return;
      }
      displayMode = "3D";
      console.info("LENTE 3D: modelo embarcado carregado.", loaded.meshCount, "meshes.");
    } else if (activeConfig.asset.source === "local" && role === "GM") {
      const file = await PrivateStore.getLocalAsset(propId!, activeConfig.asset.revision);
      if (generation !== assetLoadGeneration) {
        activeController.dispose();
        return;
      }
      if (!file) {
        throw new Error("O arquivo de preview local não está disponível neste navegador.");
      }

      privateAssetUrl = URL.createObjectURL(file);
      activeController.setLocalAssetUrl(privateAssetUrl);
      await activeController.loadGLTF(privateAssetUrl);
      if (generation !== assetLoadGeneration) {
        activeController.dispose();
        return;
      }
      displayMode = "3D";
      console.info("LENTE 3D: preview local carregado.");
    } else if (activeConfig.asset.source === "local" && role !== "GM") {
      assetError = "O modelo local do mestre não está disponível para os jogadores.";
    }
  } catch (error) {
    if (generation !== assetLoadGeneration) {
      activeController.dispose();
      return;
    }
    assetError = error instanceof Error ? error.message : "Falha ao carregar o modelo 3D.";
    console.error("LENTE 3D: falha ao carregar o asset.", error);
  }

  if (generation !== assetLoadGeneration) {
    activeController.dispose();
    return;
  }

  if (displayMode !== "3D" && isImage(item) && item.image?.url) {
    try {
      await activeController.loadImage(item.image.url);
      if (generation !== assetLoadGeneration) {
        activeController.dispose();
        return;
      }
      displayMode = "2.5D";
      console.info("LENTE 3D: usando a imagem 2D do prop como fallback 2.5D.");
    } catch (error) {
      if (generation !== assetLoadGeneration) {
        activeController.dispose();
        return;
      }
      assetError = (assetError ? assetError + " " : "") +
        "A imagem 2D também não pôde ser carregada: " +
        (error instanceof Error ? error.message : "erro de textura.");
    }
  }

  if (generation !== assetLoadGeneration || controller !== activeController) {
    activeController.dispose();
    return;
  }

  activeController.setModelTransform(activeConfig.modelTransform);
  activeController.setTransformMode("inspect");
  activeController.setOrbitEnabled(
    role === "GM" || activeConfig.sharingPolicy.allowPlayerCameraControl
  );
  activeController.setHotspots([]);

  if (displayMode === "NONE") {
    console.error(
      "LENTE 3D: nenhum modelo ou imagem compatível foi carregado.",
      assetError || "Nenhum asset foi associado a este prop."
    );
  }
}

function assetIdentity(value: PublicPropConfig): string {
  return JSON.stringify([
    value.asset.source,
    value.asset.uri ?? "",
    value.asset.revision ?? ""
  ]);
}

function installSubscriptions(): void {
  unsubscribeItems = OBR.scene.items.onChange((items) => {
    const updated = items.find((candidate) =>
      candidate.id === propId && candidate.layer === "PROP"
    );

    if (!updated) {
      assetLoadGeneration += 1;
      controller?.dispose();
      controller = undefined;
      console.warn("LENTE 3D: o prop foi removido da cena.");
      return;
    }

    const nextConfig = readPublicConfig(updated.metadata);
    if (JSON.stringify(nextConfig) === JSON.stringify(config)) {
      item = updated;
      return;
    }

    const previousConfig = config;
    const assetChanged = assetIdentity(previousConfig) !== assetIdentity(nextConfig);
    item = updated;
    config = nextConfig;

    if (role !== "GM" && !nextConfig.sharingPolicy.allowPlayerInspection) {
      assetLoadGeneration += 1;
      controller?.dispose();
      controller = undefined;
      console.warn("LENTE 3D: a permissão de inspeção foi revogada.");
      closeViewer();
      return;
    }

    if (assetChanged) {
      void loadAsset();
      return;
    }

    if (JSON.stringify(previousConfig.modelTransform) !== JSON.stringify(nextConfig.modelTransform)) {
      controller?.setModelTransform(nextConfig.modelTransform);
    }
    if (previousConfig.viewerDefaults.lighting !== nextConfig.viewerDefaults.lighting) {
      controller?.setLighting(nextConfig.viewerDefaults.lighting);
    }
    if (previousConfig.viewerDefaults.background !== nextConfig.viewerDefaults.background) {
      controller?.setBackground(nextConfig.viewerDefaults.background);
    }
    if (previousConfig.viewerDefaults.autoRotate !== nextConfig.viewerDefaults.autoRotate) {
      controller?.setAutoRotate(nextConfig.viewerDefaults.autoRotate);
    }
    if (previousConfig.viewerDefaults.projection !== nextConfig.viewerDefaults.projection) {
      controller?.setProjection(nextConfig.viewerDefaults.projection);
    }

    controller?.setOrbitEnabled(
      role === "GM" || nextConfig.sharingPolicy.allowPlayerCameraControl
    );
  });

  unsubscribeBroadcast = OBR.broadcast.onMessage(BROADCAST_CHANNEL, (event) => {
    const data = event.data as any;
    if (!data || data.version !== 1 || data.type !== "camera" || data.propId !== propId || !data.state) {
      return;
    }
    if (!validCameraState(data.state)) return;
    controller?.applyCameraState(data.state);
  });

  window.addEventListener("beforeunload", cleanup, { once: true });
}

function validCameraState(value: any): boolean {
  return value &&
    Array.isArray(value.position) &&
    value.position.length === 3 &&
    value.position.every(Number.isFinite) &&
    Array.isArray(value.target) &&
    value.target.length === 3 &&
    value.target.every(Number.isFinite) &&
    (value.projection === "perspective" || value.projection === "orthographic");
}

function cleanup(): void {
  unsubscribeItems?.();
  unsubscribeBroadcast?.();
  controller?.dispose();
  controller = undefined;
  privateAssetUrl = undefined;
}

void boot();
