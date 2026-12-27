import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Merge non-moving meshes that share a material and shadow settings.
 * Anything in `keep` (and its children) is left untouched.
 */
export function mergeStaticMeshes(root: THREE.Group, keep: THREE.Object3D[]): THREE.BufferGeometry[] {
  const skip = new Set(keep);
  const buckets = new Map<string, THREE.Mesh[]>();
  root.updateMatrixWorld(true);

  const visit = (obj: THREE.Object3D) => {
    if (skip.has(obj) || !obj.visible) return;
    const mesh = obj as THREE.Mesh;
    if (
      mesh.isMesh &&
      !(mesh as THREE.InstancedMesh).isInstancedMesh &&
      mesh.children.length === 0 &&
      !Array.isArray(mesh.material) &&
      !mesh.material.transparent &&
      mesh.matrixWorld.determinant() > 0
    ) {
      const attrs = Object.keys(mesh.geometry.attributes).sort().join();
      const key = [mesh.material.uuid, mesh.castShadow, mesh.receiveShadow, mesh.renderOrder, attrs].join('|');
      const list = buckets.get(key);
      if (list) list.push(mesh);
      else buckets.set(key, [mesh]);
    }
    for (const child of obj.children) visit(child);
  };
  visit(root);

  const toRoot = root.matrixWorld.clone().invert();
  const created: THREE.BufferGeometry[] = [];
  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue;
    const parts = meshes.map((m) => {
      const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      return geo.applyMatrix4(toRoot.clone().multiply(m.matrixWorld));
    });
    const merged = mergeGeometries(parts, false);
    parts.forEach((g) => g.dispose());
    if (!merged) continue;
    const first = meshes[0];
    const out = new THREE.Mesh(merged, first.material);
    out.castShadow = first.castShadow;
    out.receiveShadow = first.receiveShadow;
    out.renderOrder = first.renderOrder;
    root.add(out);
    created.push(merged);
    meshes.forEach((m) => m.removeFromParent());
  }
  return created;
}
