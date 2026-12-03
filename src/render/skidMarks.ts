import * as THREE from "three";
import { DECAL_LAYER } from "./PixelRenderer";

/** Seconds a mark lasts. It fades the whole time and is gone at the end. */
const LIFETIME = 2;
/** Room for this many pieces of mark; the oldest are reused first. */
const MAX_PIECES = 800;
/** Width of one tyre's mark. */
const WIDTH = 0.26;
/** A new piece is laid every this far. */
const STEP = 0.18;
/** Further than this in one frame means the car was moved, not driven: start a new mark. */
const JUMP = 3;
/** Just above the ground it's on, so the two don't flicker against each other. */
const LIFT = 0.03;
const OPACITY = 0.75;

/**
 * Rubber marks on the ground from skidding tyres. Every tyre draws its own
 * trail as a strip of short pieces; each piece fades out over two seconds.
 * All the marks in the city are one mesh, so they cost a single draw.
 */
export class SkidMarks {
  readonly mesh: THREE.Mesh;
  private readonly positions: Float32Array;
  private readonly colours: Float32Array;
  /** When each piece was laid (seconds of game time). */
  private readonly born = new Float32Array(MAX_PIECES).fill(-LIFETIME);
  private readonly colour = new THREE.Color("#0a0a10");
  /** The end of each tyre's current trail. */
  private readonly trails = new Map<number, THREE.Vector3>();
  private nextPiece = 0;
  private nextTyre = 0;
  private time = 0;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    this.positions = new Float32Array(MAX_PIECES * 4 * 3);
    this.colours = new Float32Array(MAX_PIECES * 4 * 4);
    const index: number[] = [];
    for (let i = 0; i < MAX_PIECES; i++) {
      const v = i * 4;
      index.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
    }
    geometry.setAttribute("position", new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    // rgba: the alpha fades each piece out
    geometry.setAttribute("color", new THREE.BufferAttribute(this.colours, 4).setUsage(THREE.DynamicDrawUsage));
    geometry.setIndex(index);
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -4,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    // the pieces are spread over the whole city and move about
    this.mesh.frustumCulled = false;
    // no outlines or crease highlights on marks painted flat on the ground
    this.mesh.layers.set(DECAL_LAYER);
  }

  /** A number for one tyre, so its trail joins up from frame to frame. */
  newTyre(): number {
    return this.nextTyre++;
  }

  /**
   * Call every frame for every tyre that can skid. `at` is where it touches the
   * ground; `skidding` whether it's leaving a mark right now.
   */
  mark(tyre: number, at: THREE.Vector3, skidding: boolean): void {
    if (!skidding) {
      this.trails.delete(tyre);
      return;
    }
    const last = this.trails.get(tyre);
    if (!last) {
      this.trails.set(tyre, at.clone());
      return;
    }
    const dx = at.x - last.x;
    const dz = at.z - last.z;
    const length = Math.hypot(dx, dz);
    if (length < STEP) return;
    if (length < JUMP) this.lay(last, at, dx / length, dz / length);
    last.copy(at);
  }

  /** Fades the marks. `dt` in seconds. */
  update(dt: number): void {
    this.time += dt;
    const colours = this.colours;
    let changed = false;
    for (let i = 0; i < MAX_PIECES; i++) {
      const age = this.time - this.born[i];
      // pieces that have gone are skipped (their alpha is already 0)
      if (age > LIFETIME + 1) continue;
      const t = Math.min(1, age / LIFETIME);
      // fade slowly at first, then quickly
      const alpha = OPACITY * (1 - t * t);
      for (let v = 0; v < 4; v++) colours[(i * 4 + v) * 4 + 3] = alpha;
      changed = true;
    }
    if (changed) this.mesh.geometry.getAttribute("color").needsUpdate = true;
  }

  /** One piece of mark from `a` to `b`, heading (dx, dz). */
  private lay(a: THREE.Vector3, b: THREE.Vector3, dx: number, dz: number): void {
    const i = this.nextPiece;
    this.nextPiece = (i + 1) % MAX_PIECES;
    this.born[i] = this.time;
    // across the trail
    const ax = -dz * (WIDTH / 2);
    const az = dx * (WIDTH / 2);
    const corners = [
      [a.x + ax, a.y, a.z + az],
      [a.x - ax, a.y, a.z - az],
      [b.x + ax, b.y, b.z + az],
      [b.x - ax, b.y, b.z - az],
    ];
    corners.forEach(([x, y, z], v) => {
      const p = (i * 4 + v) * 3;
      this.positions[p] = x;
      this.positions[p + 1] = y + LIFT;
      this.positions[p + 2] = z;
      const c = (i * 4 + v) * 4;
      this.colours[c] = this.colour.r;
      this.colours[c + 1] = this.colour.g;
      this.colours[c + 2] = this.colour.b;
      this.colours[c + 3] = OPACITY;
    });
    this.mesh.geometry.getAttribute("position").needsUpdate = true;
  }
}
