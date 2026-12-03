import * as THREE from "three";

/** How see-through a building gets when it's in the way: barely there. */
const GHOST_OPACITY = 0.12;
/** Fading speed (fully in or out in about 1/FADE seconds). */
const FADE = 6;
/** Heights above your feet the sight lines start from: middle and head. */
const HEIGHTS = [0.6, 1.6];

interface Building {
  object: THREE.Object3D;
  box: THREE.Box3;
  meshes: THREE.Mesh[];
  materials: THREE.Material[];
  opacity: number;
}

const _ray = new THREE.Ray();
const _side = new THREE.Vector3();
/** Points round you that the sight lines start from: your middle and the edges of your outline. */
const samples = Array.from({ length: HEIGHTS.length + 4 }, () => new THREE.Vector3());

/**
 * In an isometric view, tall buildings hide whatever is behind them. Any
 * building between you and the camera fades to see-through while it's in the
 * way, so you never lose sight of yourself.
 */
export class SeeThrough {
  /** Meshes faded right now (the renderer leaves them out of the outline pass). */
  readonly ghosts = new Set<THREE.Object3D>();
  /** True while at least one building is between you and the camera. */
  hiding = false;
  private readonly buildings: Building[] = [];

  /** Registers a building (after it's been placed). Its materials must be its own, not shared. */
  add(object: THREE.Object3D): void {
    object.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(object);
    const meshes: THREE.Mesh[] = [];
    const materials = new Set<THREE.Material>();
    object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      meshes.push(child);
      for (const m of Array.isArray(child.material) ? child.material : [child.material]) materials.add(m);
    });
    this.buildings.push({ object, box, meshes, materials: [...materials], opacity: 1 });
  }

  /** Adds a part to a building already registered (a sign on it), so it fades with it. Its material must be its own. */
  addPart(object: THREE.Object3D, part: THREE.Mesh): void {
    const b = this.buildings.find((x) => x.object === object);
    if (!b) return;
    b.meshes.push(part);
    for (const m of Array.isArray(part.material) ? part.material : [part.material]) b.materials.push(m);
  }

  /**
   * `target`: what must stay visible (you), `size` roughly how far your outline
   * reaches from it (bigger for the car); `toCamera`: unit direction from the
   * scene toward the camera.
   *
   * A building is in the way if a sight line from you to the camera passes
   * through it. Lines start from your middle, your head and the left and right
   * edges of your outline, so a car half behind a corner still counts. A line
   * that starts inside a building's walls (an edge of the car poking past a
   * corner) doesn't count, so a building you're standing in front of never fades.
   */
  update(target: THREE.Vector3, size: number, toCamera: THREE.Vector3, dt: number): void {
    HEIGHTS.forEach((h, i) => samples[i].copy(target).setY(target.y + h));
    // left and right as seen on screen (across the view), and up and down it (along the ground)
    _side.set(toCamera.z, 0, -toCamera.x).normalize().multiplyScalar(size);
    samples[HEIGHTS.length].copy(samples[0]).add(_side);
    samples[HEIGHTS.length + 1].copy(samples[0]).sub(_side);
    _side.set(toCamera.x, 0, toCamera.z).normalize().multiplyScalar(size * 0.6);
    samples[HEIGHTS.length + 2].copy(samples[0]).add(_side);
    samples[HEIGHTS.length + 3].copy(samples[0]).sub(_side);

    const step = Math.min(1, dt * FADE);
    this.hiding = false;
    for (const b of this.buildings) {
      const inTheWay = samples.some((p) => !b.box.containsPoint(p) && _ray.set(p, toCamera).intersectsBox(b.box));
      this.hiding ||= inTheWay;
      const wanted = inTheWay ? GHOST_OPACITY : 1;
      if (wanted === b.opacity) continue;
      b.opacity += (wanted - b.opacity) * step;
      if (Math.abs(wanted - b.opacity) < 0.01) b.opacity = wanted;
      const ghost = b.opacity < 1;
      for (const m of b.materials) {
        if (m.transparent !== ghost) {
          m.transparent = ghost;
          // see-through walls mustn't hide what's behind them from the depth-based outlines
          m.depthWrite = !ghost;
          m.needsUpdate = true;
        }
        m.opacity = b.opacity;
      }
      for (const mesh of b.meshes) {
        if (ghost) this.ghosts.add(mesh);
        else this.ghosts.delete(mesh);
      }
    }
  }
}
