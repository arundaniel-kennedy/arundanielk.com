import * as THREE from "three";

/**
 * Shared toon shading: every material made with `toon()` uses one gradient
 * texture, so changing the number of light bands updates the whole city at once.
 */
let gradient = makeGradient(3);
const materials = new Set<THREE.MeshToonMaterial>();

function makeGradient(steps: number): THREE.DataTexture {
  const data = new Uint8Array(steps);
  for (let i = 0; i < steps; i++) {
    // darkest band stays above black; ambient light lifts it further
    data[i] = Math.round(255 * (0.35 + 0.65 * (i / Math.max(1, steps - 1))));
  }
  const texture = new THREE.DataTexture(data, steps, 1, THREE.RedFormat);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export function toon(
  color: THREE.ColorRepresentation,
  params: Omit<THREE.MeshToonMaterialParameters, "color" | "gradientMap"> = {},
): THREE.MeshToonMaterial {
  const material = new THREE.MeshToonMaterial({ color, gradientMap: gradient, ...params });
  materials.add(material);
  return material;
}

export function setToonSteps(steps: number): void {
  const next = makeGradient(steps);
  for (const material of materials) {
    material.gradientMap = next;
    material.needsUpdate = true;
  }
  gradient.dispose();
  gradient = next;
}
