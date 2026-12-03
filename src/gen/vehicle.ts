import * as THREE from "three";
import { toon } from "../render/toon";
import type { Glow } from "../render/daylight";
import { carWindowTexture } from "./textures";

export interface Car {
  group: THREE.Group;
  /** Everything but the wheels: tilt it to make the car lean in turns and dip when braking. */
  body: THREE.Group;
  /** Wheel spinners: rotate `.rotation.x` to roll them. The back ones lock under the handbrake. */
  frontWheels: THREE.Object3D[];
  rearWheels: THREE.Object3D[];
  /** The front wheels' steering pivots: rotate `.rotation.y` to steer. */
  steering: THREE.Object3D[];
  wheelRadius: number;
  /** Half the car's width and length, for collisions. */
  halfWidth: number;
  halfLength: number;
  /** Distance between the front and rear axles (they're the same distance either side of the middle). */
  wheelBase: number;
  /** Half the distance between the left and right wheels. */
  track: number;
  headlights: Glow;
  taillights: Glow;
}

function part(geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A boxy 80s coupe built from boxes and cylinders. Forward is local +z. */
export function retroCar(bodyColor = "#e0604f"): Car {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const paint = toon(bodyColor);
  const glass = toon(0xffffff, { map: carWindowTexture() });
  const chrome = toon("#b3b7cc");
  const rubber = toon("#16172a");
  const headlight = toon("#fff1b0", { emissive: "#fff1b0", emissiveIntensity: 0.4 });
  const taillight = toon("#b23c43", { emissive: "#b23c43", emissiveIntensity: 0.3 });
  const wheelRadius = 0.38;
  const axle = 1.35;
  const track = 0.95;

  // lower body, with a slightly lower hood box for a stepped silhouette
  body.add(part(new THREE.BoxGeometry(1.9, 0.55, 4.2), paint, 0, 0.62, 0));
  body.add(part(new THREE.BoxGeometry(1.86, 0.12, 1.3), paint, 0, 0.95, 1.35));
  // cabin: glass on the sides, windscreen and rear window; painted roof
  body.add(part(new THREE.BoxGeometry(1.7, 0.6, 2.0), [glass, glass, paint, paint, glass, glass], 0, 1.2, -0.25));
  // racing stripe and trim
  body.add(part(new THREE.BoxGeometry(0.35, 0.02, 4.21), toon("#fff1b0"), 0, 0.9, 0));
  for (const z of [2.12, -2.12]) body.add(part(new THREE.BoxGeometry(2.0, 0.2, 0.18), chrome, 0, 0.42, z));
  for (const x of [-0.6, 0.6]) {
    body.add(part(new THREE.BoxGeometry(0.38, 0.18, 0.05), headlight, x, 0.72, 2.11));
    body.add(part(new THREE.BoxGeometry(0.38, 0.14, 0.05), taillight, x, 0.74, -2.11));
  }

  const frontWheels: THREE.Object3D[] = [];
  const rearWheels: THREE.Object3D[] = [];
  const steering: THREE.Object3D[] = [];
  for (const x of [-track, track]) {
    for (const z of [axle, -axle]) {
      // front wheels sit in a pivot that turns them; the spinner inside rolls them
      const mount = new THREE.Object3D();
      mount.position.set(x, wheelRadius, z);
      const spinner = new THREE.Object3D();
      const tyre = part(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.32, 10), rubber, 0, 0, 0);
      tyre.rotation.z = Math.PI / 2;
      const hub = part(new THREE.CylinderGeometry(0.17, 0.17, 0.34, 8), chrome, 0, 0, 0);
      hub.rotation.z = Math.PI / 2;
      spinner.add(tyre, hub);
      mount.add(spinner);
      group.add(mount);
      if (z > 0) {
        frontWheels.push(spinner);
        steering.push(mount);
      } else {
        rearWheels.push(spinner);
      }
    }
  }
  return {
    group,
    body,
    frontWheels,
    rearWheels,
    steering,
    wheelRadius,
    halfWidth: 1,
    halfLength: 2.2,
    wheelBase: axle * 2,
    track,
    headlights: { material: headlight, day: 0.4, night: 1.6 },
    taillights: { material: taillight, day: 0.3, night: 1.2 },
  };
}
