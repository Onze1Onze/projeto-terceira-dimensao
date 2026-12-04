import OBR from "@owlbear-rodeo/sdk";
import { EXTENSION_ID, readPublicConfig } from "./core/schema";

const MENU_ID = `${EXTENSION_ID}/inspect-context-menu`;
let initialized = false;

async function registerContextMenu(): Promise<void> {
  if (initialized) return;
  initialized = true;
  try {
    await OBR.contextMenu.remove(MENU_ID).catch(() => undefined);
    await OBR.contextMenu.create({
      id: MENU_ID,
      icons: [{
        icon: new URL("./inspect.svg", window.location.href).toString(),
        label: "Inspecionar em 3D",
        filter: {
          min: 1,
          max: 1,
          roles: ["GM", "PLAYER"],
          every: [{ key: "layer", value: "PROP" }]
        }
      }],
      async onClick(context) {
        try {
          if (!Array.isArray(context.items) || context.items.length !== 1) {
            throw new Error("Selecione exatamente um prop para iniciar a inspeção.");
          }
          const selected = context.items[0];
          const current = await OBR.scene.items.getItems([selected.id]);
          const item = current.find((candidate) => candidate.id === selected.id);
          if (!item || item.layer !== "PROP") throw new Error("O prop selecionado não está mais disponível na cena.");
          const role = await OBR.player.getRole();
          const config = readPublicConfig(item.metadata);
          const accessDenied = role !== "GM" && !config.sharingPolicy.allowPlayerInspection;
          const url = new URL("./viewer.html", window.location.href);
          url.searchParams.set("propId", item.id);
          if (accessDenied) url.searchParams.set("access", "denied");
          await OBR.modal.open({
            id: `${EXTENSION_ID}/viewer-modal`,
            url: url.toString(),
            fullScreen: true
          });
        } catch (error) {
          console.error("LENTE 3D: não foi possível abrir a inspeção", error);
          const url = new URL("./viewer.html", window.location.href);
          url.searchParams.set("error", error instanceof Error ? error.message : "Falha ao abrir o visualizador.");
          await OBR.modal.open({ id: `${EXTENSION_ID}/viewer-modal`, url: url.toString(), width: 560, height: 360 });
        }
      }
    });
  } catch (error) {
    initialized = false;
    console.error("LENTE 3D: falha no registro do menu contextual", error);
  }
}

if (OBR.isAvailable) {
  OBR.onReady(() => void registerContextMenu());
}
