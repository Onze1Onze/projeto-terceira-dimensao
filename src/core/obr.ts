import OBR from "@owlbear-rodeo/sdk";
import { ITEM_METADATA_KEY, readPublicConfig, type PublicPropConfig } from "./schema";

export async function getRole(): Promise<"GM" | "PLAYER"> {
  return OBR.player.getRole();
}

export async function getProp(propId: string): Promise<any | undefined> {
  if (!(await OBR.scene.isReady())) throw new Error("A cena do Owlbear ainda não está pronta.");
  const items = await OBR.scene.items.getItems([propId]);
  const item = items.find((candidate) => candidate.id === propId);
  if (!item || item.layer !== "PROP") return undefined;
  return item;
}

export async function updatePublicConfig(
  propId: string,
  updater: (current: PublicPropConfig) => PublicPropConfig
): Promise<PublicPropConfig> {
  if (!(await OBR.scene.isReady())) throw new Error("A cena do Owlbear ainda não está pronta.");
  let updatedConfig: PublicPropConfig | undefined;
  await OBR.scene.items.updateItems(
    (candidate) => candidate.id === propId && candidate.layer === "PROP",
    (items) => {
      const target = items.find((candidate) => candidate.id === propId);
      if (!target) throw new Error("O prop não existe mais na cena.");
      const next = updater(readPublicConfig(target.metadata));
      target.metadata = target.metadata ?? {};
      target.metadata[ITEM_METADATA_KEY] = { ...next, schemaVersion: 1 };
      updatedConfig = readPublicConfig(target.metadata);
    }
  );
  if (!updatedConfig) throw new Error("Não foi possível atualizar os metadados do prop.");
  return updatedConfig;
}

export async function savePublicConfig(propId: string, config: PublicPropConfig): Promise<void> {
  await updatePublicConfig(propId, () => config);
}

export async function getPublicConfig(propId: string): Promise<PublicPropConfig> {
  const item = await getProp(propId);
  if (!item) throw new Error("Prop não encontrado ou não pertence à layer PROP.");
  return readPublicConfig(item.metadata);
}

export function getItemLabel(item: any): string {
  return typeof item.name === "string" && item.name.trim() ? item.name.trim() : `Prop ${String(item.id).slice(0, 8)}`;
}

export function showError(root: HTMLElement, title: string, message: string): void {
  root.innerHTML = `<section class="state-panel"><div class="eyebrow">LENTE 3D / ERRO</div><h2>${escapeHtml(title)}</h2><p>${escapeHtml(message)}</p></section>`;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}
