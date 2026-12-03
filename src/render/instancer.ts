import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CollisionWorld } from "../world/colliders";

/**
 * Copies are grouped into squares this big, so groups off screen (or outside a
 * light's shadow) are skipped. Bigger squares mean fewer objects to go through
 * each frame, smaller ones skip more; this is a balance.
 */
const CHUNK = 100;

interface Prototype {
  /** All the model's parts in one geometry, one group per material. */
  geometry: THREE.BufferGeometry;
  materials: THREE.Material[];
  castShadow: boolean;
  receiveShadow: boolean;
  /** The model's own transform (props like trees turn and scale themselves). */
  root: THREE.Matrix4;
  colliders: ReturnType<typeof CollisionWorld.collidersOf>;
}

const _placement = new THREE.Matrix4();
const _position = new THREE.Vector3();
const _turn = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Draws many copies of the same small models (trees, streetlights, benches) as
 * instanced meshes: each model becomes one geometry (a group per material), and
 * each square of the city gets one instanced mesh per model. Register a model,
 * place copies of it, then `finish`.
 */
export class Instancer {
  private readonly prototypes: Prototype[] = [];
  /** Placements per model and square. */
  private readonly batches = new Map<string, { proto: Prototype; matrices: THREE.Matrix4[] }>();
  /** How many copies have been placed. */
  placed = 0;

  constructor(private readonly world: CollisionWorld | null = null) {}

  /** Registers a model to copy. Returns its number. */
  add(model: THREE.Object3D): number {
    model.updateMatrixWorld(true);
    const rootInverse = model.matrixWorld.clone().invert();
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    let castShadow = false;
    let receiveShadow = false;
    model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const material = Array.isArray(child.material) ? child.material[0] : child.material;
      // into the model's own space (its root transform is applied separately), all non-indexed so they merge
      const g = (child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone()).applyMatrix4(
        rootInverse.clone().multiply(child.matrixWorld),
      );
      for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
      geometries.push(g);
      materials.push(material);
      castShadow ||= child.castShadow;
      receiveShadow ||= child.receiveShadow;
    });
    const geometry = mergeGeometries(geometries, true)!;
    return (
      this.prototypes.push({ geometry, materials, castShadow, receiveShadow, root: model.matrix.clone(), colliders: CollisionWorld.collidersOf(model) }) - 1
    );
  }

  /** Places a copy of model `id` at `x, y, z`, turned `turn` radians about y and scaled. Its colliders go in the world. */
  place(id: number, x: number, y: number, z: number, turn = 0, scale = 1): void {
    const proto = this.prototypes[id];
    this.placed++;
    _placement.compose(_position.set(x, y, z), _turn.setFromAxisAngle(UP, turn), _scale.set(scale, scale, scale));
    const matrix = new THREE.Matrix4().multiplyMatrices(_placement, proto.root);
    const key = `${id}:${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
    let batch = this.batches.get(key);
    if (!batch) {
      batch = { proto, matrices: [] };
      this.batches.set(key, batch);
    }
    batch.matrices.push(matrix);
    if (this.world && proto.colliders.length) this.world.addShapes(proto.colliders, matrix);
  }

  /** Builds the instanced meshes and adds them to `parent`. Returns how many meshes that made. */
  finish(parent: THREE.Object3D): number {
    let meshes = 0;
    for (const { proto, matrices } of this.batches.values()) {
      const mesh = new THREE.InstancedMesh(proto.geometry, proto.materials, matrices.length);
      matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = proto.castShadow;
      mesh.receiveShadow = proto.receiveShadow;
      mesh.computeBoundingSphere();
      parent.add(mesh);
      meshes++;
    }
    this.batches.clear();
    return meshes;
  }
}
