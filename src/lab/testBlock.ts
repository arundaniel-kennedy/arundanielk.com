import * as THREE from "three";
import { toon } from "../render/toon";
import { createSceneLights } from "../render/daylight";
import { WindowLights } from "../render/windowLights";
import type { LightSource, LocalLights } from "../render/localLights";
import { SkidMarks } from "../render/skidMarks";
import { building, FACADES } from "../gen/buildings";
import { billboard, bench, busStop, hydrant, streetlight, streetlightGlass, trashCan, tree } from "../gen/props";
import { DrivableCar } from "../entities/car";
import { Walker } from "../entities/walker";
import { box, CollisionWorld } from "../world/colliders";
import type { Level, Readable } from "../world/level";
import { CONTENT } from "../content/content";
import { adArt, billboardArt, lightbox } from "../gen/signs";
import type { Glow } from "../render/daylight";
import { SeeThrough } from "../render/seeThrough";
import {
  asphaltTexture,
  grassTexture,
  roadTexture,
  sidewalkTexture,
} from "../gen/textures";

/** Centre line of the loop road sits this far from the middle of the block. */
const R = 22;
const ROAD = 7;
const CURB = 0.15;

/** How far from the middle you can go before hitting the edge of the test block. */
const EDGE = 58;

function flat(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, rotY = 0): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.rotation.set(-Math.PI / 2, 0, rotY, "YXZ");
  m.position.set(x, y, z);
  m.receiveShadow = true;
  return m;
}

function sidewalkRing(scene: THREE.Scene, world: CollisionWorld, inner: number, outer: number): void {
  const t = outer - inner;
  const pieces: [number, number, number, number][] = [
    [outer * 2, t, 0, inner + t / 2],
    [outer * 2, t, 0, -(inner + t / 2)],
    [t, inner * 2, inner + t / 2, 0],
    [t, inner * 2, -(inner + t / 2), 0],
  ];
  for (const [w, d, x, z] of pieces) {
    const tex = sidewalkTexture();
    tex.repeat.set(w / 2, d / 2);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, CURB, d), toon(0xffffff, { map: tex }));
    slab.position.set(x, CURB / 2, z);
    slab.receiveShadow = true;
    slab.castShadow = true;
    scene.add(slab);
    world.addSurface(x - w / 2, z - d / 2, x + w / 2, z + d / 2, CURB);
  }
}

/** Rounded-rectangle loop for the car to drive around, in the outer lane. */
function lanePath(half: number, radius: number): THREE.CatmullRomCurve3 {
  const points: THREE.Vector3[] = [];
  const corners: [number, number, number][] = [
    [half - radius, half - radius, 0],
    [-(half - radius), half - radius, Math.PI / 2],
    [-(half - radius), -(half - radius), Math.PI],
    [half - radius, -(half - radius), (3 * Math.PI) / 2],
  ];
  for (const [cx, cz, start] of corners) {
    for (let i = 0; i <= 6; i++) {
      const a = start + (i / 6) * (Math.PI / 2);
      points.push(new THREE.Vector3(cx + Math.cos(a) * radius, 0, cz + Math.sin(a) * radius));
    }
  }
  return new THREE.CatmullRomCurve3(points, true, "centripetal");
}

/** A light source with the usual defaults filled in. */
function source(fields: Partial<LightSource> & Pick<LightSource, "power" | "angle" | "distance">): LightSource {
  return {
    position: new THREE.Vector3(),
    target: new THREE.Vector3(),
    colour: new THREE.Color("#fff1b0"),
    level: 1,
    nightOnly: true,
    penumbra: 0.6,
    moving: false,
    priority: false,
    ...fields,
  };
}

/** The small block used to pick the look (open with ?block). */
export function createTestBlock(scene: THREE.Scene, lights: LocalLights): Level {
  const sceneLights = createSceneLights(scene);

  // ground
  const grass = grassTexture();
  grass.repeat.set(60, 60);
  scene.add(flat(new THREE.PlaneGeometry(240, 240), toon(0xffffff, { map: grass }), 0, 0, 0));

  // loop road: four straights plus corner squares
  const straight = R * 2 - ROAD;
  const road = roadTexture(ROAD);
  road.repeat.set(straight / 8, 1);
  const roadMat = toon(0xffffff, { map: road });
  const cornerMat = toon(0xffffff, { map: asphaltTexture(ROAD) });
  scene.add(flat(new THREE.PlaneGeometry(straight, ROAD), roadMat, 0, 0.02, R));
  scene.add(flat(new THREE.PlaneGeometry(straight, ROAD), roadMat, 0, 0.02, -R));
  scene.add(flat(new THREE.PlaneGeometry(straight, ROAD), roadMat, R, 0.02, 0, Math.PI / 2));
  scene.add(flat(new THREE.PlaneGeometry(straight, ROAD), roadMat, -R, 0.02, 0, Math.PI / 2));
  for (const x of [-R, R]) for (const z of [-R, R]) scene.add(flat(new THREE.PlaneGeometry(ROAD, ROAD), cornerMat, x, 0.02, z));

  const world = new CollisionWorld();
  sidewalkRing(scene, world, R - ROAD / 2 - 2.5, R - ROAD / 2);
  sidewalkRing(scene, world, R + ROAD / 2, R + ROAD / 2 + 2.5);
  // invisible walls at the edge of the test block
  for (const [x, z, w, d] of [[0, -EDGE, EDGE * 2, 2], [0, EDGE, EDGE * 2, 2], [-EDGE, 0, 2, EDGE * 2], [EDGE, 0, 2, EDGE * 2]]) {
    world.add(box(x, z, w, d));
  }

  /** Adds a model to the scene and its solid parts to the world. */
  const place = (obj: THREE.Object3D, x: number, z: number, rotY = 0, y = 0) => {
    obj.position.set(x, y, z);
    obj.rotation.y = rotY;
    scene.add(obj);
    world.addObject(obj);
    return obj;
  };

  const windows = new WindowLights(lights);
  const seeThrough = new SeeThrough();
  const house = (spec: Parameters<typeof building>[0], x: number, z: number) => seeThrough.add(place(building(spec, windows), x, z));

  // inside the loop: a brownstone row at the back, a brick shop, a little park in front
  house({ width: 5.5, depth: 8, height: 12, facade: FACADES.brownstone, seed: 3 }, -10, -11);
  house({ width: 5.5, depth: 8, height: 12, facade: FACADES.brownstone, seed: 5 }, -4.4, -11);
  house({ width: 5.5, depth: 8, height: 13.5, facade: { ...FACADES.brownstone, wall: "#5e3a2c", wallDark: "#3b2622" }, seed: 9 }, 1.2, -11);
  house({ width: 8, depth: 9, height: 9, facade: FACADES.shop, seed: 11 }, -10, 4.5);
  [[5, 4], [10, 8], [6, 11], [12, 3], [2, 13]].forEach(([x, z], i) => place(tree(20 + i), x, z));
  place(bench(), 8, 13, Math.PI);
  place(bench(), 13.5, 7, -Math.PI / 2);

  // outside the loop: tall buildings behind, low shops in front (so they don't hide the road)
  house({ width: 10, depth: 10, height: 34, facade: FACADES.glass, seed: 13 }, -41, -9);
  house({ width: 9, depth: 12, height: 18, facade: FACADES.brick, seed: 15 }, -38, 14);
  house({ width: 8, depth: 8, height: 12, facade: FACADES.brownstone, seed: 17 }, -12, -37);
  house({ width: 10, depth: 8, height: 16, facade: FACADES.brick, seed: 19 }, 6, -37);
  house({ width: 9, depth: 7, height: 5, facade: { ...FACADES.shop, wall: "#79c0ea", wallDark: "#3f8fca" }, seed: 21 }, -8, 40);
  house({ width: 9, depth: 7, height: 5, facade: FACADES.shop, seed: 23 }, 6, 40);
  house({ width: 7, depth: 9, height: 5, facade: { ...FACADES.shop, wall: "#f4d26b", wallDark: "#d9a43a" }, seed: 25 }, 40, 4);

  // street furniture (streetlight arms point at the road)
  for (const [x, z, rot] of [[-17.2, 8, Math.PI], [-17.2, -8, Math.PI], [17.2, -8, 0], [8, 17.2, -Math.PI / 2], [-8, -17.2, Math.PI / 2]] as const) {
    const pole = place(streetlight(), x, z, rot, CURB);
    pole.updateMatrixWorld();
    // the lamp hangs at the end of the arm and shines straight down
    const lamp = source({ colour: new THREE.Color("#ffe6a8"), power: 45, angle: 1.05, penumbra: 0.7, distance: 14 });
    pole.localToWorld(lamp.position.set(0.95, 3.85, 0));
    lamp.target.copy(lamp.position).setY(0);
    lights.add(lamp);
  }
  for (const [x, z] of [[-14, 26.8], [-2, 26.8], [18, 26.8], [26.8, -12], [26.8, 12]]) place(tree(x * 7 + z), x, z, 0, CURB);
  place(trashCan(), 2.5, 27.2, 0, CURB);
  place(hydrant(), 26.6, 2, 0, CURB);

  // a bus-stop ad and a billboard you can read (E), like the city's
  const readables: Readable[] = [];
  const signGlows: Glow[] = [];
  const ad = lightbox(adArt(CONTENT.hiring.sign));
  signGlows.push(ad.glow);
  // on the inner sidewalk, open to the road (and the camera)
  place(busStop(ad.material), 9, R - ROAD / 2 - 1.2, 0, CURB);
  readables.push({ at: new THREE.Vector3(9, 0, R - ROAD / 2), reach: 3.6, promptAt: new THREE.Vector3(9, 3.9, R - ROAD / 2 - 1.2), card: CONTENT.hiring.card });
  const board = lightbox(billboardArt(CONTENT.skills.sign));
  signGlows.push(board.glow);
  place(billboard(board.material), 33, -14, Math.PI / 4);
  readables.push({ at: new THREE.Vector3(35, 0, -12), reach: 5, promptAt: new THREE.Vector3(33, 11.8, -14), card: CONTENT.skills.card });

  // the car, parked at the curb on the near side, and you on the sidewalk next to it
  const skids = new SkidMarks();
  scene.add(skids.mesh);
  const car = new DrivableCar(lights, skids);
  scene.add(car.group);
  car.place(-6, R + ROAD / 4, -Math.PI / 2, world);
  const walker = new Walker();
  scene.add(walker.group);
  walker.place(-7.6, R + ROAD / 2 + 0.8, 0.6, world);

  return {
    lights: sceneLights,
    glows: [{ material: streetlightGlass, day: 0, night: 1.8 }, ...car.glows, ...signGlows],
    windows,
    world,
    car,
    walker,
    skids,
    seeThrough,
    readables,
    route: lanePath(R + ROAD / 4, 5),
  };
}
