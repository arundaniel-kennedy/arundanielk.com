import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { toon } from "../render/toon";
import type { FaceSpec, WindowLights } from "../render/windowLights";
import { box, setColliders } from "../world/colliders";
import { facadeTexture, roofTexture, type FacadeStyle } from "./textures";

export const FACADES = {
  brick: { kind: "brick", wall: "#b23c43", wallDark: "#7a2534", trim: "#ecc9a0", glass: "#245d94", glassLit: "#f4d26b" },
  brownstone: { kind: "brownstone", wall: "#874f36", wallDark: "#5e3a2c", trim: "#d39566", glass: "#18365c", glassLit: "#f4d26b" },
  glass: { kind: "glass", wall: "#3f8fca", wallDark: "#245d94", trim: "#b3b7cc", glass: "#3f8fca", glassLit: "#bfe5f7", floorHeight: 2.5 },
  shop: { kind: "shop", wall: "#ecc9a0", wallDark: "#b26b45", trim: "#3a3d5c", glass: "#79c0ea", glassLit: "#fff1b0" },
} satisfies Record<string, FacadeStyle>;

export interface BuildingSpec {
  width: number;
  depth: number;
  height: number;
  facade: FacadeStyle;
  seed?: number;
  /**
   * Sides with no windows: plain wall. For rowhouses, the walls they share with
   * their neighbours ("x" = the east and west sides).
   */
  blankSides?: "x" | "z";
}

/** How brightly a lit window shines. */
const WINDOW_GLOW = 0.8;

/** A facade material whose windows `lights` switches on and off; `faces` are the sides of `owner` that show it. */
function facadeMaterial(
  owner: THREE.Object3D,
  faces: FaceSpec[],
  height: number,
  style: FacadeStyle,
  lights: WindowLights,
): THREE.MeshToonMaterial {
  const { map, glow, windows } = facadeTexture(faces[0].width, height, style);
  lights.add(owner, glow, windows, faces);
  return toon(0xffffff, { map, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: WINDOW_GLOW });
}

/** The two opposite sides of a box that share one facade texture. */
function faces(axis: "x" | "z", width: number, depth: number, height: number): FaceSpec[] {
  const half = axis === "x" ? width / 2 : depth / 2;
  const across = axis === "x" ? depth : width;
  return [1, -1].map((sign) => {
    const normal = axis === "x" ? new THREE.Vector3(sign, 0, 0) : new THREE.Vector3(0, 0, sign);
    return { center: normal.clone().multiplyScalar(half).setY(height / 2), normal, width: across, height };
  });
}

/**
 * The two walls of a box facing +-x or +-z, as one geometry. Each wall's texture
 * runs left to right as seen from outside (WindowLights relies on that).
 */
function walls(axis: "x" | "z", width: number, depth: number, height: number): THREE.BufferGeometry {
  const parts = [1, -1].map((sign) => {
    const plane = new THREE.PlaneGeometry(axis === "x" ? depth : width, height);
    // a plane faces +z; turn it to face the side it belongs to
    const turn = axis === "x" ? (sign > 0 ? Math.PI / 2 : -Math.PI / 2) : sign > 0 ? 0 : Math.PI;
    plane.rotateY(turn);
    plane.translate(axis === "x" ? (sign * width) / 2 : 0, height / 2, axis === "z" ? (sign * depth) / 2 : 0);
    return plane;
  });
  return mergeGeometries(parts)!;
}

function boxAt(w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(w, h, d).translate(x, y, z);
}

/**
 * A box building with textured facades, a gravel roof and a parapet, as a
 * single mesh (one draw per material). Origin at the ground centre. Its windows
 * are registered with `lights` so they light up at night.
 */
export function building(
  { width, depth, height, facade, seed = 1, blankSides }: BuildingSpec,
  lights: WindowLights,
): THREE.Group {
  const group = new THREE.Group();

  const plain = () => toon(facade.kind === "glass" ? facade.wallDark : facade.wall);
  const sideX = blankSides === "x" ? plain() : facadeMaterial(group, faces("x", width, depth, height), height, { ...facade, seed }, lights);
  const sideZ = blankSides === "z" ? plain() : facadeMaterial(group, faces("z", width, depth, height), height, { ...facade, seed: seed + 1 }, lights);
  const roof = toon(0xffffff, { map: roofTexture(width, depth, "#7f84a3", "#565a7c", seed) });
  const trim = toon(facade.kind === "glass" ? "#b3b7cc" : facade.trim);

  const roofPlane = new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2).translate(0, height, 0);
  // parapet round the roof edge gives the silhouette a crisp lip, plus a rooftop unit on masonry
  const lip = 0.25;
  const lipH = 0.5;
  const trimParts = [
    boxAt(width + lip, lipH, lip, 0, height + lipH / 2, depth / 2),
    boxAt(width + lip, lipH, lip, 0, height + lipH / 2, -depth / 2),
    boxAt(lip, lipH, depth + lip, width / 2, height + lipH / 2, 0),
    boxAt(lip, lipH, depth + lip, -width / 2, height + lipH / 2, 0),
  ];
  if (facade.kind !== "glass" && width > 4 && depth > 4) trimParts.push(boxAt(1.6, 1, 1.2, -width / 4, height + 0.5, -depth / 4));

  const geometry = mergeGeometries(
    [walls("x", width, depth, height), walls("z", width, depth, height), roofPlane, mergeGeometries(trimParts)!],
    true,
  )!;
  const mesh = new THREE.Mesh(geometry, [sideX, sideZ, roof, trim]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return setColliders(group, [box(0, 0, width, depth)]);
}
