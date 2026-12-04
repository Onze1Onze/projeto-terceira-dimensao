import OBR, { isImage } from "@owlbear-rodeo/sdk";
import * as THREE from "three";
import "./styles/viewer.css";
import { SceneController } from "./three/scene-controller";
import { CATEGORY_LABELS, BROADCAST_CHANNEL, defaultPrivateData, isValidModelAsset, readPublicConfig, type EvidenceCategory, type PrivateHotspot, type PublicHotspot, type PublicPropConfig } from "./core/schema";
import { PrivateStore } from "./core/private-store";
import { escapeHtml, getItemLabel, getRole, getProp, updatePublicConfig, showError } from "./core/obr";

const root = document.querySelector<HTMLElement>("#app")!;
const query = new URLSearchParams(window.location.search);
const propId = query.get("propId");
let role: "GM" | "PLAYER" = "PLAYER";
let playerName = "";
let item: any;
let config: PublicPropConfig;
let privateData = defaultPrivateData();
let controller: SceneController | undefined;
let displayMode: "3D" | "2.5D" | "NONE" = "NONE";
let interactionMode: "idle" | "add" | "measure" | "calibrate" = "idle";
let measureStart: { world: [number, number, number]; local: [number, number, number] } | undefined;
let selectedEvidenceId: string | undefined;
let selectedEvidenceSource: "private" | "public" = "private";
let isPlayerAnnotation = false;
let privateAssetUrl: string | undefined;
let unsubscribeItems: (() => void) | undefined;
let unsubscribeBroadcast: (() => void) | undefined;
let viewerObserver: MutationObserver | undefined;
let pointerStart: { x: number; y: number } | undefined;
let assetLoadGeneration = 0;

const categoryOptions = Object.entries(CATEGORY_LABELS).map(([value, label]) => `<option value="${value}">${escapeHtml(label)}</option>`).join("");

function renderViewer(): void {
  root.innerHTML = `
    <div class="viewer-shell">
      <header class="viewer-topbar">
        <div class="brand-mark">L3</div>
        <div class="viewer-title"><strong id="prop-title">LENTE 3D</strong><span id="prop-subtitle">INSPEÇÃO DE EVIDÊNCIA</span></div>
        <div class="header-status"><span id="mode-tag" class="mode-tag">CARREGANDO</span><span id="role-tag" class="role-tag">${role === "GM" ? "MESTRE" : "JOGADOR"}</span></div>
      </header>
      <div class="viewer-workspace">
        <section class="viewport-column">
          <div class="viewport-toolbar">
            <div class="tool-group">
              <button class="tool-button" data-action="reset" title="Centralizar modelo">Centralizar</button>
              <button class="tool-button" data-action="auto" title="Rotação automática">Giro</button>
              <button class="tool-button" data-action="wire" title="Alternar wireframe">Wireframe</button>
              <button class="tool-button" data-action="measure" title="Medir distância">Medir</button><button class="tool-button" data-action="calibrate" title="Calibrar escala física">Calibrar</button>
              <button class="tool-button" data-action="screenshot" title="Capturar viewport">Captura</button>
            </div>
            <div class="tool-group tool-group-right">
              <button class="tool-button" data-view="front">Frente</button>
              <button class="tool-button" data-view="back">Trás</button>
              <button class="tool-button" data-view="left">Esq.</button>
              <button class="tool-button" data-view="right">Dir.</button>
              <button class="tool-button" data-view="top">Topo</button>
              <button class="tool-button" data-action="projection">Perspectiva</button>
            </div>
          </div>
          <div id="transform-toolbar" class="transform-toolbar">
            <div class="transform-heading"><strong>OBJETO 3D</strong><span>GIZMOS DE MANIPULAÇÃO</span></div>
            <div class="transform-modes">
              <button class="tool-button is-active" data-transform-mode="inspect">Inspecionar</button>
              <button class="tool-button" data-transform-mode="translate">Mover</button>
              <button class="tool-button" data-transform-mode="rotate">Rotacionar</button>
              <button class="tool-button" data-transform-mode="scale">Escalar</button>
            </div>
            <div class="transform-options">
              <label class="compact-control">Espaço <select id="transform-space"><option value="local">Local</option><option value="world">Mundo</option></select></label>
              <label class="axis-toggle"><input type="checkbox" id="axis-x" checked /><span>X</span></label>
              <label class="axis-toggle"><input type="checkbox" id="axis-y" checked /><span>Y</span></label>
              <label class="axis-toggle"><input type="checkbox" id="axis-z" checked /><span>Z</span></label>
              <button id="reset-transform" class="tool-button">Reset objeto</button>
              <button id="save-transform" class="tool-button transform-save">Salvar transformação</button>
            </div>
          </div>
          <div class="viewport-frame">
            <div id="viewport" class="viewport"></div>
            <div id="viewport-empty" class="viewport-empty"><div class="empty-cross">＋</div><strong>Sem geometria 3D associada</strong><p>Associe um arquivo GLB/GLTF no painel do mestre ou utilize a imagem 2D do prop como referência planar.</p></div>
            <div id="viewport-hint" class="viewport-hint">Arraste para orbitar · Scroll para zoom · Clique em uma superfície para marcar vestígios</div>
            <div id="measure-readout" class="measure-readout" hidden></div>
          </div>
          <div class="viewport-controls">
            <label class="compact-control">Iluminação <select id="lighting-select"><option value="neutral">Neutra</option><option value="cool">Fria</option><option value="warm">Quente</option><option value="raking">Rasante</option><option value="contrast">Alto contraste</option></select></label>
            <label class="compact-control">Exposição <input id="exposure" type="range" min="0.3" max="2.2" step="0.05" value="1" /></label>
            <label class="compact-control">Explodir componentes <input id="explode" type="range" min="0" max="1" step="0.05" value="0" /></label>
            <button id="cutaway-button" class="tool-button" data-action="cutaway">Plano de corte</button>
            <label id="cutaway-offset-label" class="compact-control" hidden>Posição <input id="cutaway-offset" type="range" min="-1" max="1" step="0.02" value="0" /></label>
          </div>
          <div id="asset-diagnostic" class="asset-diagnostic" role="status"></div>
        </section>
        <aside class="inspection-panel">
          <nav class="panel-tabs"><button class="panel-tab is-active" data-tab="evidence">Vestígios</button><button class="panel-tab" data-tab="components">Componentes</button><button class="panel-tab" data-tab="notes">Anotações</button></nav>
          <section class="panel-content" data-panel="evidence">
            <div class="panel-section-head"><div><span class="eyebrow">REGISTRO FORENSE</span><h2>Evidências</h2></div><button id="add-evidence" class="button button-small button-primary">＋ Marcar</button></div>
            <div id="evidence-list" class="evidence-list"></div>
            <div id="evidence-editor" class="evidence-editor" hidden>
              <div class="editor-heading"><span class="eyebrow">DETALHE DO VESTÍGIO</span><button id="close-editor" class="icon-button" aria-label="Fechar detalhe">×</button></div>
              <label class="field-label" for="evidence-title">Título</label>
              <input id="evidence-title" class="panel-input" maxlength="120" />
              <label class="field-label" for="evidence-category">Categoria</label>
              <select id="evidence-category" class="panel-input">${categoryOptions}</select>
              <label class="field-label" for="evidence-description">Descrição pública</label>
              <textarea id="evidence-description" class="panel-input" rows="4" maxlength="3000"></textarea>
              <div id="private-note-wrap">
                <label class="field-label" for="evidence-private">Nota privada do mestre</label>
                <textarea id="evidence-private" class="panel-input" rows="3" maxlength="5000" placeholder="Visível somente neste navegador do mestre."></textarea>
              </div>
              <div class="editor-actions"><button id="save-evidence" class="button button-primary">Salvar</button><button id="publish-evidence" class="button button-secondary">Revelar</button><button id="delete-evidence" class="button button-danger">Excluir</button></div>
              <div id="evidence-status" class="status-text" aria-live="polite"></div>
            </div>
            <div class="panel-footnote">Marcadores são vinculados às coordenadas locais do modelo. Em 2.5D, ficam restritos ao plano da imagem.</div>
          </section>
          <section class="panel-content" data-panel="components" hidden>
            <div class="panel-section-head"><div><span class="eyebrow">ESTRUTURA DO ASSET</span><h2>Componentes</h2></div></div>
            <div id="component-list" class="component-list"><p class="muted-copy">Carregue um GLB/GLTF com componentes separados para inspecionar a hierarquia.</p></div>
            <div id="animation-controls" class="animation-controls" hidden><label class="field-label" for="animation-select">Animação do modelo</label><select id="animation-select" class="panel-input"></select><div class="button-row"><button id="play-animation" class="button button-secondary">Reproduzir</button><button id="pause-animation" class="button button-quiet">Pausar</button></div><label class="field-label" for="animation-speed">Velocidade <input id="animation-speed" type="range" min="0.25" max="2" step="0.05" value="1" /></label></div>
          </section>
          <section class="panel-content" data-panel="notes" hidden>
            <div class="panel-section-head"><div><span class="eyebrow">CADERNO DE INVESTIGAÇÃO</span><h2>Anotações</h2></div></div>
            <label class="field-label" for="object-notes">Notas gerais ${role === "GM" ? "(privadas neste dispositivo)" : "(locais deste navegador)"}</label>
            <textarea id="object-notes" class="panel-input notes-area" rows="10" placeholder="Registre observações sobre o objeto…"></textarea>
            <label class="field-label" for="object-tags">Tags separadas por vírgula</label>
            <input id="object-tags" class="panel-input" placeholder="arma, cena do crime, sangue" />
            <button id="save-notes" class="button button-primary full-width">Salvar anotações locais</button>
            <p class="panel-footnote">Essas notas não são transmitidas aos participantes. A persistência é local ao navegador; não sincroniza entre dispositivos.</p>
          </section>
          <footer class="panel-footer"><button id="share-perspective" class="button button-quiet">Compartilhar perspectiva</button><button id="export-report" class="button button-quiet">Exportar ficha</button><span id="viewer-status" class="status-text"></span></footer>
        </aside>
      </div>
    </div>`;
  wireUI();
}

function wireUI(): void {
  root.querySelectorAll<HTMLElement>("[data-action]").forEach((button) => button.addEventListener("click", () => void handleAction(button.dataset.action ?? "")));
  root.querySelectorAll<HTMLElement>("[data-view]").forEach((button) => button.addEventListener("click", () => controller?.cameraPreset(button.dataset.view as "front" | "back" | "left" | "right" | "top")));
  root.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((button) => button.addEventListener("click", () => setTab(button.dataset.tab ?? "evidence")));
  root.querySelectorAll<HTMLButtonElement>("[data-transform-mode]").forEach((button) => button.addEventListener("click", () => {
    setObjectTransformMode(button.dataset.transformMode as "inspect" | "translate" | "rotate" | "scale");
  }));
  document.querySelector<HTMLSelectElement>("#transform-space")!.addEventListener("change", (event) => controller?.setTransformSpace((event.currentTarget as HTMLSelectElement).value as "local" | "world"));
  for (const axis of ["x", "y", "z"] as const) {
    document.querySelector<HTMLInputElement>(`#axis-${axis}`)!.addEventListener("change", () => {
      controller?.setTransformAxes(
        document.querySelector<HTMLInputElement>("#axis-x")!.checked,
        document.querySelector<HTMLInputElement>("#axis-y")!.checked,
        document.querySelector<HTMLInputElement>("#axis-z")!.checked
      );
    });
  }
  document.querySelector<HTMLButtonElement>("#reset-transform")!.addEventListener("click", () => {
    controller?.resetModelTransform();
    setStatus("Transformação 3D reiniciada. Use Salvar transformação para persistir para a mesa.");
  });
  document.querySelector<HTMLButtonElement>("#save-transform")!.addEventListener("click", () => void saveObjectTransform());
  document.querySelector<HTMLButtonElement>("#add-evidence")!.addEventListener("click", () => startAddEvidence());
  document.querySelector<HTMLButtonElement>("#close-editor")!.addEventListener("click", closeEvidenceEditor);
  document.querySelector<HTMLButtonElement>("#save-evidence")!.addEventListener("click", () => void saveEvidence());
  document.querySelector<HTMLButtonElement>("#publish-evidence")!.addEventListener("click", () => void togglePublishEvidence());
  document.querySelector<HTMLButtonElement>("#delete-evidence")!.addEventListener("click", () => void deleteEvidence());
  document.querySelector<HTMLButtonElement>("#save-notes")!.addEventListener("click", () => void saveNotes());
  document.querySelector<HTMLButtonElement>("#export-report")!.addEventListener("click", exportReport);
  document.querySelector<HTMLButtonElement>("#share-perspective")!.addEventListener("click", () => void sharePerspective());
  document.querySelector<HTMLSelectElement>("#lighting-select")!.addEventListener("change", (event) => controller?.setLighting((event.currentTarget as HTMLSelectElement).value as any));
  document.querySelector<HTMLInputElement>("#exposure")!.addEventListener("input", (event) => controller?.setExposure(Number((event.currentTarget as HTMLInputElement).value)));
  document.querySelector<HTMLInputElement>("#explode")!.addEventListener("input", (event) => controller?.setExploded(Number((event.currentTarget as HTMLInputElement).value)));
  document.querySelector<HTMLInputElement>("#cutaway-offset")!.addEventListener("input", (event) => controller?.setCutaway(true, Number((event.currentTarget as HTMLInputElement).value)));
  document.querySelector<HTMLButtonElement>("#play-animation")!.addEventListener("click", () => controller?.playAnimation(Number(document.querySelector<HTMLSelectElement>("#animation-select")!.value), Number(document.querySelector<HTMLInputElement>("#animation-speed")!.value)));
  document.querySelector<HTMLButtonElement>("#pause-animation")!.addEventListener("click", () => controller?.pauseAnimation());
}

function setTab(tab: string): void {
  root.querySelectorAll<HTMLElement>("[data-tab]").forEach((button) => button.classList.toggle("is-active", button.dataset.tab === tab));
  root.querySelectorAll<HTMLElement>("[data-panel]").forEach((panel) => { panel.hidden = panel.dataset.panel !== tab; });
}

async function boot(): Promise<void> {
  if (!propId) return showError(root, "Prop não identificado", "A rota do visualizador não recebeu o ID do item do Owlbear.");
  if (query.get("error")) return showError(root, "Não foi possível abrir", query.get("error")!);
  if (query.get("access") === "denied") return showError(root, "Inspeção não autorizada", "O mestre desabilitou a inspeção deste prop para jogadores.");
  if (!OBR.isAvailable) return showError(root, "Owlbear Rodeo indisponível", "Execute o visualizador dentro de uma sala Owlbear Rodeo.");
  OBR.onReady(async () => {
    try {
      role = await getRole();
      playerName = await OBR.player.getName();
      item = await getProp(propId!);
      if (!item) return showError(root, "Prop não encontrado", "O item pode ter sido removido ou não pertence mais à layer PROP.");
      config = readPublicConfig(item.metadata);
      if (role !== "GM" && !config.sharingPolicy.allowPlayerInspection) return showError(root, "Inspeção não autorizada", "O mestre desabilitou a inspeção deste prop para jogadores.");
      privateData = role === "GM" ? await PrivateStore.get(propId!) : defaultPrivateData();
      renderViewer();
      document.querySelector<HTMLElement>("#prop-title")!.textContent = config.investigativeName || getItemLabel(item);
      document.querySelector<HTMLElement>("#prop-subtitle")!.textContent = `PROP / ${String(propId).slice(0, 12)}`;
      document.querySelector<HTMLElement>("#role-tag")!.textContent = role === "GM" ? "MESTRE" : "JOGADOR";
      document.querySelector<HTMLTextAreaElement>("#object-notes")!.value = privateData.notes;
      document.querySelector<HTMLInputElement>("#object-tags")!.value = privateData.tags.join(", ");
      document.querySelector<HTMLSelectElement>("#lighting-select")!.value = config.viewerDefaults.lighting;
      document.querySelector<HTMLInputElement>("#cutaway-offset")!.value = "0";
      installSubscriptions();
      await loadAsset();
      updateEvidenceList();
    } catch (error) {
      console.error("LENTE 3D: falha no boot do viewer", error);
      showError(root, "Falha ao inicializar inspeção", error instanceof Error ? error.message : "Erro desconhecido.");
    }
  });
}

async function loadAsset(): Promise<void> {
  const generation = ++assetLoadGeneration;
  const previousController = controller;
  controller = undefined;
  previousController?.dispose();
  privateAssetUrl = undefined;
  displayMode = "NONE";

  const mount = document.querySelector<HTMLElement>("#viewport")!;
  const activeController = new SceneController(mount, config.viewerDefaults.background);
  controller = activeController;
  activeController.onContextLost = () => setStatus("O contexto WebGL foi perdido. Recarregue o visualizador para recuperar a renderização.");
  activeController.setLighting(config.viewerDefaults.lighting);
  activeController.setAutoRotate(config.viewerDefaults.autoRotate);
  activeController.setProjection(config.viewerDefaults.projection);
  activeController.setOrbitEnabled(role === "GM" || config.sharingPolicy.allowPlayerCameraControl);
  if (role !== "GM") document.querySelector<HTMLButtonElement>("#share-perspective")!.hidden = true;

  let assetError = "";
  try {
    if (config.asset.source === "url" && config.asset.uri) {
      if (!isValidModelAsset(config.asset.uri)) {
        const pathname = (() => { try { return new URL(config.asset.uri).pathname.toLowerCase(); } catch { return ""; } })();
        if (pathname.endsWith(".json")) {
          throw new Error("O endereço associado é um manifesto JSON, não um modelo 3D. No campo URL pública, informe o arquivo GLB/GLTF direto; o manifesto da extensão é usado somente no cadastro do Owlbear.");
        }
        throw new Error("A URL do asset não parece apontar para um modelo GLB/GLTF válido. Use uma URL HTTPS direta para o arquivo e confirme CORS no servidor.");
      }
      const loaded = await activeController.loadGLTF(config.asset.uri);
      if (generation !== assetLoadGeneration) { activeController.dispose(); return; }
      displayMode = "3D";
      configureAnimations(loaded.clips);
      configureComponents();
      setDiagnostic(`GLB/GLTF remoto · ${loaded.meshCount} mesh(es) · carregamento concluído`);
    } else if (config.asset.source === "bundled" && config.asset.uri) {
      const url = new URL(config.asset.uri, window.location.href).toString();
      const loaded = await activeController.loadGLTF(url);
      if (generation !== assetLoadGeneration) { activeController.dispose(); return; }
      displayMode = "3D";
      configureAnimations(loaded.clips);
      configureComponents();
      setDiagnostic(`Modelo embarcado · ${loaded.meshCount} mesh(es)`);
    } else if (config.asset.source === "local" && role === "GM") {
      const file = await PrivateStore.getLocalAsset(propId!, config.asset.revision);
      if (generation !== assetLoadGeneration) { activeController.dispose(); return; }
      if (!file) throw new Error("O arquivo de preview local não está mais disponível neste navegador.");
      privateAssetUrl = URL.createObjectURL(file);
      activeController.setLocalAssetUrl(privateAssetUrl);
      const loaded = await activeController.loadGLTF(privateAssetUrl);
      if (generation !== assetLoadGeneration) { activeController.dispose(); return; }
      displayMode = "3D";
      configureAnimations(loaded.clips);
      configureComponents();
      setDiagnostic("Preview local · somente este navegador do mestre · não compartilhado com a sala");
    } else if (config.asset.source === "local" && role !== "GM") {
      assetError = "O mestre associou um modelo armazenado localmente. Esse arquivo não está disponível para os jogadores; use uma URL HTTPS compartilhável.";
    }
  } catch (error) {
    if (generation !== assetLoadGeneration) { activeController.dispose(); return; }
    assetError = error instanceof Error ? error.message : "Falha ao carregar o modelo 3D.";
    console.error("LENTE 3D: falha de asset", error);
  }

  if (generation !== assetLoadGeneration) { activeController.dispose(); return; }

  if (displayMode !== "3D" && isImage(item) && item.image?.url) {
    try {
      await activeController.loadImage(item.image.url);
      if (generation !== assetLoadGeneration) { activeController.dispose(); return; }
      displayMode = "2.5D";
      setDiagnostic(assetError ? `Modelo 3D indisponível: ${assetError} · Fallback planar 2.5D ativo` : "2.5D · imagem planar do Owlbear; não contém faces traseiras nem geometria real");
      configureComponents();
    } catch (error) {
      if (generation !== assetLoadGeneration) { activeController.dispose(); return; }
      assetError = `${assetError ? `${assetError} · ` : ""}Imagem 2D também indisponível: ${error instanceof Error ? error.message : "erro de textura"}`;
    }
  }

  if (generation !== assetLoadGeneration || controller !== activeController) {
    activeController.dispose();
    return;
  }

  const modeTag = document.querySelector<HTMLElement>("#mode-tag");
  const empty = document.querySelector<HTMLElement>("#viewport-empty");
  if (modeTag) modeTag.textContent = displayMode === "3D" ? "MODO 3D" : displayMode === "2.5D" ? "MODO 2.5D" : "SEM ASSET";
  if (empty) empty.hidden = displayMode !== "NONE";
  if (displayMode === "NONE") setDiagnostic(assetError || "Nenhum modelo GLB/GLTF ou imagem 2D compatível foi encontrado para este prop.");

  activeController.setModelTransform(config.modelTransform);
  activeController.setTransformMode("inspect");
  const transformToolbar = document.querySelector<HTMLElement>("#transform-toolbar");
  if (transformToolbar) transformToolbar.hidden = role !== "GM";
  root.querySelectorAll<HTMLButtonElement>("[data-transform-mode], #reset-transform, #save-transform").forEach((button) => { button.disabled = displayMode === "NONE"; });
  const addButton = document.querySelector<HTMLButtonElement>("#add-evidence");
  if (addButton) addButton.hidden = role !== "GM" && !config.sharingPolicy.allowPlayerAnnotations;
  renderHotspots();

  const cutaway = document.querySelector<HTMLButtonElement>("#cutaway-button");
  const explode = document.querySelector<HTMLInputElement>("#explode");
  if (cutaway) cutaway.disabled = displayMode !== "3D";
  if (explode) explode.disabled = displayMode !== "3D";
}

function configureAnimations(names: string[]): void {
  const panel = document.querySelector<HTMLElement>("#animation-controls")!;
  if (!names.length) { panel.hidden = true; return; }
  panel.hidden = false;
  document.querySelector<HTMLSelectElement>("#animation-select")!.innerHTML = names.map((name, index) => `<option value="${index}">${escapeHtml(name)}</option>`).join("");
}

function configureComponents(): void {
  const list = document.querySelector<HTMLElement>("#component-list")!;
  if (!controller || displayMode !== "3D") {
    list.innerHTML = `<p class="muted-copy">Disponível somente para modelos GLB/GLTF com geometrias reais.</p>`;
    return;
  }
  const components = controller.getComponents();
  if (!components.length) {
    list.innerHTML = `<p class="muted-copy">Este modelo não possui componentes selecionáveis.</p>`;
    return;
  }
  list.innerHTML = components.map((component) => `<label class="component-row"><input type="checkbox" data-component="${component.id}" ${component.visible ? "checked" : ""} /><span>${escapeHtml(component.name)}</span></label>`).join("");
  list.querySelectorAll<HTMLInputElement>("[data-component]").forEach((input) => input.addEventListener("change", () => controller?.setComponentVisibility(Number(input.dataset.component), input.checked)));
}

function getAllVisibleHotspots(): Array<PrivateHotspot | PublicHotspot> {
  if (role === "GM") {
    const privateIds = new Set(privateData.hotspots.map((hotspot) => hotspot.id));
    return [...privateData.hotspots, ...config.publicHotspots.filter((hotspot) => !privateIds.has(hotspot.id))];
  }
  return config.publicHotspots.filter((hotspot) => hotspot.status === "revealed" || hotspot.status === "collected");
}

function renderHotspots(): void {
  const all = getAllVisibleHotspots();
  controller?.setHotspots(all.map((hotspot) => ({ id: hotspot.id, position: hotspot.position, color: hotspot.color })));
  updateEvidenceList();
}

function updateEvidenceList(): void {
  const list = document.querySelector<HTMLElement>("#evidence-list");
  if (!list) return;
  const all = getAllVisibleHotspots();
  if (!all.length) {
    list.innerHTML = `<div class="list-empty"><strong>Nenhum vestígio marcado</strong><p>${role === "GM" ? "Ative Marcar e clique sobre a superfície do objeto." : "Nenhuma evidência foi liberada pelo mestre."}</p></div>`;
    return;
  }
  list.innerHTML = all.map((hotspot) => `<button class="evidence-row ${selectedEvidenceId === hotspot.id ? "is-selected" : ""}" data-evidence="${escapeHtml(hotspot.id)}"><span class="evidence-pin" style="--pin:${escapeHtml(hotspot.color)}"></span><span class="evidence-copy"><strong>${escapeHtml(hotspot.title || "Evidência sem título")}</strong><small>${escapeHtml(CATEGORY_LABELS[hotspot.category])} · ${hotspot.status === "revealed" ? "Revelada" : hotspot.status === "collected" ? "Coletada" : "Rascunho privado"}</small></span><span class="row-arrow">›</span></button>`).join("");
  list.querySelectorAll<HTMLButtonElement>("[data-evidence]").forEach((button) => button.addEventListener("click", () => openEvidence(button.dataset.evidence!)));
}

function openEvidence(id: string): void {
  selectedEvidenceId = id;
  const local = privateData.hotspots.find((hotspot) => hotspot.id === id);
  const shared = config.publicHotspots.find((hotspot) => hotspot.id === id);
  if (role === "GM" && local) {
    selectedEvidenceSource = "private";
    isPlayerAnnotation = false;
    fillEvidenceEditor(local, true);
  } else if (shared) {
    selectedEvidenceSource = "public";
    isPlayerAnnotation = role === "PLAYER" && config.sharingPolicy.allowPlayerAnnotations && shared.author === playerName;
    fillEvidenceEditor(shared, role === "GM" || isPlayerAnnotation);
  }
  updateEvidenceList();
}

function fillEvidenceEditor(hotspot: PrivateHotspot | PublicHotspot, editable: boolean): void {
  const editor = document.querySelector<HTMLElement>("#evidence-editor")!;
  editor.hidden = false;
  (document.querySelector<HTMLInputElement>("#evidence-title")!).value = hotspot.title;
  (document.querySelector<HTMLSelectElement>("#evidence-category")!).value = hotspot.category;
  (document.querySelector<HTMLTextAreaElement>("#evidence-description")!).value = hotspot.description;
  const isPrivate = "privateNote" in hotspot;
  const privateWrap = document.querySelector<HTMLElement>("#private-note-wrap")!;
  privateWrap.hidden = role !== "GM";
  (document.querySelector<HTMLTextAreaElement>("#evidence-private")!).value = isPrivate ? hotspot.privateNote : "";
  for (const id of ["evidence-title", "evidence-category", "evidence-description", "evidence-private", "save-evidence"]) {
    const element = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | HTMLButtonElement | null;
    if (element) element.disabled = !editable;
  }
  document.querySelector<HTMLButtonElement>("#publish-evidence")!.hidden = role !== "GM";
  document.querySelector<HTMLButtonElement>("#delete-evidence")!.hidden = !editable;
  const publish = document.querySelector<HTMLButtonElement>("#publish-evidence")!;
  publish.textContent = config.publicHotspots.some((entry) => entry.id === hotspot.id) ? "Ocultar dos jogadores" : "Revelar aos jogadores";
  document.querySelector<HTMLElement>("#evidence-status")!.textContent = "";
}

function closeEvidenceEditor(): void {
  document.querySelector<HTMLElement>("#evidence-editor")!.hidden = true;
  selectedEvidenceId = undefined;
  updateEvidenceList();
}

function startAddEvidence(): void {
  if (controller && controller.getTransformMode() !== "inspect") setObjectTransformMode("inspect");
  if (!controller || displayMode === "NONE") return setStatus("Não há superfície disponível para marcação.");
  interactionMode = "add";
  measureStart = undefined;
  setStatus("Modo de marcação ativo: clique em um ponto da superfície do modelo.");
  document.querySelector<HTMLElement>("#viewport-hint")!.textContent = "MODO MARCAÇÃO · Clique na superfície para fixar o vestígio";
  document.querySelector<HTMLButtonElement>("#add-evidence")!.classList.add("is-active");
}

async function saveEvidence(): Promise<void> {
  if (!selectedEvidenceId) return;
  const title = document.querySelector<HTMLInputElement>("#evidence-title")!.value.trim() || "Evidência sem título";
  const category = document.querySelector<HTMLSelectElement>("#evidence-category")!.value as EvidenceCategory;
  const description = document.querySelector<HTMLTextAreaElement>("#evidence-description")!.value.trim();
  const privateNote = document.querySelector<HTMLTextAreaElement>("#evidence-private")!.value.trim();

  if (selectedEvidenceSource === "private" && role === "GM") {
    const index = privateData.hotspots.findIndex((entry) => entry.id === selectedEvidenceId);
    if (index < 0) return;
    privateData.hotspots[index] = { ...privateData.hotspots[index], title, category, description, privateNote, updatedAt: Date.now() };
    await PrivateStore.save(propId!, privateData);
    if (config.publicHotspots.some((entry) => entry.id === selectedEvidenceId)) {
      config = await updatePublicConfig(propId!, (current) => ({
        ...current,
        publicHotspots: current.publicHotspots.map((entry) =>
          entry.id === selectedEvidenceId ? { ...entry, title, category, description } : entry
        )
      }));
    }
  } else {
    if (role === "PLAYER" && !isPlayerAnnotation) return setStatus("Você só pode editar as anotações públicas que criou.");
    config = await updatePublicConfig(propId!, (current) => ({
      ...current,
      publicHotspots: current.publicHotspots.map((entry) =>
        entry.id === selectedEvidenceId ? { ...entry, title, category, description } : entry
      )
    }));
    const shared = config.publicHotspots.find((entry) => entry.id === selectedEvidenceId);
    if (!shared) {
      closeEvidenceEditor();
      return setStatus("Esta evidência foi removida por outro participante.");
    }
    if (role === "GM") {
      let local = privateData.hotspots.find((entry) => entry.id === selectedEvidenceId);
      if (!local) {
        local = { ...shared, privateNote, status: "revealed", updatedAt: Date.now() };
        privateData.hotspots.push(local);
      } else {
        local.title = title; local.category = category; local.description = description;
        local.privateNote = privateNote; local.updatedAt = Date.now();
      }
      await PrivateStore.save(propId!, privateData);
    }
  }

  const updated = getAllVisibleHotspots().find((entry) => entry.id === selectedEvidenceId);
  if (updated) fillEvidenceEditor(updated, true);
  setStatus("Evidência salva.");
  renderHotspots();
}

async function togglePublishEvidence(): Promise<void> {
  if (role !== "GM" || !selectedEvidenceId) return;
  let local = privateData.hotspots.find((hotspot) => hotspot.id === selectedEvidenceId);
  const shared = config.publicHotspots.find((hotspot) => hotspot.id === selectedEvidenceId);

  if (shared) {
    config = await updatePublicConfig(propId!, (current) => ({
      ...current,
      publicHotspots: current.publicHotspots.filter((hotspot) => hotspot.id !== selectedEvidenceId)
    }));
    if (!local) {
      local = { ...shared, privateNote: "", status: "draft", updatedAt: Date.now() };
      privateData.hotspots.push(local);
    } else local.status = "draft";
    await PrivateStore.save(propId!, privateData);
    setStatus("Evidência ocultada; nota privada preservada neste dispositivo.");
  } else {
    if (!local) return;
    const published: PublicHotspot = {
      id: local.id, position: local.position, nodeName: local.nodeName,
      category: local.category, title: local.title, description: local.description,
      status: "revealed", color: local.color, createdAt: local.createdAt, author: local.author
    };
    config = await updatePublicConfig(propId!, (current) => ({
      ...current,
      publicHotspots: current.publicHotspots.some((hotspot) => hotspot.id === published.id)
        ? current.publicHotspots
        : [...current.publicHotspots, published]
    }));
    local.status = "revealed";
    await PrivateStore.save(propId!, privateData);
    setStatus("Evidência publicada para todos os participantes da sala.");
  }
  selectedEvidenceSource = "private";
  renderHotspots();
  if (local) fillEvidenceEditor(local, true);
}

async function deleteEvidence(): Promise<void> {
  if (!selectedEvidenceId) return;
  const deletingId = selectedEvidenceId;
  if (role === "GM" && selectedEvidenceSource === "private") {
    privateData.hotspots = privateData.hotspots.filter((entry) => entry.id !== deletingId);
    await PrivateStore.save(propId!, privateData);
    config = await updatePublicConfig(propId!, (current) => ({
      ...current,
      publicHotspots: current.publicHotspots.filter((entry) => entry.id !== deletingId)
    }));
  } else {
    if (role === "PLAYER" && !isPlayerAnnotation) return;
    config = await updatePublicConfig(propId!, (current) => ({
      ...current,
      publicHotspots: current.publicHotspots.filter((entry) => entry.id !== deletingId)
    }));
  }
  closeEvidenceEditor();
  renderHotspots();
  setStatus("Marcador removido.");
}

async function onCanvasPick(event: PointerEvent): Promise<void> {
  if (!controller || controller.getTransformMode() !== "inspect") return;
  const result = controller.pick(event.clientX, event.clientY);
  if (!result) {
    if (interactionMode === "add" || interactionMode === "measure" || interactionMode === "calibrate") setStatus("Nenhuma superfície atingida. Tente clicar diretamente no objeto.");
    return;
  }
  if (result.kind === "hotspot" && interactionMode === "idle" && result.hotspotId) {
    openEvidence(result.hotspotId);
    return;
  }
  if (result.kind !== "surface") return;
  if (interactionMode === "add") {
    interactionMode = "idle";
    document.querySelector<HTMLButtonElement>("#add-evidence")!.classList.remove("is-active");
    const id = `ev-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
    if (role === "GM") {
      const hotspot: PrivateHotspot = {
        id, position: result.local, nodeName: result.nodeName, category: "custom",
        title: "Novo vestígio", description: "", privateNote: "", status: "draft",
        color: "#d5a75e", createdAt: Date.now(), updatedAt: Date.now(), author: await OBR.player.getName()
      };
      privateData.hotspots.push(hotspot);
      await PrivateStore.save(propId!, privateData);
      selectedEvidenceSource = "private";
      isPlayerAnnotation = false;
      selectedEvidenceId = id;
      renderHotspots();
      fillEvidenceEditor(hotspot, true);
    } else {
      const hotspot: PublicHotspot = {
        id, position: result.local, nodeName: result.nodeName, category: "custom",
        title: "Nova anotação", description: "", status: "revealed", color: "#7f9fa8",
        createdAt: Date.now(), author: await OBR.player.getName()
      };
      config = await updatePublicConfig(propId!, (current) => ({
        ...current,
        publicHotspots: [...current.publicHotspots.filter((entry) => entry.id !== hotspot.id), hotspot]
      }));
      selectedEvidenceSource = "public";
      isPlayerAnnotation = true;
      selectedEvidenceId = id;
      renderHotspots();
      fillEvidenceEditor(hotspot, true);
    }
    document.querySelector<HTMLElement>("#viewport-hint")!.textContent = "Arraste para orbitar · Scroll para zoom";
    setStatus("Marcador criado. Preencha os dados no painel de evidências.");
    return;
  }
  if (interactionMode === "measure" || interactionMode === "calibrate") {
    if (!measureStart) {
      measureStart = { world: [result.world.x, result.world.y, result.world.z], local: result.local };
      setStatus("Primeiro ponto registrado. Selecione o segundo ponto.");
    } else {
      const start = new THREE.Vector3(...measureStart.world);
      const distance = start.distanceTo(result.world);
      if (interactionMode === "calibrate" && role === "GM") {
        const known = Number(window.prompt("Informe a distância real entre os pontos em centímetros:"));
        if (Number.isFinite(known) && known > 0 && distance > 0) {
          config = await updatePublicConfig(propId!, (current) => ({
            ...current,
            calibrationCmPerUnit: known / distance
          }));
          setStatus(`Escala calibrada: ${known.toLocaleString("pt-BR")} cm correspondem a ${distance.toFixed(3)} unidades do modelo.`);
        } else setStatus("Calibração cancelada ou valor inválido.");
      } else {
        const cm = config.calibrationCmPerUnit ? ` · ${(distance * config.calibrationCmPerUnit).toFixed(2)} cm` : " · unidades arbitrárias do modelo";
        const readout = document.querySelector<HTMLElement>("#measure-readout")!;
        readout.hidden = false;
        readout.textContent = `Distância: ${distance.toFixed(4)} u${cm}`;
        setStatus(`Medição registrada: ${distance.toFixed(4)} unidades${cm}.`);
      }
      measureStart = undefined;
      interactionMode = "idle";
      document.querySelector<HTMLElement>("#viewport-hint")!.textContent = "Arraste para orbitar · Scroll para zoom";
    }
  }
}

function handleCanvasEvents(): void {
  if (!controller) return;
  controller.canvas.addEventListener("pointerdown", (event) => {
    if (event.button === 0) pointerStart = { x: event.clientX, y: event.clientY };
  });
  controller.canvas.addEventListener("pointerup", (event) => {
    if (event.button !== 0) return;
    const start = pointerStart;
    pointerStart = undefined;
    if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) return;
    void onCanvasPick(event);
  });
}

function startMeasure(calibrate = false): void {
  if (controller && controller.getTransformMode() !== "inspect") setObjectTransformMode("inspect");
  if (!controller || displayMode === "NONE") return setStatus("Não há geometria para medir.");
  interactionMode = calibrate ? "calibrate" : "measure";
  measureStart = undefined;
  setStatus(calibrate ? "Clique em dois pontos de dimensão conhecida para calibrar a escala." : "Clique em dois pontos da superfície para medir a distância.");
}

function setObjectTransformMode(mode: "inspect" | "translate" | "rotate" | "scale"): void {
  if (role !== "GM") return setStatus("Apenas o mestre pode transformar o modelo 3D.");
  if (!controller || displayMode === "NONE") return setStatus("Associe um modelo antes de manipulá-lo.");
  controller.setTransformMode(mode);
  root.querySelectorAll<HTMLButtonElement>("[data-transform-mode]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.transformMode === mode);
  });
  const instructions = {
    inspect: "Inspecionar: arraste para orbitar a câmera; o modelo não será alterado.",
    translate: "Mover: arraste as setas X, Y e Z para deslocar o objeto 3D.",
    rotate: "Rotacionar: arraste os anéis X, Y e Z para girar o objeto livremente em 360°.",
    scale: "Escalar: arraste as alças X, Y e Z para aumentar/diminuir o modelo por eixo."
  };
  setStatus(instructions[mode]);
  const hint = document.querySelector<HTMLElement>("#viewport-hint");
  if (hint) hint.textContent = instructions[mode];
}

async function saveObjectTransform(): Promise<void> {
  if (role !== "GM" || !controller) return;
  try {
    const modelTransform = controller.getModelTransform();
    config = await updatePublicConfig(propId!, (current) => ({ ...current, modelTransform }));
    setStatus("Transformação 3D salva no prop. Os jogadores verão a mesma posição, rotação e escala ao abrir.");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Não foi possível salvar a transformação 3D.");
  }
}

async function handleAction(action: string): Promise<void> {
  if (!controller && !["screenshot"].includes(action)) return;
  switch (action) {
    case "reset": controller?.resetCamera(); break;
    case "auto": {
      const button = document.querySelector<HTMLButtonElement>('[data-action="auto"]')!;
      const enabled = !button.classList.contains("is-active");
      button.classList.toggle("is-active", enabled);
      controller?.setAutoRotate(enabled);
      break;
    }
    case "wire": {
      const button = document.querySelector<HTMLButtonElement>('[data-action="wire"]')!;
      const enabled = !button.classList.contains("is-active");
      button.classList.toggle("is-active", enabled);
      controller?.setWireframe(enabled);
      break;
    }
    case "measure": startMeasure(false); break;
    case "calibrate": if (role !== "GM") return setStatus("Somente o mestre pode calibrar a escala do modelo."); startMeasure(true); break;
    case "screenshot": captureScreenshot(); break;
    case "projection": {
      const button = document.querySelector<HTMLButtonElement>('[data-action="projection"]')!;
      const next = button.textContent === "Perspectiva" ? "orthographic" : "perspective";
      controller?.setProjection(next);
      button.textContent = next === "perspective" ? "Perspectiva" : "Ortográfica";
      break;
    }
    case "cutaway": {
      if (displayMode !== "3D") return setStatus("Corte geométrico exige um modelo 3D real.");
      const button = document.querySelector<HTMLButtonElement>("#cutaway-button")!;
      const enabled = !button.classList.contains("is-active");
      button.classList.toggle("is-active", enabled);
      controller?.setCutaway(enabled, Number(document.querySelector<HTMLInputElement>("#cutaway-offset")!.value));
      document.querySelector<HTMLElement>("#cutaway-offset-label")!.hidden = !enabled;
      break;
    }
  }
}

function captureScreenshot(): void {
  if (!controller || displayMode === "NONE") return setStatus("Não há viewport para capturar.");
  try {
    const anchor = document.createElement("a");
    anchor.href = controller.screenshot();
    anchor.download = `lente3d-${propId!.slice(0, 8)}-${Date.now()}.png`;
    anchor.click();
    setStatus("Captura PNG gerada pelo canvas WebGL.");
  } catch (error) { setStatus(error instanceof Error ? error.message : "Não foi possível capturar o viewport."); }
}

async function saveNotes(): Promise<void> {
  privateData.notes = document.querySelector<HTMLTextAreaElement>("#object-notes")!.value;
  privateData.tags = document.querySelector<HTMLInputElement>("#object-tags")!.value.split(",").map((value) => value.trim()).filter(Boolean).slice(0, 40);
  try {
    await PrivateStore.save(propId!, privateData);
    setStatus("Anotações locais salvas. Elas não foram compartilhadas.");
  } catch (error) {
    console.error("LENTE 3D: falha ao salvar anotações privadas", error);
    setStatus(error instanceof Error ? error.message : "Não foi possível salvar as anotações locais.");
  }
}

function exportReport(): void {
  const hotspots = config.publicHotspots.filter((entry) => entry.status === "revealed" || entry.status === "collected");
  const lines = [
    `# Ficha de inspeção — ${config.investigativeName || getItemLabel(item)}`,
    ``, `- ID do prop: ${propId}`, `- Modo: ${displayMode}`, `- Gerado em: ${new Date().toLocaleString("pt-BR")}`,
    `- Modelo: ${config.asset.source}${config.asset.uri ? ` (${config.asset.uri})` : ""}`, ``,
    `## Evidências liberadas`,
    ...(hotspots.length ? hotspots.map((entry, index) => `${index + 1}. **${entry.title}** — ${CATEGORY_LABELS[entry.category]}\n   ${entry.description}\n   Posição local: ${entry.position.map((value) => value.toFixed(4)).join(", ")}`) : ["Nenhuma evidência liberada."]),
    ``, `> Este relatório inclui somente evidências públicas. Notas privadas do mestre e rascunhos ocultos não são exportados.`
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `ficha-inspecao-${propId!.slice(0, 8)}.md`;
  anchor.click();
  URL.revokeObjectURL(url);
  setStatus("Ficha Markdown exportada sem conteúdo privado.");
}

async function sharePerspective(): Promise<void> {
  if (role !== "GM" || !controller) return setStatus("Somente o mestre pode publicar a perspectiva compartilhada.");
  const state = controller.getCameraState();
  await OBR.broadcast.sendMessage(BROADCAST_CHANNEL, { version: 1, type: "camera", propId, state });
  setStatus("Perspectiva enviada aos outros participantes conectados.");
}

function assetIdentity(value: PublicPropConfig): string {
  return JSON.stringify([value.asset.source, value.asset.uri ?? "", value.asset.revision ?? ""]);
}

function installSubscriptions(): void {
  unsubscribeItems = OBR.scene.items.onChange((items) => {
    const updated = items.find((candidate) => candidate.id === propId && candidate.layer === "PROP");
    if (!updated) {
      assetLoadGeneration += 1;
      controller?.dispose();
      controller = undefined;
      showError(root, "Prop removido", "O item original foi removido ou saiu da layer PROP enquanto a inspeção estava aberta.");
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

    if (role !== "GM" && !config.sharingPolicy.allowPlayerInspection) {
      assetLoadGeneration += 1;
      controller?.dispose();
      controller = undefined;
      showError(root, "Inspeção não autorizada", "O mestre desabilitou a inspeção deste prop para jogadores.");
      return;
    }

    const title = document.querySelector<HTMLElement>("#prop-title");
    if (title) title.textContent = config.investigativeName || getItemLabel(item);

    if (assetChanged) {
      void loadAsset();
      return;
    }

    if (JSON.stringify(previousConfig.modelTransform) !== JSON.stringify(config.modelTransform)) {
      controller?.setModelTransform(config.modelTransform);
    }
    if (previousConfig.viewerDefaults.lighting !== config.viewerDefaults.lighting) {
      controller?.setLighting(config.viewerDefaults.lighting);
      const lighting = document.querySelector<HTMLSelectElement>("#lighting-select");
      if (lighting) lighting.value = config.viewerDefaults.lighting;
    }
    if (previousConfig.viewerDefaults.background !== config.viewerDefaults.background) {
      controller?.setBackground(config.viewerDefaults.background);
    }
    if (previousConfig.viewerDefaults.autoRotate !== config.viewerDefaults.autoRotate) {
      controller?.setAutoRotate(config.viewerDefaults.autoRotate);
    }
    if (previousConfig.viewerDefaults.projection !== config.viewerDefaults.projection) {
      controller?.setProjection(config.viewerDefaults.projection);
      const projection = document.querySelector<HTMLButtonElement>('[data-action="projection"]');
      if (projection) projection.textContent = config.viewerDefaults.projection === "perspective" ? "Perspectiva" : "Ortográfica";
    }
    controller?.setOrbitEnabled(role === "GM" || config.sharingPolicy.allowPlayerCameraControl);

    const addButton = document.querySelector<HTMLButtonElement>("#add-evidence");
    if (addButton) addButton.hidden = role !== "GM" && !config.sharingPolicy.allowPlayerAnnotations;
    renderHotspots();
    if (selectedEvidenceId) {
      const selected = getAllVisibleHotspots().find((entry) => entry.id === selectedEvidenceId);
      if (!selected) closeEvidenceEditor();
      else {
        const canEdit = role === "GM" || (
          role === "PLAYER" && "author" in selected &&
          selected.author === playerName && config.sharingPolicy.allowPlayerAnnotations
        );
        fillEvidenceEditor(selected, canEdit);
      }
    }
  });

  unsubscribeBroadcast = OBR.broadcast.onMessage(BROADCAST_CHANNEL, (event) => {
    const data = event.data as any;
    if (!data || data.version !== 1 || data.type !== "camera" || data.propId !== propId || !data.state) return;
    const state = data.state;
    if (!validCameraState(state)) return;
    controller?.applyCameraState(state);
    setStatus("Perspectiva compartilhada recebida.");
  });
  window.addEventListener("beforeunload", cleanup, { once: true });
}

function validCameraState(value: any): boolean {
  return value && Array.isArray(value.position) && value.position.length === 3 && value.position.every(Number.isFinite) &&
    Array.isArray(value.target) && value.target.length === 3 && value.target.every(Number.isFinite) &&
    (value.projection === "perspective" || value.projection === "orthographic");
}

function cleanup(): void {
  unsubscribeItems?.();
  unsubscribeBroadcast?.();
  viewerObserver?.disconnect();
  viewerObserver = undefined;
  controller?.dispose();
  privateAssetUrl = undefined;
}

function setDiagnostic(message: string): void {
  const element = document.querySelector<HTMLElement>("#asset-diagnostic");
  if (element) element.textContent = message;
}
function setStatus(message: string): void {
  const element = document.querySelector<HTMLElement>("#viewer-status");
  if (element) element.textContent = message;
}

function startAddEvidenceAfterLoad(): void { handleCanvasEvents(); }

// The canvas is created asynchronously after the item and its model are resolved.
viewerObserver = new MutationObserver(() => {
  if (controller && !controller.canvas.dataset.lenteBound) {
    controller.canvas.dataset.lenteBound = "1";
    startAddEvidenceAfterLoad();
  }
});
viewerObserver.observe(document.querySelector<HTMLElement>("#app")!, { childList: true, subtree: true });

void boot();
