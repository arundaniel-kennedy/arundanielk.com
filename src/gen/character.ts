import * as THREE from "three";
import { toon } from "../render/toon";

/** Colours of the character, so outfits can be swapped later. */
export interface Outfit {
  skin: string;
  hair: string;
  shirt: string;
  /** Sleeves and hood trim. */
  shirtDark: string;
  trousers: string;
  shoes: string;
  bag: string;
}

export const DEFAULT_OUTFIT: Outfit = {
  skin: "#b26b45",
  hair: "#16172a",
  shirt: "#b23c43",
  shirtDark: "#7a2534",
  trousers: "#262941",
  shoes: "#fbfbf7",
  bag: "#3a3d5c",
};

/** The jointed model: rotate the limbs about x to animate it. Forward is local +z. */
export interface CharacterModel {
  group: THREE.Group;
  /** Everything above the hips, bobbed and leaned as it walks. */
  body: THREE.Group;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
}

/** Height of the hip joints above the ground (before the overall scale). */
export const HIP_HEIGHT = 0.78;
/** Built 2 units tall, shrunk to about 1.85 next to the 1.5-unit car. */
const SCALE = 0.92;

function block(width: number, height: number, depth: number, material: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A pivot at `y` with a part hanging below it, so it swings from the top. */
function limb(x: number, y: number, parts: THREE.Mesh[]): THREE.Object3D {
  const pivot = new THREE.Object3D();
  pivot.position.set(x, y, 0);
  pivot.add(...parts);
  return pivot;
}

/**
 * A chunky person about 1.85 units tall (the car is 1.5), built from boxes with
 * a slightly big head so it reads at pixel-art sizes. Wears a backpack, which
 * also makes it easy to see which way it's facing.
 */
export function character(outfit: Outfit = DEFAULT_OUTFIT): CharacterModel {
  const skin = toon(outfit.skin);
  const hair = toon(outfit.hair);
  const shirt = toon(outfit.shirt);
  const shirtDark = toon(outfit.shirtDark);
  const trousers = toon(outfit.trousers);
  const shoes = toon(outfit.shoes);
  const bag = toon(outfit.bag);

  const group = new THREE.Group();

  // legs hang from the hips; shoes stick out a little at the front
  const leg = (x: number) =>
    limb(x, HIP_HEIGHT, [
      block(0.24, 0.66, 0.26, trousers, 0, -0.33, 0),
      block(0.26, 0.13, 0.36, shoes, 0, -HIP_HEIGHT + 0.065, 0.05),
    ]);
  const leftLeg = leg(0.14);
  const rightLeg = leg(-0.14);

  const body = new THREE.Group();
  body.position.y = HIP_HEIGHT;
  // torso and belt line
  body.add(block(0.58, 0.62, 0.34, shirt, 0, 0.31, 0));
  body.add(block(0.6, 0.08, 0.36, shirtDark, 0, 0.02, 0));
  // backpack with a flap
  body.add(block(0.44, 0.46, 0.18, bag, 0, 0.34, -0.25));
  body.add(block(0.46, 0.12, 0.2, shirtDark, 0, 0.55, -0.25));
  // neck, head, hair (a cap of hair over the top and back, with a short fringe)
  body.add(block(0.18, 0.08, 0.18, skin, 0, 0.66, 0));
  body.add(block(0.46, 0.44, 0.42, skin, 0, 0.9, 0.01));
  body.add(block(0.5, 0.14, 0.46, hair, 0, 1.15, 0));
  body.add(block(0.5, 0.34, 0.12, hair, 0, 0.98, -0.18));
  body.add(block(0.5, 0.08, 0.06, hair, 0, 1.06, 0.22));

  // arms hang from the shoulders, with hands at the end
  const arm = (x: number) =>
    limb(x, 0.56, [block(0.17, 0.46, 0.2, shirtDark, 0, -0.2, 0), block(0.15, 0.12, 0.17, skin, 0, -0.48, 0)]);
  const leftArm = arm(0.38);
  const rightArm = arm(-0.38);
  body.add(leftArm, rightArm);

  group.add(leftLeg, rightLeg, body);
  group.scale.setScalar(SCALE);
  return { group, body, leftArm, rightArm, leftLeg, rightLeg };
}
