import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { LightingPreset, ModelTransform } from "../core/schema";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { fitCameraToObject, getObjectBounds, projectPointToLocal, preserveCameraOffsetWhenObjectMoves } from "./geometry";

export interface PickResult {
  kind: "surface" | "hotspot";
  world: THREE.Vector3;
  local: [number, number, number];
  nodeName?: string;
  hotspotId?: string;
}

export interface ComponentInfo { id: number; name: string; visible: boolean }
export type TransformMode = "inspect" | "translate" | "rotate" | "scale";

function disposeObjectTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of objectMaterials) {
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) textures.add(value);
      }
    }
  });
  for (const texture of textures) texture.dispose();
  for (const material of materials) material.dispose();
  for (const geometry of geometries) geometry.dispose();
}

export class SceneController {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  readonly controls: OrbitControls;
  readonly canvas: HTMLCanvasElement;
  readonly root = new THREE.Group();
  readonly manipulationRoot = new THREE.Group();
  readonly transformControls: TransformControls;
  readonly markerRoot = new THREE.Group();
  readonly raycaster = new THREE.Raycaster();
  readonly pointer = new THREE.Vector2();
  readonly keyLight: THREE.DirectionalLight;
  readonly fillLight: THREE.DirectionalLight;
  readonly rimLight: THREE.DirectionalLight;
  readonly ambientLight: THREE.HemisphereLight;
  private readonly mount: HTMLElement;
  private readonly resizeObserver: ResizeObserver;
  private readonly meshPositions = new Map<THREE.Mesh, THREE.Vector3>();
  private animationFrame = 0;
  private previousFrame = 0;
  private mixer?: THREE.AnimationMixer;
  private clips: THREE.AnimationClip[] = [];
  private radius = 1;
  private destroyed = false;
  private displayWireframe = false;
  private clippingPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
  private clippingEnabled = false;
  private localAssetUrl?: string;
  private transformMode: TransformMode = "inspect";
  private orbitEnabled = true;
  private draggingTransform = false;
  onContextLost?: () => void;

  constructor(mount: HTMLElement, background = "#191a1b") {
    this.mount = mount;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(background);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.01, 10000);
    this.camera.position.set(2.8, 2.0, 3.6);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.localClippingEnabled = true;
    this.canvas = this.renderer.domElement;
    this.canvas.className = "inspection-canvas";
    this.canvas.setAttribute("aria-label", "Viewport tridimensional do prop");
    this.canvas.addEventListener("webglcontextlost", this.handleContextLost, false);
    this.mount.append(this.canvas);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 0.08;
    this.controls.maxDistance = 500;
    this.controls.autoRotate = false;
    this.controls.autoRotateSpeed = 1.1;
    this.controls.target.set(0, 0, 0);

    this.transformControls = new TransformControls(this.camera, this.canvas);
    this.transformControls.setSpace("local");
    this.transformControls.setSize(0.9);
    this.transformControls.addEventListener("dragging-changed", (event) => {
      this.draggingTransform = Boolean((event as { value?: boolean }).value);
      this.controls.enabled = this.orbitEnabled && !this.draggingTransform;
    });
    this.transformControls.addEventListener("objectChange", () => {
      this.manipulationRoot.scale.set(
        THREE.MathUtils.clamp(this.manipulationRoot.scale.x, 0.001, 1000),
        THREE.MathUtils.clamp(this.manipulationRoot.scale.y, 0.001, 1000),
        THREE.MathUtils.clamp(this.manipulationRoot.scale.z, 0.001, 1000)
      );
    });
    this.scene.add(this.transformControls.getHelper());
    this.transformControls.getHelper().visible = false;

    this.ambientLight = new THREE.HemisphereLight(0xe2e5eb, 0x292b31, 1.2);
    this.keyLight = new THREE.DirectionalLight(0xfff0d9, 2.5);
    this.keyLight.position.set(3, 4, 5);
    this.fillLight = new THREE.DirectionalLight(0x9baec6, 0.85);
    this.fillLight.position.set(-4, 1, 2);
    this.rimLight = new THREE.DirectionalLight(0xffffff, 1.4);
    this.rimLight.position.set(1, 3, -4);
    this.scene.add(this.ambientLight, this.keyLight, this.fillLight, this.rimLight);
    this.scene.add(new THREE.GridHelper(5, 20, 0x3f4144, 0x2a2c2f));
    this.root.name = "LENTE3D_ROOT";
    this.manipulationRoot.name = "LENTE3D_OBJECT_TRANSFORM";
    this.markerRoot.name = "LENTE3D_MARKERS";
    this.markerRoot.userData.lenteMarkerRoot = true;
    this.root.add(this.markerRoot);
    this.manipulationRoot.add(this.root);
    this.scene.add(this.manipulationRoot);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.mount);
    this.resize();
    this.animate(0);
  }

  private handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.onContextLost?.();
  };

  private resize(): void {
    const width = Math.max(1, this.mount.clientWidth);
    const height = Math.max(1, this.mount.clientHeight);
    this.renderer.setSize(width, height, false);
    if (this.camera instanceof THREE.PerspectiveCamera) this.camera.aspect = width / height;
    else {
      const aspect = width / height;
      const span = this.radius * 1.25;
      this.camera.left = -span * aspect;
      this.camera.right = span * aspect;
      this.camera.top = span;
      this.camera.bottom = -span;
    }
    this.camera.updateProjectionMatrix();
  }

  private animate = (time: number): void => {
    if (this.destroyed) return;
    this.animationFrame = requestAnimationFrame(this.animate);
    const delta = Math.min((time - (this.previousFrame || time)) / 1000, 0.05);
    this.previousFrame = time;
    this.controls.update();
    this.mixer?.update(delta);
    this.renderer.render(this.scene, this.camera);
  };

  async loadGLTF(url: string): Promise<{ clips: string[]; meshCount: number }> {
    this.clearModel();
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);
    const content = gltf.scene ?? gltf.scenes[0];
    if (this.destroyed) {
      if (content) disposeObjectTree(content);
      throw new Error("O visualizador foi fechado durante o carregamento do modelo.");
    }
    if (!content) throw new Error("O arquivo GLTF não possui uma cena principal.");
    content.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = false;
        object.receiveShadow = false;
        const previousMaterials = Array.isArray(object.material) ? object.material : [object.material];
        object.material = Array.isArray(object.material)
          ? object.material.map((material) => material.clone())
          : object.material.clone();
        // The cloned materials now own the mesh references. Dispose the
        // unused originals, but leave their shared textures to the clones.
        for (const material of previousMaterials) material.dispose();
      }
    });
    this.root.add(content);
    const bounds = new THREE.Box3().setFromObject(this.root);
    if (bounds.isEmpty()) throw new Error("O modelo não contém geometria renderizável.");
    const center = bounds.getCenter(new THREE.Vector3());
    this.manipulationRoot.position.copy(center);
    this.root.position.sub(center);
    this.clips = gltf.animations ?? [];
    if (this.clips.length) this.mixer = new THREE.AnimationMixer(content);
    const meshes = this.getMeshes();
    if (!meshes.length) throw new Error("O modelo foi carregado, mas não contém meshes renderizáveis.");
    this.radius = fitCameraToObject(this.camera, content, this.controls.target);
    this.controls.minDistance = Math.max(0.01, this.radius * 0.04);
    this.controls.maxDistance = Math.max(5, this.radius * 80);
    this.controls.update();
    this.resize();
    this.captureBasePositions();
    return { clips: this.clips.map((clip) => clip.name || "Animação sem nome"), meshCount: meshes.length };
  }

  async loadImage(url: string): Promise<void> {
    this.clearModel();
    const texture = await new THREE.TextureLoader().loadAsync(url);
    if (this.destroyed) {
      texture.dispose();
      throw new Error("O visualizador foi fechado durante o carregamento da imagem.");
    }
    texture.colorSpace = THREE.SRGBColorSpace;
    const width = texture.image?.naturalWidth || texture.image?.width || 1;
    const height = texture.image?.naturalHeight || texture.image?.height || 1;
    const planeWidth = 2.4;
    const planeHeight = planeWidth * height / Math.max(1, width);
    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(planeWidth, planeHeight), material);
    plane.name = "Imagem 2D / plano 2.5D";
    this.root.add(plane);
    const bounds = new THREE.Box3().setFromObject(this.root);
    const center = bounds.getCenter(new THREE.Vector3());
    this.manipulationRoot.position.copy(center);
    this.root.position.sub(center);
    this.radius = fitCameraToObject(this.camera, plane, this.controls.target);
    this.controls.update();
    this.resize();
  }

  private clearMarkers(): void {
    for (const child of [...this.markerRoot.children]) {
      this.markerRoot.remove(child);
      disposeObjectTree(child);
    }
  }

  private clearModel(): void {
    this.pauseAnimation();
    this.manipulationRoot.position.set(0, 0, 0);
    this.manipulationRoot.rotation.set(0, 0, 0);
    this.manipulationRoot.scale.set(1, 1, 1);
    this.root.position.set(0, 0, 0);
    this.root.rotation.set(0, 0, 0);
    this.root.scale.set(1, 1, 1);
    for (const child of [...this.root.children]) {
      if (child === this.markerRoot) continue;
      this.root.remove(child);
      disposeObjectTree(child);
    }
    this.clearMarkers();
    this.meshPositions.clear();
    this.mixer?.stopAllAction();
    this.mixer = undefined;
    this.clips = [];
  }

  private getMeshes(): THREE.Mesh[] {
    const meshes: THREE.Mesh[] = [];
    this.root.traverse((object) => {
      if (object instanceof THREE.Mesh && !object.userData.lenteMarker) meshes.push(object);
    });
    return meshes;
  }

  private captureBasePositions(): void {
    this.meshPositions.clear();
    for (const mesh of this.getMeshes()) this.meshPositions.set(mesh, mesh.position.clone());
  }

  setHotspots(hotspots: Array<{ id: string; position: [number, number, number]; color: string }>): void {
    this.clearMarkers();
    for (const hotspot of hotspots) {
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(this.radius * 0.018, 0.012), 12, 10),
        new THREE.MeshBasicMaterial({ color: hotspot.color || "#d5a75e", depthTest: false })
      );
      marker.position.set(...hotspot.position);
      marker.renderOrder = 1000;
      marker.userData.lenteMarker = true;
      marker.userData.hotspotId = hotspot.id;
      this.markerRoot.add(marker);
    }
  }

  pick(clientX: number, clientY: number): PickResult | undefined {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const markers = this.raycaster.intersectObjects(this.markerRoot.children, true);
    if (markers.length) {
      const marker = markers[0].object;
      const id = marker.userData.hotspotId as string | undefined;
      if (id) return { kind: "hotspot", world: markers[0].point.clone(), local: projectPointToLocal(this.root, markers[0].point), hotspotId: id };
    }
    const surfaces = this.raycaster.intersectObjects(this.root.children.filter((child) => child !== this.markerRoot), true);
    const hit = surfaces.find((entry) => entry.object instanceof THREE.Mesh && !entry.object.userData.lenteMarker);
    if (!hit) return undefined;
    return {
      kind: "surface",
      world: hit.point.clone(),
      local: projectPointToLocal(this.root, hit.point),
      nodeName: hit.object.name || "Mesh sem nome"
    };
  }

  setTransformMode(mode: TransformMode): void {
    this.transformMode = mode;
    if (mode === "inspect") {
      this.transformControls.detach();
      this.transformControls.getHelper().visible = false;
      this.controls.enabled = this.orbitEnabled;
      this.draggingTransform = false;
      return;
    }
    this.transformControls.attach(this.manipulationRoot);
    this.transformControls.setMode(mode);
    this.transformControls.getHelper().visible = true;
    this.controls.enabled = this.orbitEnabled && !this.draggingTransform;
  }

  getTransformMode(): TransformMode { return this.transformMode; }
  setTransformSpace(space: "local" | "world"): void { this.transformControls.setSpace(space); }
  setTransformAxes(x: boolean, y: boolean, z: boolean): void {
    this.transformControls.showX = x;
    this.transformControls.showY = y;
    this.transformControls.showZ = z;
    this.transformControls.showXY = x && y;
    this.transformControls.showYZ = y && z;
    this.transformControls.showXZ = x && z;
    this.transformControls.showXYZE = x && y && z;
  }
  setOrbitEnabled(enabled: boolean): void {
    this.orbitEnabled = enabled;
    this.controls.enabled = enabled && !this.draggingTransform;
  }
  getModelTransform(): ModelTransform {
    return {
      position: [this.manipulationRoot.position.x, this.manipulationRoot.position.y, this.manipulationRoot.position.z],
      rotationDeg: [
        THREE.MathUtils.radToDeg(this.manipulationRoot.rotation.x),
        THREE.MathUtils.radToDeg(this.manipulationRoot.rotation.y),
        THREE.MathUtils.radToDeg(this.manipulationRoot.rotation.z)
      ],
      scale: [this.manipulationRoot.scale.x, this.manipulationRoot.scale.y, this.manipulationRoot.scale.z]
    };
  }
  setModelTransform(transform: ModelTransform): void {
    const previousPosition = this.manipulationRoot.getWorldPosition(new THREE.Vector3());
    this.manipulationRoot.position.set(...transform.position);
    this.manipulationRoot.rotation.set(
      THREE.MathUtils.degToRad(transform.rotationDeg[0]),
      THREE.MathUtils.degToRad(transform.rotationDeg[1]),
      THREE.MathUtils.degToRad(transform.rotationDeg[2]),
      "XYZ"
    );
    this.manipulationRoot.scale.set(...transform.scale);
    this.manipulationRoot.updateMatrixWorld(true);
    const nextPosition = this.manipulationRoot.getWorldPosition(new THREE.Vector3());
    preserveCameraOffsetWhenObjectMoves(this.camera, previousPosition, nextPosition, this.controls.target);
    this.transformControls.getHelper().updateMatrixWorld(true);
  }
  resetModelTransform(): void {
    this.setModelTransform({ position: [0, 0, 0], rotationDeg: [0, 0, 0], scale: [1, 1, 1] });
  }

  setLighting(preset: LightingPreset): void {
    const presets: Record<LightingPreset, [number, number, number, number]> = {
      neutral: [1.2, 2.5, 0.85, 1.4],
      cool: [0.85, 1.5, 1.65, 0.9],
      warm: [0.8, 2.6, 0.55, 0.7],
      raking: [0.55, 3.4, 0.25, 1.8],
      contrast: [0.35, 3.7, 0.05, 2.1]
    };
    const [ambient, key, fill, rim] = presets[preset];
    this.ambientLight.intensity = ambient;
    this.keyLight.intensity = key;
    this.fillLight.intensity = fill;
    this.rimLight.intensity = rim;
  }

  setAutoRotate(enabled: boolean): void { this.controls.autoRotate = enabled; }

  setProjection(projection: "perspective" | "orthographic"): void {
    const position = this.camera.position.clone();
    const target = this.controls.target.clone();
    const current = this.camera;
    if ((projection === "orthographic") === (current instanceof THREE.OrthographicCamera)) return;
    const width = this.mount.clientWidth || 1;
    const height = this.mount.clientHeight || 1;
    if (projection === "orthographic") {
      const aspect = width / height;
      const span = this.radius * 1.25;
      const next = new THREE.OrthographicCamera(-span * aspect, span * aspect, span, -span, 0.001, Math.max(1000, this.radius * 100));
      next.position.copy(position);
      next.up.copy(current.up);
      next.lookAt(target);
      (this.controls as any).object = next;
      this.camera = next;
    } else {
      const next = new THREE.PerspectiveCamera(38, width / height, 0.001, Math.max(1000, this.radius * 100));
      next.position.copy(position);
      next.up.copy(current.up);
      next.lookAt(target);
      (this.controls as any).object = next;
      this.camera = next;
    }
    this.transformControls.camera = this.camera;
    this.controls.target.copy(target);
    this.controls.update();
  }

  cameraPreset(view: "front" | "back" | "left" | "right" | "top" | "bottom"): void {
    const target = this.controls.target.clone();
    const distance = Math.max(this.radius * 3.2, 0.2);
    const vectors: Record<typeof view, THREE.Vector3> = {
      front: new THREE.Vector3(0, 0, 1), back: new THREE.Vector3(0, 0, -1),
      left: new THREE.Vector3(-1, 0, 0), right: new THREE.Vector3(1, 0, 0),
      top: new THREE.Vector3(0, 1, 0), bottom: new THREE.Vector3(0, -1, 0)
    };
    if (view === "top") this.camera.up.set(0, 0, -1);
    else if (view === "bottom") this.camera.up.set(0, 0, 1);
    else this.camera.up.set(0, 1, 0);
    this.camera.position.copy(target).add(vectors[view].multiplyScalar(distance));
    this.camera.lookAt(target);
    this.controls.target.copy(target);
    this.camera.updateMatrixWorld(true);
    this.controls.update();
  }

  resetCamera(): void {
    this.radius = Math.max(this.radius, 0.01);
    this.camera.up.set(0, 1, 0);
    fitCameraToObject(this.camera, this.root, this.controls.target);
    this.controls.update();
  }

  setWireframe(enabled: boolean): void {
    this.displayWireframe = enabled;
    for (const mesh of this.getMeshes()) {
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        if ("wireframe" in material) (material as THREE.Material & { wireframe: boolean }).wireframe = enabled;
      }
    }
  }

  setCutaway(enabled: boolean, offset: number): void {
    this.clippingEnabled = enabled;
    this.clippingPlane.constant = offset * this.radius;
    for (const mesh of this.getMeshes()) {
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) material.clippingPlanes = enabled ? [this.clippingPlane] : [];
      for (const material of materials) material.clipShadows = enabled;
    }
  }

  setExploded(amount: number): void {
    if (!this.meshPositions.size) this.captureBasePositions();
    const safeAmount = THREE.MathUtils.clamp(amount, 0, 1);
    this.root.updateWorldMatrix(true, true);
    const bounds = getObjectBounds(this.root);
    if (bounds.isEmpty()) return;
    const centerWorld = bounds.getCenter(new THREE.Vector3());
    const centerLocal = this.root.worldToLocal(centerWorld.clone());
    for (const [mesh, original] of this.meshPositions) {
      const parent = mesh.parent;
      if (!parent) continue;
      parent.updateWorldMatrix(true, false);
      const sphere = mesh.geometry.boundingSphere ?? (mesh.geometry.computeBoundingSphere(), mesh.geometry.boundingSphere);
      if (!sphere) continue;
      mesh.updateWorldMatrix(true, false);
      const meshWorld = sphere.center.clone().applyMatrix4(mesh.matrixWorld);
      const meshLocal = this.root.worldToLocal(meshWorld);
      const directionLocal = meshLocal.sub(centerLocal).normalize();
      if (directionLocal.lengthSq() === 0) {
        mesh.position.copy(original);
        continue;
      }
      const directionWorld = directionLocal.transformDirection(this.root.matrixWorld);
      const baseWorldPosition = original.clone().applyMatrix4(parent.matrixWorld);
      const targetWorldPosition = baseWorldPosition.add(directionWorld.multiplyScalar(safeAmount * this.radius * 0.55));
      mesh.position.copy(parent.worldToLocal(targetWorldPosition));
    }
  }

  getComponents(): ComponentInfo[] {
    return this.getMeshes().map((mesh, index) => ({ id: index, name: mesh.name || `Componente ${index + 1}`, visible: mesh.visible }));
  }

  setComponentVisibility(index: number, visible: boolean): void {
    const mesh = this.getMeshes()[index];
    if (mesh) mesh.visible = visible;
  }

  getAnimations(): string[] { return this.clips.map((clip) => clip.name || "Animação sem nome"); }
  playAnimation(index: number, speed: number): void {
    if (!this.mixer || !this.clips[index]) return;
    this.mixer.stopAllAction();
    const action = this.mixer.clipAction(this.clips[index]);
    action.timeScale = speed;
    action.play();
  }
  pauseAnimation(): void { this.mixer?.stopAllAction(); }

  setExposure(value: number): void { this.renderer.toneMappingExposure = THREE.MathUtils.clamp(value, 0.2, 3); }
  setBackground(color: string): void { this.scene.background = new THREE.Color(color); }

  getCameraState(): { position: [number, number, number]; target: [number, number, number]; projection: "perspective" | "orthographic" } {
    return {
      position: [this.camera.position.x, this.camera.position.y, this.camera.position.z],
      target: [this.controls.target.x, this.controls.target.y, this.controls.target.z],
      projection: this.camera instanceof THREE.OrthographicCamera ? "orthographic" : "perspective"
    };
  }

  applyCameraState(state: { position: [number, number, number]; target: [number, number, number]; projection: "perspective" | "orthographic" }): void {
    this.setProjection(state.projection);
    this.camera.position.set(...state.position);
    this.controls.target.set(...state.target);
    this.controls.update();
  }

  screenshot(): string { return this.renderer.domElement.toDataURL("image/png"); }

  dispose(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this.animationFrame);
    this.resizeObserver.disconnect();
    this.transformControls.detach();
    this.transformControls.dispose();
    this.controls.dispose();
    this.canvas.removeEventListener("webglcontextlost", this.handleContextLost);
    this.clearModel();
    this.renderer.dispose();
    this.canvas.remove();
    if (this.localAssetUrl) URL.revokeObjectURL(this.localAssetUrl);
  }

  setLocalAssetUrl(url: string): void { this.localAssetUrl = url; }
}
