import OBR from "@owlbear-rodeo/sdk";
import "./styles/admin.css";
import { defaultPublicConfig, isValidModelAsset, readPublicConfig, type PublicPropConfig } from "./core/schema";
import { escapeHtml, getItemLabel, getRole, updatePublicConfig, showError } from "./core/obr";
import { PrivateStore } from "./core/private-store";

const root = document.querySelector<HTMLElement>("#app")!;
let props: any[] = [];
let selected: any | undefined;
let config: PublicPropConfig = defaultPublicConfig();
let savedLocalAsset = false;
let unsubscribeItems: (() => void) | undefined;

function renderShell(): void {
  root.innerHTML = `
    <div class="admin-shell">
      <header class="topbar">
        <div class="brand-mark">L3</div>
        <div class="brand-copy"><strong>LENTE 3D</strong><span>CONTROLE DE OBJETOS INVESTIGATIVOS</span></div>
        <span class="role-tag" id="role-tag">MESTRE</span>
      </header>
      <section class="admin-content">
        <div class="section-heading"><span class="eyebrow">ASSOCIAÇÃO</span><h1>Configurar prop</h1><p>Vincule um modelo ao item original da cena. O vínculo acompanha o ID do prop.</p></div>
        <label class="field-label" for="prop-select">Prop da cena</label>
        <select id="prop-select" class="control"><option value="">Carregando props…</option></select>
        <div id="config-form" class="form-area" hidden>
          <label class="field-label" for="investigative-name">Nome investigativo</label>
          <input id="investigative-name" class="control" maxlength="120" placeholder="Ex.: Canivete encontrado na cozinha" />
          <label class="field-label" for="prop-description">Descrição pública</label>
          <textarea id="prop-description" class="control textarea" rows="3" maxlength="4000" placeholder="Informações que podem ser vistas por jogadores autorizados."></textarea>
          <div class="divider"></div>
          <div class="field-head"><span class="field-label">MODELO 3D</span><span id="asset-state" class="muted-label">Sem modelo associado</span></div>
          <label class="field-label" for="asset-url">URL pública HTTPS (GLB / glTF)</label>
          <input id="asset-url" class="control" type="url" placeholder="https://…/evidencia.glb" />
          <div class="button-row"><button id="save-url" class="button button-secondary">Associar URL</button><button id="clear-asset" class="button button-quiet">Remover vínculo</button></div>
          <label class="field-label" for="asset-file">Preview local GLB</label>
          <input id="asset-file" class="control file-control" type="file" accept=".glb,model/gltf-binary" />
          <p class="field-help">O preview local aceita GLB autocontido e fica apenas neste navegador. GLTF com arquivos externos deve ser hospedado em HTTPS, com caminhos relativos e CORS habilitado.</p>
          <div class="divider"></div>
          <span class="field-label">PERMISSÕES DA MESA</span>
          <label class="check-row"><input id="allow-inspection" type="checkbox" /><span>Permitir que jogadores inspecionem este prop</span></label>
          <label class="check-row"><input id="allow-annotations" type="checkbox" /><span>Permitir que jogadores criem marcações públicas</span></label>
          <label class="check-row"><input id="allow-camera" type="checkbox" /><span>Permitir controle local de câmera aos jogadores</span></label>
          <div class="divider"></div>
          <span class="field-label">VISUALIZAÇÃO INICIAL</span>
          <label class="check-row"><input id="auto-rotate" type="checkbox" /><span>Iniciar com rotação automática</span></label>
          <div class="field-head"><label class="field-label" for="default-lighting">Preset de iluminação</label><label class="field-label" for="default-projection">Projeção</label></div>
          <div class="button-row">
            <select id="default-lighting" class="control"><option value="neutral">Neutra</option><option value="cool">Fria</option><option value="warm">Quente</option><option value="raking">Rasante</option><option value="contrast">Alto contraste</option></select>
            <select id="default-projection" class="control"><option value="perspective">Perspectiva</option><option value="orthographic">Ortográfica</option></select>
          </div>
          <label class="field-label" for="default-background">Fundo do viewport</label>
          <input id="default-background" class="control" type="color" value="#191a1b" />
          <div class="button-row save-row"><button id="save-config" class="button button-primary">Salvar configuração</button><span id="save-status" class="status-text" aria-live="polite"></span></div>
        </div>
        <div id="empty-state" class="empty-state"><span class="empty-symbol">—</span><strong>Nenhum prop selecionável</strong><p>Adicione um item à layer PROP na cena e reabra este painel.</p></div>
        <footer class="admin-footer">LENTE 3D · Dados compartilháveis no item; notas secretas permanecem no IndexedDB local do mestre.</footer>
      </section>
    </div>`;
  document.querySelector<HTMLSelectElement>("#prop-select")!.addEventListener("change", (event) => {
    const id = (event.currentTarget as HTMLSelectElement).value;
    selected = props.find((item) => item.id === id);
    if (selected) loadForm(selected);
  });
  document.querySelector<HTMLButtonElement>("#save-url")!.addEventListener("click", () => void associateUrl());
  document.querySelector<HTMLButtonElement>("#clear-asset")!.addEventListener("click", () => void clearAsset());
  document.querySelector<HTMLButtonElement>("#save-config")!.addEventListener("click", () => void saveConfig());
  document.querySelector<HTMLInputElement>("#asset-file")!.addEventListener("change", (event) => void storeLocalFile(event));
}

function fillPropSelect(): void {
  const select = document.querySelector<HTMLSelectElement>("#prop-select")!;
  select.innerHTML = props.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(getItemLabel(item))} · ${escapeHtml(String(item.id).slice(0, 8))}</option>`).join("");
  if (props.length) {
    selected = props[0];
    select.value = selected.id;
    loadForm(selected);
  }
  document.querySelector<HTMLElement>("#config-form")!.hidden = props.length === 0;
  document.querySelector<HTMLElement>("#empty-state")!.hidden = props.length > 0;
}

function loadForm(item: any): void {
  config = readPublicConfig(item.metadata);
  (document.querySelector<HTMLInputElement>("#investigative-name")!).value = config.investigativeName || getItemLabel(item);
  (document.querySelector<HTMLTextAreaElement>("#prop-description")!).value = config.description;
  (document.querySelector<HTMLInputElement>("#asset-url")!).value = config.asset.source === "url" ? config.asset.uri ?? "" : "";
  (document.querySelector<HTMLInputElement>("#allow-inspection")!).checked = config.sharingPolicy.allowPlayerInspection;
  (document.querySelector<HTMLInputElement>("#allow-annotations")!).checked = config.sharingPolicy.allowPlayerAnnotations;
  (document.querySelector<HTMLInputElement>("#allow-camera")!).checked = config.sharingPolicy.allowPlayerCameraControl;
  (document.querySelector<HTMLInputElement>("#auto-rotate")!).checked = config.viewerDefaults.autoRotate;
  (document.querySelector<HTMLSelectElement>("#default-lighting")!).value = config.viewerDefaults.lighting;
  (document.querySelector<HTMLSelectElement>("#default-projection")!).value = config.viewerDefaults.projection;
  (document.querySelector<HTMLInputElement>("#default-background")!).value = config.viewerDefaults.background;
  const assetState = document.querySelector<HTMLElement>("#asset-state")!;
  assetState.textContent = config.asset.source === "url" ? "URL compartilhável" : config.asset.source === "local" ? "Preview somente local" : "Sem modelo associado";
  document.querySelector<HTMLElement>("#save-status")!.textContent = "";
  savedLocalAsset = config.asset.source === "local";
}

function readForm(): PublicPropConfig {
  return {
    ...config,
    schemaVersion: 1,
    assetRevision: config.assetRevision || 1,
    investigativeName: document.querySelector<HTMLInputElement>("#investigative-name")!.value.trim(),
    description: document.querySelector<HTMLTextAreaElement>("#prop-description")!.value.trim(),
    sharingPolicy: {
      allowPlayerInspection: document.querySelector<HTMLInputElement>("#allow-inspection")!.checked,
      allowPlayerAnnotations: document.querySelector<HTMLInputElement>("#allow-annotations")!.checked,
      allowPlayerCameraControl: document.querySelector<HTMLInputElement>("#allow-camera")!.checked
    },
    viewerDefaults: {
      autoRotate: document.querySelector<HTMLInputElement>("#auto-rotate")!.checked,
      lighting: document.querySelector<HTMLSelectElement>("#default-lighting")!.value as PublicPropConfig["viewerDefaults"]["lighting"],
      background: document.querySelector<HTMLInputElement>("#default-background")!.value,
      projection: document.querySelector<HTMLSelectElement>("#default-projection")!.value as "perspective" | "orthographic"
    }
  };
}

async function persist(next: PublicPropConfig, message: string): Promise<void> {
  if (!selected) return;
  config = await updatePublicConfig(selected.id, (current) => ({
    ...current,
    assetRevision: next.assetRevision,
    investigativeName: next.investigativeName,
    description: next.description,
    asset: next.asset,
    sharingPolicy: next.sharingPolicy,
    viewerDefaults: next.viewerDefaults
  }));
  const fresh = await OBR.scene.items.getItems([selected.id]);
  selected = fresh[0] ?? selected;
  const status = document.querySelector<HTMLElement>("#save-status");
  if (status) status.textContent = message;
}

async function associateUrl(): Promise<void> {
  if (!selected) return;
  const url = document.querySelector<HTMLInputElement>("#asset-url")!.value.trim();
  if (!isValidModelAsset(url)) {
    const pathname = (() => { try { return new URL(url).pathname.toLowerCase(); } catch { return ""; } })();
    document.querySelector<HTMLElement>("#save-status")!.textContent = pathname.endsWith(".json")
      ? "Esse endereço aponta para um manifesto JSON, não para um modelo 3D. Use o link do manifesto apenas no cadastro da extensão do Owlbear."
      : "Informe uma URL HTTPS direta para um modelo GLB/GLTF. Manifestos JSON, páginas HTML, scripts e imagens não são modelos 3D.";
    return;
  }
  try {
    const previousLocalRevision = config.asset.source === "local" ? config.asset.revision : undefined;
    const next = readForm();
    next.assetRevision = (config.assetRevision || 0) + 1;
    next.asset = { source: "url", uri: url, label: url.split("/").pop() || "Modelo remoto" };
    await persist(next, "URL associada. Verifique o acesso CORS do servidor.");
    try { await PrivateStore.removeLocalAsset(selected.id, previousLocalRevision); } catch (cleanupError) {
      console.warn("LENTE 3D: não foi possível limpar o preview local anterior", cleanupError);
    }
    savedLocalAsset = false;
    document.querySelector<HTMLElement>("#asset-state")!.textContent = "URL compartilhável";
  } catch (error) { document.querySelector<HTMLElement>("#save-status")!.textContent = error instanceof Error ? error.message : "Falha ao associar URL."; }
}

async function storeLocalFile(event: Event): Promise<void> {
  if (!selected) return;
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const validName = /\.glb$/i.test(file.name);
  if (!validName || file.size > 100 * 1024 * 1024) {
    document.querySelector<HTMLElement>("#save-status")!.textContent = "Selecione um arquivo GLB autocontido de até 100 MB.";
    input.value = "";
    return;
  }
  const revision = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const previousLocalRevision = config.asset.source === "local" ? config.asset.revision : undefined;
  try {
    await PrivateStore.saveLocalAsset(selected.id, revision, file);
    try {
      const next = readForm();
      next.assetRevision = (config.assetRevision || 0) + 1;
      next.asset = { source: "local", label: file.name, revision };
      await persist(next, "Preview local salvo neste navegador; não compartilhado com a sala.");
    } catch (saveError) {
      await PrivateStore.removeLocalAsset(selected.id, revision);
      throw saveError;
    }
    try { await PrivateStore.removeLocalAsset(selected.id, previousLocalRevision); } catch (cleanupError) {
      console.warn("LENTE 3D: não foi possível limpar o preview local anterior", cleanupError);
    }
    document.querySelector<HTMLElement>("#asset-state")!.textContent = "Preview somente local";
    savedLocalAsset = true;
  } catch (error) { document.querySelector<HTMLElement>("#save-status")!.textContent = error instanceof Error ? error.message : "Falha ao guardar arquivo local."; }
}

async function clearAsset(): Promise<void> {
  if (!selected) return;
  try {
    const previousLocalRevision = config.asset.source === "local" ? config.asset.revision : undefined;
    const next = readForm();
    next.assetRevision = (config.assetRevision || 0) + 1;
    next.asset = { source: "none" };
    await persist(next, "Vínculo removido.");
    try { await PrivateStore.removeLocalAsset(selected.id, previousLocalRevision); } catch (cleanupError) {
      console.warn("LENTE 3D: não foi possível limpar o preview local removido", cleanupError);
    }
    document.querySelector<HTMLInputElement>("#asset-url")!.value = "";
    document.querySelector<HTMLElement>("#asset-state")!.textContent = "Sem modelo associado";
    savedLocalAsset = false;
  } catch (error) { document.querySelector<HTMLElement>("#save-status")!.textContent = error instanceof Error ? error.message : "Falha ao remover modelo."; }
}

async function saveConfig(): Promise<void> {
  if (!selected) return;
  try {
    const next = readForm();
    if (config.asset.source === "local" && savedLocalAsset) next.asset = config.asset;
    else if (config.asset.source === "url") next.asset = config.asset;
    await persist(next, "Configuração salva no metadata do prop.");
  } catch (error) { document.querySelector<HTMLElement>("#save-status")!.textContent = error instanceof Error ? error.message : "Falha ao salvar configuração."; }
}

async function boot(): Promise<void> {
  if (!OBR.isAvailable) {
    renderShell();
    showError(root, "Abra no Owlbear Rodeo", "O painel administrativo precisa ser executado dentro de uma sala Owlbear para acessar os props.");
    return;
  }
  OBR.onReady(async () => {
    try {
      const role = await getRole();
      renderShell();
      if (role !== "GM") {
        showError(root, "Acesso restrito ao mestre", "A associação de modelos e as políticas de publicação só podem ser alteradas pelo mestre.");
        return;
      }
      const tag = document.querySelector<HTMLElement>("#role-tag");
      if (tag) tag.textContent = "MESTRE";
      props = await OBR.scene.items.getItems((item) => item.layer === "PROP");
      fillPropSelect();
      unsubscribeItems = OBR.scene.items.onChange((items) => {
        const oldId = selected?.id;
        props = items.filter((item) => item.layer === "PROP");
        const select = document.querySelector<HTMLSelectElement>("#prop-select")!;
        const preserved = oldId ? props.find((item) => item.id === oldId) : undefined;
        select.innerHTML = props.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(getItemLabel(item))} · ${escapeHtml(String(item.id).slice(0, 8))}</option>`).join("");
        if (preserved) {
          // Preserve the current form values while refreshing the persisted base state.
          selected = preserved;
          config = readPublicConfig(preserved.metadata);
          savedLocalAsset = config.asset.source === "local";
          select.value = preserved.id;
        } else {
          selected = props[0];
          if (selected) {
            select.value = selected.id;
            loadForm(selected);
          }
        }
        document.querySelector<HTMLElement>("#config-form")!.hidden = props.length === 0;
        document.querySelector<HTMLElement>("#empty-state")!.hidden = props.length > 0;
      });
    } catch (error) { showError(root, "Falha ao inicializar", error instanceof Error ? error.message : "Erro desconhecido ao acessar a cena."); }
  });
}

window.addEventListener("pagehide", () => {
  unsubscribeItems?.();
  unsubscribeItems = undefined;
}, { once: true });

void boot();
