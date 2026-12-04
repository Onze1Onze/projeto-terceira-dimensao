import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { fitCameraToObject, projectPointToLocal, restoreLocalPoint, isFinitePoint, preserveCameraOffsetWhenObjectMoves } from "../src/three/geometry";

describe("3D coordinate helpers", () => {
  it("round-trips local points through a transformed root", () => {
    const root = new THREE.Group();
    root.position.set(5, -2, 3);
    root.rotation.y = Math.PI / 4;
    root.scale.set(2, 2, 2);
    const original = new THREE.Vector3(1, 2, 3);
    root.updateMatrixWorld(true);
    const world = root.localToWorld(original.clone());
    const local = projectPointToLocal(root, world);
    const restored = restoreLocalPoint(root, local);
    expect(restored.distanceTo(world)).toBeLessThan(1e-8);
  });

  it("fits a perspective camera around non-origin geometry", () => {
    const object = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 4), new THREE.MeshBasicMaterial());
    object.position.set(15, 4, -8);
    const camera = new THREE.PerspectiveCamera(40, 1.5, 0.01, 1000);
    const target = new THREE.Vector3();
    const radius = fitCameraToObject(camera, object, target);
    expect(radius).toBeGreaterThan(0);
    expect(target.distanceTo(new THREE.Vector3(15, 4, -8))).toBeLessThan(0.01);
    expect(camera.position.distanceTo(target)).toBeGreaterThan(radius);
  });

  it("validates a local 3D coordinate tuple", () => {
    expect(isFinitePoint([1, 2, 3])).toBe(true);
    expect(isFinitePoint([1, Number.NaN, 3])).toBe(false);
    expect(isFinitePoint([1, 2])).toBe(false);
  });
  it("preserves the camera offset when the transformed object moves", () => {
    const object = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
    const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 1000);
    camera.position.set(5, 4, 7);
    const target = new THREE.Vector3(0, 0, 0);
    object.position.set(12, -3, 5);
    preserveCameraOffsetWhenObjectMoves(camera, object, target);
    expect(target.distanceTo(new THREE.Vector3(12, -3, 5))).toBeLessThan(1e-8);
    expect(camera.position.distanceTo(new THREE.Vector3(17, 1, 12))).toBeLessThan(1e-8);
  });
});
