import * as THREE from "three";

/**
 * Collisions on the ground plane. Everything solid is a circle (poles, tree
 * trunks) or a rotated box (buildings, benches, the car), seen from above.
 * Walkers are circles; the car is a box. There's no physics engine: shapes are
 * simply pushed apart along the shortest way out.
 */

export interface Circle {
  kind: "circle";
  x: number;
  z: number;
  r: number;
}

/** A box seen from above: centre, half width (along its x), half depth (along its z), turned `angle` about y. */
export interface Box {
  kind: "box";
  x: number;
  z: number;
  hw: number;
  hd: number;
  angle: number;
}

export type Shape = Circle | Box;

/** A raised walkable area (sidewalks), so feet and wheels sit on top of it. */
interface Surface {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  height: number;
}

const COLLIDERS = "colliders";

export const circle = (x: number, z: number, r: number): Circle => ({ kind: "circle", x, z, r });
export const box = (x: number, z: number, width: number, depth: number, angle = 0): Box => ({
  kind: "box",
  x,
  z,
  hw: width / 2,
  hd: depth / 2,
  angle,
});

/** Records the solid parts of a model, in its own coordinates, for CollisionWorld.addObject. */
export function setColliders<T extends THREE.Object3D>(object: T, shapes: Shape[]): T {
  object.userData[COLLIDERS] = shapes;
  return object;
}

const _local = new THREE.Vector3();
const _push = new THREE.Vector2();

/** World point -> the box's own frame (x across, z along). */
function toBox(b: Box, x: number, z: number, out: THREE.Vector2): THREE.Vector2 {
  const dx = x - b.x;
  const dz = z - b.z;
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  return out.set(dx * c - dz * s, dx * s + dz * c);
}

/** A direction in the box's frame -> world. */
function fromBox(b: Box, v: THREE.Vector2): THREE.Vector2 {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  return v.set(v.x * c + v.y * s, -v.x * s + v.y * c);
}

const _p = new THREE.Vector2();

/** How far to move a circle so it no longer overlaps `shape` (zero if it doesn't). */
function pushCircle(cx: number, cz: number, r: number, shape: Shape, out: THREE.Vector2): THREE.Vector2 {
  out.set(0, 0);
  if (shape.kind === "circle") {
    const dx = cx - shape.x;
    const dz = cz - shape.z;
    const d = Math.hypot(dx, dz);
    const gap = r + shape.r - d;
    if (gap <= 0) return out;
    return d > 1e-6 ? out.set((dx / d) * gap, (dz / d) * gap) : out.set(gap, 0);
  }
  const p = toBox(shape, cx, cz, _p);
  const qx = THREE.MathUtils.clamp(p.x, -shape.hw, shape.hw);
  const qz = THREE.MathUtils.clamp(p.y, -shape.hd, shape.hd);
  const dx = p.x - qx;
  const dz = p.y - qz;
  const d = Math.hypot(dx, dz);
  if (d > 1e-6) {
    if (d >= r) return out;
    out.set((dx / d) * (r - d), (dz / d) * (r - d));
  } else {
    // centre inside the box: out through the nearest side
    const toX = shape.hw - Math.abs(p.x);
    const toZ = shape.hd - Math.abs(p.y);
    if (toX < toZ) out.set(Math.sign(p.x || 1) * (toX + r), 0);
    else out.set(0, Math.sign(p.y || 1) * (toZ + r));
  }
  return fromBox(shape, out);
}

/** Half the length of a box's shadow on a unit axis. */
function reach(b: Box, ax: number, az: number): number {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  // the box's own x axis in world is (c, -s), its z axis (s, c)
  return b.hw * Math.abs(ax * c - az * s) + b.hd * Math.abs(ax * s + az * c);
}

/** How far to move box `a` so it no longer overlaps `shape` (zero if it doesn't). */
function pushBox(a: Box, shape: Shape, out: THREE.Vector2): THREE.Vector2 {
  out.set(0, 0);
  if (shape.kind === "circle") {
    // move the circle out of the box, then move the box the opposite way instead
    pushCircle(shape.x, shape.z, shape.r, a, out);
    return out.negate();
  }
  // separating axes: the two sides of each box
  let best = Infinity;
  let bx = 0;
  let bz = 0;
  for (const angle of [a.angle, shape.angle]) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    for (const [ax, az] of [
      [c, -s],
      [s, c],
    ]) {
      const centre = (a.x - shape.x) * ax + (a.z - shape.z) * az;
      const overlap = reach(a, ax, az) + reach(shape, ax, az) - Math.abs(centre);
      if (overlap <= 0) return out;
      if (overlap < best) {
        best = overlap;
        const sign = centre >= 0 ? 1 : -1;
        bx = ax * sign;
        bz = az * sign;
      }
    }
  }
  return out.set(bx * best, bz * best);
}

/** Rough reach of a shape from its centre, for a quick distance check. */
function radius(shape: Shape): number {
  return shape.kind === "circle" ? shape.r : Math.hypot(shape.hw, shape.hd);
}

/** Side of a grid cell, in units: shapes and surfaces are filed by the cells they touch. */
const CELL = 16;

function cellKey(cx: number, cz: number): number {
  return (cx + 32768) * 65536 + (cz + 32768);
}

/** The area a shape covers, as [minX, minZ, maxX, maxZ]. */
function bounds(shape: Shape): [number, number, number, number] {
  const r = radius(shape);
  return [shape.x - r, shape.z - r, shape.x + r, shape.z + r];
}

export class CollisionWorld {
  private readonly shapes: Shape[] = [];
  private readonly surfaces: Surface[] = [];
  private readonly shapeCells = new Map<number, number[]>();
  private readonly surfaceCells = new Map<number, number[]>();
  /** When each shape was last returned by a search, so it's only returned once per search. */
  private seen = new Int32Array(256);
  private search = 0;
  private readonly found: Shape[] = [];

  add(shape: Shape): void {
    const index = this.shapes.push(shape) - 1;
    if (index >= this.seen.length) {
      const grown = new Int32Array(this.seen.length * 2);
      grown.set(this.seen);
      this.seen = grown;
    }
    file(this.shapeCells, bounds(shape), index);
  }

  /** Adds shapes given in some model's own coordinates, placed by `matrix` (moved, turned about y, scaled evenly). */
  addShapes(local: Shape[], matrix: THREE.Matrix4): void {
    const e = matrix.elements;
    const scale = Math.hypot(e[0], e[2]);
    const yaw = Math.atan2(e[8], e[10]);
    for (const shape of local) {
      _local.set(shape.x, 0, shape.z).applyMatrix4(matrix);
      if (shape.kind === "circle") this.add(circle(_local.x, _local.z, shape.r * scale));
      else this.add({ kind: "box", x: _local.x, z: _local.z, hw: shape.hw * scale, hd: shape.hd * scale, angle: shape.angle + yaw });
    }
  }

  /**
   * Adds the colliders recorded on `object` (and its children) with setColliders,
   * placed where the object is now. Objects may be moved, turned about y and
   * scaled evenly.
   */
  addObject(object: THREE.Object3D): void {
    object.updateWorldMatrix(true, true);
    object.traverse((child) => {
      const local = child.userData[COLLIDERS] as Shape[] | undefined;
      if (local) this.addShapes(local, child.matrixWorld);
    });
  }

  /** The colliders recorded on a model with setColliders (in its own coordinates), if any. */
  static collidersOf(object: THREE.Object3D): Shape[] {
    return (object.userData[COLLIDERS] as Shape[] | undefined) ?? [];
  }

  /** A raised rectangle (x0 < x1, z0 < z1) people and cars stand on top of. */
  addSurface(x0: number, z0: number, x1: number, z1: number, height: number): void {
    const index = this.surfaces.push({ x0, z0, x1, z1, height }) - 1;
    file(this.surfaceCells, [x0, z0, x1, z1], index);
  }

  /** Height of the ground at a point. */
  groundHeight(x: number, z: number): number {
    let height = 0;
    const list = this.surfaceCells.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!list) return height;
    for (const index of list) {
      const s = this.surfaces[index];
      if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1) height = Math.max(height, s.height);
    }
    return height;
  }

  /**
   * Moves a circle at `position` (x, z) out of everything solid, plus any `extra`
   * shapes (things that move, like the parked car). Returns the total push.
   */
  resolveCircle(position: THREE.Vector3, r: number, extra: Shape[] = [], out = new THREE.Vector2()): THREE.Vector2 {
    out.set(0, 0);
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const shape of this.nearby(position.x, position.z, r, extra)) {
        pushCircle(position.x, position.z, r, shape, _push);
        if (_push.x === 0 && _push.y === 0) continue;
        position.x += _push.x;
        position.z += _push.y;
        out.add(_push);
        moved = true;
      }
      if (!moved) break;
    }
    return out;
  }

  /** Same for a box (the car). Moves `body` and returns the total push. */
  resolveBox(body: Box, out = new THREE.Vector2()): THREE.Vector2 {
    out.set(0, 0);
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const shape of this.nearby(body.x, body.z, radius(body), [])) {
        pushBox(body, shape, _push);
        if (_push.x === 0 && _push.y === 0) continue;
        body.x += _push.x;
        body.z += _push.y;
        out.add(_push);
        moved = true;
      }
      if (!moved) break;
    }
    return out;
  }

  /** True if a circle there wouldn't touch anything. */
  isFree(x: number, z: number, r: number, extra: Shape[] = []): boolean {
    for (const shape of this.nearby(x, z, r, extra)) {
      if (pushCircle(x, z, r, shape, _push).lengthSq() > 1e-8) return false;
    }
    return true;
  }

  /** Shapes close enough to matter, from the grid cells around the point. The list is reused: use it straight away. */
  private nearby(x: number, z: number, r: number, extra: Shape[]): Shape[] {
    const found = this.found;
    found.length = 0;
    const search = ++this.search;
    const cx0 = Math.floor((x - r) / CELL);
    const cx1 = Math.floor((x + r) / CELL);
    const cz0 = Math.floor((z - r) / CELL);
    const cz1 = Math.floor((z + r) / CELL);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const list = this.shapeCells.get(cellKey(cx, cz));
        if (!list) continue;
        for (const index of list) {
          if (this.seen[index] === search) continue;
          this.seen[index] = search;
          found.push(this.shapes[index]);
        }
      }
    }
    for (const shape of extra) {
      const reachOf = r + radius(shape);
      if (Math.abs(shape.x - x) < reachOf && Math.abs(shape.z - z) < reachOf) found.push(shape);
    }
    return found;
  }
}

/** Files `index` under every grid cell the area touches. */
function file(cells: Map<number, number[]>, [x0, z0, x1, z1]: [number, number, number, number], index: number): void {
  for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
    for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
      const key = cellKey(cx, cz);
      const list = cells.get(key);
      if (list) list.push(index);
      else cells.set(key, [index]);
    }
  }
}
