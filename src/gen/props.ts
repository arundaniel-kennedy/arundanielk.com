import * as THREE from "three";
import { toon } from "../render/toon";
import { box, circle, setColliders } from "../world/colliders";
import { rng } from "./textures";

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const bark = toon("#5e3a2c");
// low-detail icosahedrons have per-face normals, so canopies already look faceted
const leaves = [toon("#2f6240"), toon("#4a8c4f")];
const darkMetal = toon("#262941");
const lightMetal = toon("#b3b7cc");
const wood = toon("#874f36");

export function tree(seed = 1): THREE.Group {
  const rand = rng(seed);
  const g = new THREE.Group();
  const scale = 0.85 + rand() * 0.4;
  g.add(mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.6, 6), bark, 0, 0.8, 0));
  const canopy = leaves[Math.floor(rand() * leaves.length)];
  g.add(mesh(new THREE.IcosahedronGeometry(1.3, 0), canopy, 0, 2.3, 0));
  g.add(mesh(new THREE.IcosahedronGeometry(0.9, 0), canopy, 0.5 - rand(), 3.2, 0.4 - rand() * 0.8));
  g.scale.setScalar(scale);
  g.rotation.y = rand() * Math.PI * 2;
  // only the trunk is in the way; you can walk under the leaves
  return setColliders(g, [circle(0, 0, 0.26)]);
}

/** Shared by every streetlight, so the day/night cycle switches them all at once. */
export const streetlightGlass = toon("#fff1b0", { emissive: "#fff1b0", emissiveIntensity: 0 });

/** Arm points along local +x. */
export function streetlight(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.2, 6), darkMetal, 0, 2.1, 0));
  g.add(mesh(new THREE.BoxGeometry(1.1, 0.1, 0.1), darkMetal, 0.5, 4.15, 0));
  g.add(mesh(new THREE.BoxGeometry(0.45, 0.18, 0.3), streetlightGlass, 0.95, 4.02, 0));
  return setColliders(g, [circle(0, 0, 0.14)]);
}

export function bench(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1.8, 0.1, 0.45), wood, 0, 0.45, 0));
  g.add(mesh(new THREE.BoxGeometry(1.8, 0.4, 0.08), wood, 0, 0.75, -0.22));
  for (const x of [-0.75, 0.75]) g.add(mesh(new THREE.BoxGeometry(0.08, 0.45, 0.4), darkMetal, x, 0.22, 0));
  return setColliders(g, [box(0, -0.02, 1.8, 0.5)]);
}

/**
 * Bus shelter, open side facing local +z. The ad (`face`, AD.width x AD.height,
 * from signs.ts) is on the inside of the back wall, above the bench, so you see
 * it through the open side.
 */
export function busStop(face: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const glass = toon("#79c0ea");
  // a tall, shallow roof, so it doesn't hide the top of the ad from the camera
  const top = 3.5;
  const half = 3.6;
  g.add(mesh(new THREE.BoxGeometry(half * 2 + 0.2, 0.12, 0.95), darkMetal, 0, top, -0.25));
  for (const x of [-half, half]) for (const z of [-0.65, 0.15]) g.add(mesh(new THREE.BoxGeometry(0.08, top, 0.08), darkMetal, x, top / 2, z));
  g.add(mesh(new THREE.BoxGeometry(half * 2 - 0.1, top - 0.4, 0.06), glass, 0, top / 2, -0.65));
  // the ad panel in its frame, above the bench
  g.add(mesh(new THREE.BoxGeometry(7, 2.2, 0.1), darkMetal, 0, 1.9, -0.57));
  const ad = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 2), face);
  ad.position.set(0, 1.9, -0.51);
  g.add(ad);
  const seat = bench();
  seat.scale.set(2.2, 1, 1);
  g.add(seat);
  // the back wall, and the two front posts (the bench brings its own)
  return setColliders(g, [box(0, -0.65, half * 2, 0.3), circle(-half, 0.15, 0.08), circle(half, 0.15, 0.08)]);
}

/** Billboard on two posts; the picture (`face`, BILLBOARD size from signs.ts) faces local +z. */
export function billboard(face: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  for (const x of [-3.5, 3.5]) g.add(mesh(new THREE.CylinderGeometry(0.15, 0.18, 5, 6), darkMetal, x, 2.5, 0));
  const board = new THREE.Mesh(new THREE.BoxGeometry(12.4, 6.4, 0.35), [darkMetal, darkMetal, darkMetal, darkMetal, face, lightMetal]);
  board.position.set(0, 8, 0);
  board.castShadow = true;
  board.receiveShadow = true;
  g.add(board);
  g.add(mesh(new THREE.BoxGeometry(12.4, 0.15, 1), darkMetal, 0, 4.8, 0.4));
  return setColliders(g, [circle(-3.5, 0, 0.2), circle(3.5, 0, 0.2)]);
}

export function trashCan(): THREE.Mesh {
  return setColliders(mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.8, 8), toon("#2f6240"), 0, 0.4, 0), [circle(0, 0, 0.3)]);
}

export function hydrant(): THREE.Group {
  const g = new THREE.Group();
  const red = toon("#b23c43");
  g.add(mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.6, 8), red, 0, 0.3, 0));
  g.add(mesh(new THREE.SphereGeometry(0.18, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), red, 0, 0.6, 0));
  g.add(mesh(new THREE.BoxGeometry(0.55, 0.1, 0.1), red, 0, 0.4, 0));
  return setColliders(g, [circle(0, 0, 0.24)]);
}

/** A round fountain: a stone basin, water, and a two-tier centre. */
export function fountain(): THREE.Group {
  const g = new THREE.Group();
  const stone = toon("#b3b7cc");
  const water = toon("#3f8fca");
  g.add(mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.6, 16), stone, 0, 0.3, 0));
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 0.1, 16), water);
  pool.position.y = 0.58;
  g.add(pool);
  g.add(mesh(new THREE.CylinderGeometry(0.35, 0.5, 1.6, 8), stone, 0, 1.2, 0));
  g.add(mesh(new THREE.CylinderGeometry(1.2, 0.9, 0.25, 12), stone, 0, 2, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.9, 8), stone, 0, 2.5, 0));
  return setColliders(g, [circle(0, 0, 3.4)]);
}

/** A round bandstand: a raised platform, eight posts and a pointed roof. */
export function bandstand(): THREE.Group {
  const g = new THREE.Group();
  const stone = toon("#e4e6ef");
  const roof = toon("#2f6240");
  g.add(mesh(new THREE.CylinderGeometry(4.2, 4.4, 0.8, 16), stone, 0, 0.4, 0));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.add(mesh(new THREE.CylinderGeometry(0.14, 0.14, 3, 6), stone, Math.cos(a) * 3.7, 2.3, Math.sin(a) * 3.7));
  }
  g.add(mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.3, 16), stone, 0, 3.9, 0));
  g.add(mesh(new THREE.ConeGeometry(4.4, 2.4, 16), roof, 0, 5.25, 0));
  return setColliders(g, [circle(0, 0, 4.4)]);
}
