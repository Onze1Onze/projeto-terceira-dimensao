import * as THREE from "three";

export function getObjectBounds(object: THREE.Object3D): THREE.Box3 {
  object.updateWorldMatrix(true, true);
  const bounds = new THREE.Box3();
  const visit = (node: THREE.Object3D, ancestorsVisible: boolean): void => {
    if (!ancestorsVisible || node.userData.lenteMarkerRoot || node.userData.lenteMarker) return;
    if (node instanceof THREE.Mesh) {
      bounds.union(new THREE.Box3().setFromObject(node));
      return;
    }
    for (const child of node.children) visit(child, ancestorsVisible && child.visible);
  };
  visit(object, object.visible);
  return bounds;
}

export function fitCameraToObject(
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera,
  object: THREE.Object3D,
  controlsTarget: THREE.Vector3
): number {
  const bounds = getObjectBounds(object);
  if (bounds.isEmpty()) throw new Error("O modelo não contém geometria renderizável.");
  const sphere = bounds.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, 0.001);
  controlsTarget.copy(sphere.center);
  if (camera instanceof THREE.PerspectiveCamera) {
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const distance = (radius / Math.sin(fov / 2)) * 1.15;
    camera.position.copy(sphere.center).add(new THREE.Vector3(1, 0.72, 1).normalize().multiplyScalar(distance));
    camera.near = Math.max(distance / 1000, 0.001);
    camera.far = Math.max(distance * 100, 1000);
  } else {
    const maxDim = Math.max(bounds.getSize(new THREE.Vector3()).x, bounds.getSize(new THREE.Vector3()).y, bounds.getSize(new THREE.Vector3()).z);
    camera.left = -maxDim;
    camera.right = maxDim;
    camera.top = maxDim;
    camera.bottom = -maxDim;
    camera.position.copy(sphere.center).add(new THREE.Vector3(1, 0.72, 1).normalize().multiplyScalar(radius * 3));
    camera.near = 0.001;
    camera.far = Math.max(radius * 100, 1000);
    camera.updateProjectionMatrix();
  }
  camera.lookAt(sphere.center);
  camera.updateProjectionMatrix();
  return radius;
}

export function projectPointToLocal(root: THREE.Object3D, worldPoint: THREE.Vector3): [number, number, number] {
  root.updateMatrixWorld(true);
  const point = root.worldToLocal(worldPoint.clone());
  return [point.x, point.y, point.z];
}

export function restoreLocalPoint(root: THREE.Object3D, point: [number, number, number]): THREE.Vector3 {
  root.updateMatrixWorld(true);
  return root.localToWorld(new THREE.Vector3(point[0], point[1], point[2]));
}

export function isFinitePoint(point: unknown): point is [number, number, number] {
  return Array.isArray(point) && point.length === 3 && point.every((value) => typeof value === "number" && Number.isFinite(value));
}

/**
 * Moves the camera and its orbit target by the same delta as the object's
 * world-space center. This preserves the current viewing direction/distance
 * when a persisted object transform changes its position.
 */
export function preserveCameraOffsetWhenObjectMoves(
  camera: THREE.Camera,
  previousObjectPosition: THREE.Vector3,
  nextObjectPosition: THREE.Vector3,
  controlsTarget: THREE.Vector3
): void {
  const delta = nextObjectPosition.clone().sub(previousObjectPosition);
  if (delta.lengthSq() === 0) return;
  camera.position.add(delta);
  controlsTarget.add(delta);
  camera.updateMatrixWorld(true);
}
