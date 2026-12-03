import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { DrivableCar } from "../entities/car";
import { Walker } from "../entities/walker";
import { building, FACADES } from "../gen/buildings";
import { bandstand, bench, billboard, busStop, fountain, streetlight, streetlightGlass, trashCan, tree } from "../gen/props";
import {
  asphaltTexture,
  grassTexture,
  pathTexture,
  rng,
  roadTexture,
  sidewalkTexture,
  waterTexture,
  type FacadeStyle,
} from "../gen/textures";
import { createSceneLights } from "../render/daylight";
import { Instancer } from "../render/instancer";
import type { LightSource, LocalLights } from "../render/localLights";
import { SeeThrough } from "../render/seeThrough";
import { SkidMarks } from "../render/skidMarks";
import { toon } from "../render/toon";
import { WindowLights } from "../render/windowLights";
import { box, circle, CollisionWorld } from "./colliders";
import { planCity, streetRuns, type CityData, type CityPlan, type Rect, type Region, type Segment } from "./cityPlan";
import type { Level, Readable } from "./level";
import { CONTENT } from "../content/content";
import { adArt, billboardArt, lightbox, SIGN_HEIGHT, signArt, signWidth } from "../gen/signs";
import type { Glow } from "../render/daylight";

/** Height of sidewalks, plazas and the planted middle of boulevards. */
const CURB = 0.15;
const SIDEWALK = 3.5;
/** Front yards: how far houses stand back from the sidewalk. */
const SETBACK = 2;
/** Heights of the flat layers, so none of them flicker against each other. */
const ROAD_Y = 0.02;
const JUNCTION_Y = 0.025;
const PAINT_Y = 0.03;
const PATH_Y = 0.02;
const POND_Y = 0.04;
/** Where the river's surface sits, below the banks. */
const WATER_Y = -0.5;
/** Spacing of streetlights, street trees and bus stops along a street. */
const LAMP_SPACING = 30;
const TREE_SPACING = 14;
const STOP_SPACING = 90;
/** Half the length of a bus shelter. */
const SHELTER = 3.6;
/** Streets at least this wide count as main streets: lamps on both sides, bus stops. */
const MAIN_STREET = 12;

// ---------------------------------------------------------------------------------------
// Building styles

const BACK_BAY: FacadeStyle[] = [
  FACADES.brownstone,
  { ...FACADES.brownstone, wall: "#5e3a2c", wallDark: "#3b2622" },
  { ...FACADES.brownstone, wall: "#b26b45", wallDark: "#874f36", trim: "#ecc9a0" },
  FACADES.brick,
  { ...FACADES.brick, wall: "#7a2534", wallDark: "#3b2622" },
  { kind: "brownstone", wall: "#ecc9a0", wallDark: "#d39566", trim: "#fbfbf7", glass: "#245d94", glassLit: "#f4d26b" },
];
const SOUTH_END: FacadeStyle[] = [
  FACADES.brick,
  { ...FACADES.brick, wall: "#7a2534", wallDark: "#3b2622" },
  { ...FACADES.brick, wall: "#e0604f", wallDark: "#b23c43" },
  FACADES.brownstone,
];
const SHOPS: FacadeStyle[] = [
  FACADES.shop,
  { ...FACADES.shop, wall: "#79c0ea", wallDark: "#3f8fca" },
  { ...FACADES.shop, wall: "#f4d26b", wallDark: "#b26b45" },
  { ...FACADES.shop, wall: "#e4e6ef", wallDark: "#b3b7cc" },
  { ...FACADES.shop, wall: "#f39a6b", wallDark: "#b26b45" },
];
const TOWERS: FacadeStyle[] = [
  FACADES.glass,
  { kind: "glass", wall: "#7f84a3", wallDark: "#565a7c", trim: "#e4e6ef", glass: "#565a7c", glassLit: "#b3b7cc", floorHeight: 2.5 },
  { kind: "glass", wall: "#3a3d5c", wallDark: "#262941", trim: "#7f84a3", glass: "#262941", glassLit: "#3f8fca", floorHeight: 2.5 },
];
const CAMPUS: FacadeStyle = {
  kind: "brick",
  wall: "#b23c43",
  wallDark: "#7a2534",
  trim: "#e4e6ef",
  glass: "#18365c",
  glassLit: "#f4d26b",
  floorHeight: 3.6,
};

// ---------------------------------------------------------------------------------------
// Flat geometry, batched into one mesh per material

/** Texture coordinates from world position (so tiles line up across pieces), `size` units per repeat. */
function worldUVs(geometry: THREE.BufferGeometry, size: number): THREE.BufferGeometry {
  const pos = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (Math.abs(normal.getY(i)) > 0.5) uv.setXY(i, x / size, -z / size);
    else if (Math.abs(normal.getX(i)) > 0.5) uv.setXY(i, z / size, y / size);
    else uv.setXY(i, x / size, y / size);
  }
  uv.needsUpdate = true;
  return geometry;
}

/** Collects pieces that share a material and makes them one mesh. */
class Batch {
  private readonly pieces: THREE.BufferGeometry[] = [];
  constructor(
    private readonly material: THREE.Material,
    private readonly options: { uvSize?: number; castShadow?: boolean; receiveShadow?: boolean } = {},
  ) {}

  /** A flat rectangle at height `y`. `uvs`: give it texture coordinates yourself (else they come from world position). */
  rect(r: Rect, y: number, uvs?: (x: number, z: number) => [number, number]): void {
    const g = new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0).rotateX(-Math.PI / 2).translate((r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2);
    if (uvs) {
      const pos = g.getAttribute("position");
      const uv = g.getAttribute("uv");
      for (let i = 0; i < pos.count; i++) uv.setXY(i, ...uvs(pos.getX(i), pos.getZ(i)));
    }
    this.add(g, !uvs);
  }

  /** A flat strip from (x0, z0) to (x1, z1), `width` wide, at height `y` (for paths at any angle). */
  strip(x0: number, z0: number, x1: number, z1: number, width: number, y: number): void {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const g = new THREE.PlaneGeometry(width, length)
      .rotateX(-Math.PI / 2)
      .rotateY(Math.atan2(x1 - x0, z1 - z0))
      .translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    this.add(g, true);
  }

  /** A raised slab from the ground up to `top`. */
  slab(r: Rect, top: number, bottom = 0): void {
    const g = new THREE.BoxGeometry(r.x1 - r.x0, top - bottom, r.z1 - r.z0).translate((r.x0 + r.x1) / 2, (top + bottom) / 2, (r.z0 + r.z1) / 2);
    this.add(g, true);
  }

  add(geometry: THREE.BufferGeometry, worldUv = false): void {
    if (worldUv) worldUVs(geometry, this.options.uvSize ?? 2);
    this.pieces.push(geometry);
  }

  finish(scene: THREE.Object3D): void {
    if (!this.pieces.length) return;
    const mesh = new THREE.Mesh(mergeGeometries(this.pieces)!, this.material);
    mesh.castShadow = this.options.castShadow ?? false;
    mesh.receiveShadow = this.options.receiveShadow ?? true;
    scene.add(mesh);
    this.pieces.length = 0;
  }
}

// ---------------------------------------------------------------------------------------

/** The streets crossing a run of street (positions along it), with their widths. */
function crossings(plan: CityPlan, run: Segment): { at: number; width: number }[] {
  return plan.junctions
    .filter((j) => (run.along === "row" ? j.z === run.at && j.x >= run.from && j.x <= run.to : j.x === run.at && j.z >= run.from && j.z <= run.to))
    .map((j) => (run.along === "row" ? { at: j.x, width: j.columnWidth } : { at: j.z, width: j.rowWidth }));
}

/** Positions along a run, every `spacing`, keeping `clear` units away from crossing streets and the ends. */
function along(plan: CityPlan, run: Segment, spacing: number, clear: number, offset = 0): number[] {
  const blocked = crossings(plan, run);
  const out: number[] = [];
  for (let t = run.from + spacing / 2 + offset; t < run.to - 2; t += spacing) {
    if (t - run.from < clear || run.to - t < clear) continue;
    if (blocked.some((c) => Math.abs(t - c.at) < c.width / 2 + clear)) continue;
    out.push(t);
  }
  return out;
}

/** A rounded-rectangle lap, clockwise seen from above (north up), `inset` inside the street centre lines. */
function lapRoute(rect: Rect, inset: number, radius: number): THREE.CatmullRomCurve3 {
  const x0 = rect.x0 + inset;
  const x1 = rect.x1 - inset;
  const z0 = rect.z0 + inset;
  const z1 = rect.z1 - inset;
  const points: THREE.Vector3[] = [];
  // corner centres, clockwise from the north-west, with the angle each arc starts at
  const corners: [number, number, number][] = [
    [x0 + radius, z0 + radius, Math.PI],
    [x1 - radius, z0 + radius, -Math.PI / 2],
    [x1 - radius, z1 - radius, 0],
    [x0 + radius, z1 - radius, Math.PI / 2],
  ];
  for (const [cx, cz, start] of corners) {
    for (let i = 0; i <= 4; i++) {
      const a = start + (i / 4) * (Math.PI / 2);
      points.push(new THREE.Vector3(cx + Math.cos(a) * radius, 0, cz + Math.sin(a) * radius));
    }
  }
  return new THREE.CatmullRomCurve3(points, true, "centripetal");
}

function inset(r: Rect, by: number): Rect {
  return { x0: r.x0 + by, z0: r.z0 + by, x1: r.x1 - by, z1: r.z1 - by };
}

/**
 * Builds a whole city from its data: ground and river, streets with markings,
 * sidewalks, blocks of buildings, parks, and the things along the streets.
 */
export function createCity(scene: THREE.Scene, lights: LocalLights, data: CityData): Level {
  const plan = planCity(data);
  const rand = rng(1871);
  const pick = <T>(list: T[]): T => list[Math.floor(rand() * list.length)];
  const between = (a: number, b: number) => a + rand() * (b - a);

  const sceneLights = createSceneLights(scene);
  // everything that never moves goes under one group, whose transforms are worked out once (see the end)
  const city = new THREE.Group();
  city.name = data.name;
  scene.add(city);
  const world = new CollisionWorld();
  const windows = new WindowLights(lights);
  const seeThrough = new SeeThrough();
  const skids = new SkidMarks();
  scene.add(skids.mesh);

  // shared materials, batched surfaces
  const sidewalkTex = sidewalkTexture();
  const grassTex = grassTexture();
  const pathTex = pathTexture();
  const waterTex = waterTexture();
  const asphalt = asphaltTexture(8);
  const sidewalks = new Batch(toon(0xffffff, { map: sidewalkTex }), { castShadow: true });
  const grassSlabs = new Batch(toon(0xffffff, { map: grassTex }), { uvSize: 4, castShadow: true });
  const paths = new Batch(toon(0xffffff, { map: pathTex }));
  const junctionPatches = new Batch(toon(0xffffff, { map: asphalt }), { uvSize: 8 });
  const paint = new Batch(toon("#e4e6ef"));
  const ponds = new Batch(toon(0xffffff, { map: waterTex }), { uvSize: 8 });
  const stone = new Batch(toon("#7f84a3"), { castShadow: true });
  const roadBatches = new Map<number, Batch>();
  const roadBatch = (width: number) => {
    let batch = roadBatches.get(width);
    if (!batch) {
      batch = new Batch(toon(0xffffff, { map: roadTexture(width) }));
      roadBatches.set(width, batch);
    }
    return batch;
  };

  // copies of small models
  const props = new Instancer(world);
  const decor = new Instancer(null);
  const treeModels = [3, 7, 11, 19, 23, 29].map((seed) => tree(seed));
  const treeIds = treeModels.map((m) => props.add(m));
  const decorTreeIds = treeModels.map((m) => decor.add(m));
  const lampId = props.add(streetlight());
  const benchId = props.add(bench());
  const binId = props.add(trashCan());
  // things you can read (E), and sign faces that light up at night
  const readables: Readable[] = [];
  const signGlows: Glow[] = [];
  const stops = data.content.busAds.map((id) => {
    const face = lightbox(adArt(CONTENT[id].sign));
    signGlows.push(face.glow);
    return { model: props.add(busStop(face.material)), card: CONTENT[id].card };
  });
  /** Buildings whose fronts face south, by square ("col,row"), west to east: where name signs can go. */
  const fronts = new Map<string, { building: THREE.Group; x: number; z: number; width: number; depth: number }[]>();
  const facing = (key: string, building: THREE.Group, width: number, depth: number) => {
    const list = fronts.get(key) ?? [];
    list.push({ building, x: building.position.x, z: building.position.z + depth / 2, width, depth });
    fronts.set(key, list.sort((a, b) => a.x - b.x));
  };
  const fountainId = props.add(fountain());
  const bandstandId = props.add(bandstand());

  /** A tree at ground height y, with a little random size and turn. */
  const plantTree = (x: number, z: number, y = 0) => props.place(pick(treeIds), x, y, z, rand() * Math.PI * 2, between(0.85, 1.1));

  /** A streetlight whose arm points `turn` (0 = +x); its lamp becomes a real light source at night. */
  const lamp = (x: number, z: number, turn: number, y = CURB) => {
    props.place(lampId, x, y, z, turn);
    // the lamp hangs at the end of the arm (0.95 along, 3.85 up) and shines straight down
    const hx = x + Math.cos(turn) * 0.95;
    const hz = z - Math.sin(turn) * 0.95;
    const source: LightSource = {
      position: new THREE.Vector3(hx, y + 3.85, hz),
      target: new THREE.Vector3(hx, 0, hz),
      colour: new THREE.Color("#ffe6a8"),
      power: 45,
      level: 1,
      nightOnly: true,
      angle: 1.05,
      penumbra: 0.7,
      distance: 14,
      moving: false,
      priority: false,
    };
    lights.add(source);
  };

  /** A building on the ground at (x, z), registered for windows, collisions and fading. */
  const put = (spec: Parameters<typeof building>[0], x: number, z: number, y = CURB) => {
    const b = building(spec, windows);
    b.position.set(x, y, z);
    city.add(b);
    world.addObject(b);
    seeThrough.add(b);
    return b;
  };

  // ---------------------------------------------------------------------------------------
  // Ground, river, far bank

  const { bounds } = plan;
  const bankZ = data.rows[1];
  const farZ = data.rows[0];
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400 - (bankZ + 700)), toon(0xffffff, { map: grassTex }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, (bankZ + 700) / 2);
  worldUVs(ground.geometry, 4);
  ground.receiveShadow = true;
  city.add(ground);

  const farGround = new THREE.Mesh(new THREE.PlaneGeometry(1400, 600), toon(0xffffff, { map: grassTex }));
  farGround.rotation.x = -Math.PI / 2;
  farGround.position.set(0, 0, farZ - 300);
  worldUVs(farGround.geometry, 4);
  farGround.receiveShadow = true;
  city.add(farGround);

  const river = new THREE.Mesh(new THREE.PlaneGeometry(1400, bankZ - farZ), toon(0xffffff, { map: waterTex }));
  river.rotation.x = -Math.PI / 2;
  river.position.set(0, WATER_Y, (farZ + bankZ) / 2);
  worldUVs(river.geometry, 8);
  river.receiveShadow = true;
  city.add(river);
  // stone banks, and a wall you can't drive or walk through
  stone.slab({ x0: -700, x1: 700, z0: bankZ - 0.6, z1: bankZ }, CURB, WATER_Y - 0.2);
  stone.slab({ x0: -700, x1: 700, z0: farZ, z1: farZ + 0.6 }, CURB, WATER_Y - 0.2);
  world.add(box(0, bankZ - 2, 1400, 4));

  // across the river: a row of buildings and trees to look at (you can't get there)
  {
    let x = -320;
    while (x < 300) {
      const width = between(10, 18);
      const depth = between(10, 16);
      const style = rand() < 0.3 ? pick(TOWERS) : pick(SOUTH_END);
      const height = style.kind === "glass" ? between(24, 44) : between(10, 20);
      const b = building({ width, depth, height, facade: style, seed: Math.floor(rand() * 1000) }, windows);
      b.position.set(x + width / 2, 0, farZ - 14 - depth / 2 - rand() * 6);
      city.add(b);
      x += width + between(4, 12);
    }
    for (let x2 = -330; x2 < 320; x2 += between(6, 10)) decor.place(pick(decorTreeIds), x2, 0, farZ - 5 - rand() * 4, rand() * 6, between(0.9, 1.2));
  }

  // ---------------------------------------------------------------------------------------
  // Streets

  const runs = streetRuns(plan.segments);
  for (const run of runs) {
    const { at, width, median } = run;
    // a boulevard is two roadways either side of its planted middle
    const lane = (width - median) / 2;
    const roadways = median > 0 ? [-1, 1].map((side) => ({ centre: at + side * (median / 2 + lane / 2), w: lane })) : [{ centre: at, w: width }];
    for (const { centre, w } of roadways) {
      const lo = centre - w / 2;
      const r: Rect = run.along === "row" ? { x0: run.from, x1: run.to, z0: lo, z1: lo + w } : { x0: lo, x1: lo + w, z0: run.from, z1: run.to };
      // the road texture's lanes run along u; u counts 8-unit tiles along the street
      roadBatch(w).rect(r, ROAD_Y, (x, z) => (run.along === "row" ? [x / 8, (z - lo) / w] : [z / 8, (x - lo) / w]));
    }
  }

  // junctions: plain asphalt over the crossing, with zebra crossings on each arm
  for (const j of plan.junctions) {
    const hx = j.columnWidth / 2;
    const hz = j.rowWidth / 2;
    junctionPatches.rect({ x0: j.x - hx, x1: j.x + hx, z0: j.z - hz, z1: j.z + hz }, JUNCTION_Y);
    const zebra = (x0: number, z0: number, x1: number, z1: number, stripesAlongX: boolean) => {
      // bars run the way traffic goes, spaced across the road
      if (stripesAlongX) for (let z = z0 + 0.4; z < z1 - 0.4; z += 1) paint.rect({ x0, x1, z0: z, z1: z + 0.5 }, PAINT_Y);
      else for (let x = x0 + 0.4; x < x1 - 0.4; x += 1) paint.rect({ x0: x, x1: x + 0.5, z0, z1 }, PAINT_Y);
    };
    if (j.west) zebra(j.x - hx - 2.2, j.z - hz, j.x - hx - 0.4, j.z + hz, true);
    if (j.east) zebra(j.x + hx + 0.4, j.z - hz, j.x + hx + 2.2, j.z + hz, true);
    if (j.north) zebra(j.x - hx, j.z - hz - 2.2, j.x + hx, j.z - hz - 0.4, false);
    if (j.south) zebra(j.x - hx, j.z + hz + 0.4, j.x + hx, j.z + hz + 2.2, false);
  }

  // boulevard middles (the Commonwealth Avenue mall): grass, a path, two rows of trees, lamps and benches
  for (const run of runs) {
    if (run.median <= 0) continue;
    const cross = crossings(plan, run).sort((a, b) => a.at - b.at);
    for (let i = 0; i + 1 < cross.length; i++) {
      const start = cross[i].at + cross[i].width / 2 + 3;
      const end = cross[i + 1].at - cross[i + 1].width / 2 - 3;
      if (end - start < 6) continue;
      const m = run.median / 2;
      const r: Rect = { x0: start, x1: end, z0: run.at - m, z1: run.at + m };
      grassSlabs.slab(r, CURB);
      world.addSurface(r.x0, r.z0, r.x1, r.z1, CURB);
      paths.rect({ x0: start, x1: end, z0: run.at - 1.2, z1: run.at + 1.2 }, CURB + 0.01);
      for (let x = start + 3; x < end - 2; x += 11) {
        plantTree(x, run.at - m + 2, CURB);
        plantTree(x + 4, run.at + m - 2, CURB);
      }
      for (let x = start + 12; x < end - 6; x += 26) {
        lamp(x, run.at - 1.6, Math.PI / 2, CURB);
        props.place(benchId, x + 5, CURB, run.at + 1.8, Math.PI);
        props.place(benchId, x - 5, CURB, run.at - 1.8, 0);
      }
    }
  }

  // ---------------------------------------------------------------------------------------
  // Squares of the map

  /** The ring of sidewalk round a region, on the sides that have a street. */
  const sidewalkRing = (region: Region) => {
    const { lot, streets } = region;
    const pieces: Rect[] = [];
    if (streets.north) pieces.push({ x0: lot.x0, x1: lot.x1, z0: lot.z0, z1: lot.z0 + SIDEWALK });
    if (streets.south) pieces.push({ x0: lot.x0, x1: lot.x1, z0: lot.z1 - SIDEWALK, z1: lot.z1 });
    const z0 = lot.z0 + (streets.north ? SIDEWALK : 0);
    const z1 = lot.z1 - (streets.south ? SIDEWALK : 0);
    if (streets.west) pieces.push({ x0: lot.x0, x1: lot.x0 + SIDEWALK, z0, z1 });
    if (streets.east) pieces.push({ x0: lot.x1 - SIDEWALK, x1: lot.x1, z0, z1 });
    for (const p of pieces) {
      sidewalks.slab(p, CURB);
      world.addSurface(p.x0, p.z0, p.x1, p.z1, CURB);
    }
  };

  /** A whole region paved and raised (blocks of buildings, plazas). */
  const pavedLot = (region: Region) => {
    const { lot } = region;
    sidewalks.slab(lot, CURB);
    world.addSurface(lot.x0, lot.z0, lot.x1, lot.z1, CURB);
  };

  /** Inside the sidewalks. */
  const inner = (region: Region): Rect => {
    const { lot, streets } = region;
    return {
      x0: lot.x0 + (streets.west ? SIDEWALK : 0),
      x1: lot.x1 - (streets.east ? SIDEWALK : 0),
      z0: lot.z0 + (streets.north ? SIDEWALK : 0),
      z1: lot.z1 - (streets.south ? SIDEWALK : 0),
    };
  };

  /**
   * Houses side by side from x0 to x1, their fronts on z = at, going back `depth`
   * (toward +z if `south`). A row facing south is recorded under `key` for signs.
   */
  const terrace = (x0: number, x1: number, at: number, depth: number, south: boolean, styles: FacadeStyle[], heights: [number, number], key: string) => {
    // groups of one to three houses joined together, with a gap between groups
    const houses: [number, number, boolean][] = [];
    let x = x0;
    while (x1 - x >= 5.5) {
      const count = 1 + Math.floor(rand() * 3);
      const group: number[] = [];
      let used = 0;
      for (let i = 0; i < count; i++) {
        const w = between(5.5, 7.5);
        if (x + used + w > x1) break;
        group.push(w);
        used += w;
      }
      if (!group.length) break;
      // only a house in the middle of a row of three has no windows at the sides
      group.forEach((w, i) => houses.push([x + group.slice(0, i).reduce((a, b) => a + b, 0), w, i > 0 && i < group.length - 1]));
      x += used + between(2.5, 4.5);
    }
    const front = south ? at + SETBACK : at - SETBACK;
    houses.forEach(([hx, w, middle]) => {
      const house = put(
        {
          width: w,
          depth,
          height: between(...heights),
          facade: pick(styles),
          seed: Math.floor(rand() * 10000),
          blankSides: middle ? "x" : undefined,
        },
        hx + w / 2,
        front + (south ? depth / 2 : -depth / 2),
      );
      if (!south) facing(key, house, w, depth);
    });
  };

  /** Rowhouses round the edge of a block, back to back with an alley down the middle. */
  const rowBlock = (region: Region, styles: FacadeStyle[], heights: [number, number], key: string) => {
    pavedLot(region);
    const r = inner(region);
    const deep = r.z1 - r.z0;
    if (deep >= 2 * SETBACK + 4 + 10) {
      const d = Math.min(10, (deep - 2 * SETBACK - 4) / 2);
      terrace(r.x0, r.x1, r.z0, d, true, styles, heights, key);
      terrace(r.x0, r.x1, r.z1, d, false, styles, heights, key);
    } else if (deep >= SETBACK + 5) {
      terrace(r.x0, r.x1, r.z0, deep - SETBACK, true, styles, heights, key);
    }
  };

  const towerBlock = (region: Region, heights: number[], key: string) => {
    pavedLot(region);
    const r = inner(region);
    const w = r.x1 - r.x0;
    const d = r.z1 - r.z0;
    const count = heights.length;
    const slot = w / count;
    heights.forEach((h, i) => {
      const width = Math.min(slot - 4, 22);
      const depth = Math.min(d - 6, 20);
      const tower = put({ width, depth, height: h, facade: pick(TOWERS), seed: Math.floor(rand() * 10000) }, r.x0 + slot * (i + 0.5), (r.z0 + r.z1) / 2);
      facing(key, tower, width, depth);
    });
    // a little plaza on the Boylston side (the south side is kept for billboards)
    plantTree(r.x0 + 2.5, r.z0 + 2.5, CURB);
    plantTree(r.x1 - 2.5, r.z0 + 2.5, CURB);
    props.place(benchId, (r.x0 + r.x1) / 2, CURB, r.z0 + 1.5, 0);
  };

  const plaza = (region: Region) => {
    pavedLot(region);
    const r = inner(region);
    const cx = (r.x0 + r.x1) / 2;
    const cz = (r.z0 + r.z1) / 2;
    props.place(fountainId, cx, CURB, cz);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      plantTree(cx + dx * (r.x1 - r.x0) * 0.32, cz + dz * (r.z1 - r.z0) * 0.32, CURB);
      props.place(benchId, cx + dx * 6, CURB, cz + dz * 6, Math.atan2(-dx, -dz));
    }
    // lamps round the fountain, arms pointing in
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) lamp(cx + dx * 9, cz + dz * 7, Math.atan2(dz, -dx));
  };

  /** Paths, ponds and features in a park, then trees wherever there's room. */
  const park = (region: Region, kind: "park" | "garden" | "fens" | "esplanade") => {
    sidewalkRing(region);
    const r = inset(inner(region), 1);
    const cx = (r.x0 + r.x1) / 2;
    const cz = (r.z0 + r.z1) / 2;
    const segs: [number, number, number, number][] = [];
    const ponds2: { x: number; z: number; rx: number; rz: number }[] = [];
    const keepClear: { x: number; z: number; r: number }[] = [];

    const path = (x0: number, z0: number, x1: number, z1: number, w = 2.4) => {
      paths.strip(x0, z0, x1, z1, w, PATH_Y);
      segs.push([x0, z0, x1, z1]);
    };
    const pond = (x: number, z: number, rx: number, rz: number) => {
      const g = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2).scale(rx, 1, rz).translate(x, POND_Y, z);
      ponds.add(g, true);
      // a stone rim, then circles along the long side to keep you out
      const rim = new THREE.RingGeometry(1, 1.06, 28).rotateX(-Math.PI / 2).scale(rx, 1, rz).translate(x, POND_Y + 0.02, z);
      stone.add(rim, true);
      ponds2.push({ x, z, rx, rz });
      const n = Math.max(1, Math.round(Math.max(rx, rz) / Math.min(rx, rz)));
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
        const long = rx > rz;
        const rr = Math.min(rx, rz);
        world.add(circle(x + (long ? t * (rx - rr) : 0), z + (long ? 0 : t * (rz - rr)), rr));
      }
    };

    if (kind === "esplanade") {
      // a path along the river, trees on the city side, benches looking at the water
      const pz = r.z0 + 3;
      path(r.x0, pz, r.x1, pz, 3);
      for (let x = r.x0 + 6; x < r.x1 - 4; x += 18) {
        lamp(x, pz + 2, Math.PI / 2, 0);
        props.place(benchId, x + 8, 0, pz - 2, Math.PI);
      }
      for (let x = r.x0 + 3; x < r.x1; x += between(10, 15)) {
        const z = between(pz + 6, r.z1 - 2);
        if (!reserved(x, z)) plantTree(x, z);
      }
      return;
    }

    // a loop round the inside and paths across
    const m = 3;
    path(r.x0 + m, r.z0 + m, r.x1 - m, r.z0 + m);
    path(r.x0 + m, r.z1 - m, r.x1 - m, r.z1 - m);
    path(r.x0 + m, r.z0 + m, r.x0 + m, r.z1 - m);
    path(r.x1 - m, r.z0 + m, r.x1 - m, r.z1 - m);
    if (kind === "park") {
      path(r.x0 + m, r.z0 + m, r.x1 - m, r.z1 - m);
      path(r.x1 - m, r.z0 + m, r.x0 + m, r.z1 - m);
      path(cx, r.z0 + m, cx, r.z1 - m);
      pond(cx - (r.x1 - r.x0) * 0.22, cz + 14, 10, 10);
      props.place(bandstandId, cx + (r.x1 - r.x0) * 0.2, 0, cz - 16);
      keepClear.push({ x: cx + (r.x1 - r.x0) * 0.2, z: cz - 16, r: 7 });
    } else if (kind === "garden") {
      path(r.x0 + m, cz - 28, r.x1 - m, cz - 28);
      path(r.x0 + m, cz + 28, r.x1 - m, cz + 28);
      pond(cx, cz, Math.min(9, (r.x1 - r.x0) / 2 - 8), 20);
    } else {
      // the Fens: a long, narrow stretch of water, paths either side
      path(cx, r.z0 + m, cx, r.z1 - m);
      pond(r.x0 + 12, cz - 30, 6, 34);
      pond(r.x0 + 12, cz + 50, 6, 22);
    }

    const nearPath = (x: number, z: number, gap: number) =>
      segs.some(([x0, z0, x1, z1]) => {
        const dx = x1 - x0;
        const dz = z1 - z0;
        const t = THREE.MathUtils.clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz), 0, 1);
        return Math.hypot(x - (x0 + t * dx), z - (z0 + t * dz)) < gap;
      });
    const inPond = (x: number, z: number, gap: number) => ponds2.some((p) => ((x - p.x) / (p.rx + gap)) ** 2 + ((z - p.z) / (p.rz + gap)) ** 2 < 1);

    // lamps and benches along the paths
    for (const [x0, z0, x1, z1] of segs) {
      const length = Math.hypot(x1 - x0, z1 - z0);
      const nx = -(z1 - z0) / length;
      const nz = (x1 - x0) / length;
      for (let t = 12; t < length - 6; t += 26) {
        const x = x0 + ((x1 - x0) * t) / length;
        const z = z0 + ((z1 - z0) * t) / length;
        if (inPond(x, z, 2)) continue;
        lamp(x + nx * 1.8, z + nz * 1.8, Math.atan2(nz, -nx), 0);
        if (!inPond(x - nx * 2, z - nz * 2, 1.5)) props.place(benchId, x - nx * 2.1 + ((x1 - x0) / length) * 5, 0, z - nz * 2.1 + ((z1 - z0) / length) * 5, Math.atan2(nx, nz));
      }
    }

    // trees wherever there's room
    const planted: [number, number][] = [];
    const tries = ((r.x1 - r.x0) * (r.z1 - r.z0)) / (kind === "fens" ? 36 : 50);
    for (let i = 0; i < tries; i++) {
      const x = between(r.x0 + 1.5, r.x1 - 1.5);
      const z = between(r.z0 + 1.5, r.z1 - 1.5);
      if (nearPath(x, z, 2.6) || inPond(x, z, 2) || keepClear.some((k) => Math.hypot(x - k.x, z - k.z) < k.r)) continue;
      if (reserved(x, z) || planted.some(([px, pz]) => Math.hypot(px - x, pz - z) < 6.5)) continue;
      planted.push([x, z]);
      plantTree(x, z);
    }
  };

  /** Big brick buildings round a green quad. */
  const campus = (region: Region, key: string) => {
    sidewalkRing(region);
    const r = inner(region);
    const depth = 13;
    const edge = (x0: number, x1: number, z: number, south: boolean) => {
      let x = x0;
      while (x1 - x > 16) {
        const width = Math.min(between(20, 28), x1 - x);
        const hall = put({ width, depth, height: between(13, 19), facade: CAMPUS, seed: Math.floor(rand() * 10000) }, x + width / 2, z + (south ? depth / 2 : -depth / 2), 0);
        // the north side's buildings face south, onto the quad
        if (south) facing(key, hall, width, depth);
        x += width + between(9, 14);
      }
    };
    edge(r.x0 + 1, r.x1 - 1, r.z0 + 1, true);
    edge(r.x0 + 1, r.x1 - 1, r.z1 - 1, false);
    // the quad
    const q: Rect = { x0: r.x0 + 4, x1: r.x1 - 4, z0: r.z0 + depth + 5, z1: r.z1 - depth - 5 };
    if (q.z1 - q.z0 > 10) {
      const cx = (q.x0 + q.x1) / 2;
      const cz = (q.z0 + q.z1) / 2;
      paths.strip(q.x0, cz, q.x1, cz, 3, PATH_Y);
      paths.strip(cx, q.z0, cx, q.z1, 3, PATH_Y);
      paths.strip(q.x0, q.z0, q.x1, q.z1, 2.4, PATH_Y);
      for (let x = q.x0 + 4; x < q.x1 - 3; x += 9) {
        plantTree(x, q.z0 + 2);
        plantTree(x + 4, q.z1 - 2);
      }
      for (const dx of [-12, 12]) {
        lamp(cx + dx, cz - 2.2, Math.PI / 2, 0);
        props.place(benchId, cx + dx + 4, 0, cz + 2.2, Math.PI);
      }
    }
  };

  // where the billboards go (worked out first, so parks keep the spots clear of trees)
  const regionAt = (col: number, row: number) => plan.cells[row][col].region;
  const boards = data.content.billboards.flatMap(({ cell, items, along: at }) => {
    const r = inner(regionAt(...cell));
    return items.map((id, i) => ({ id, x: r.x0 + (r.x1 - r.x0) * (at?.[i] ?? (i + 0.5) / items.length), z: r.z1 - 1.8 }));
  });
  function reserved(x: number, z: number): boolean {
    return boards.some((b) => Math.abs(b.x - x) < 8.5 && Math.abs(b.z - z) < 4.5);
  }

  for (const region of plan.regions) {
    const first = region.cells[0];
    const key = `${first.col},${first.row}`;
    const area = data.areas.find((a) => first.col >= a.from[0] && first.col <= a.to[0] && first.row >= a.from[1] && first.row <= a.to[1])?.name;
    switch (region.kind) {
      case "rowhouses":
        rowBlock(region, area === "South End" ? SOUTH_END : BACK_BAY, area === "South End" ? [10, 13.5] : [11.5, 15.5], key);
        break;
      case "shops":
        rowBlock(region, SHOPS, [8, 11.5], key);
        break;
      case "towers":
        towerBlock(region, data.towerHeights?.[key] ?? [between(30, 55)], key);
        break;
      case "plaza":
        plaza(region);
        break;
      case "campus":
        campus(region, key);
        break;
      case "park":
      case "garden":
      case "fens":
      case "esplanade":
        park(region, region.kind);
        break;
      case "water":
        break;
    }
  }

  // ---------------------------------------------------------------------------------------
  // Along the streets. Seen from the camera (south-east), the far side of a street is
  // north or west of it: trees go there, where they can't hide the road. Lamps line the
  // far side, and the near side too on wide streets. Wide streets get bus stops on the
  // far side too, open to the road, so their ads face the road and the camera.

  let stopCount = 0;
  for (const run of runs) {
    const half = run.width / 2;
    const wide = run.width >= MAIN_STREET && run.median === 0;
    for (const side of [-1, 1]) {
      if (side === 1 && !wide) continue;
      const curb = run.at + side * half;
      // which way a lamp's arm points: back over the road
      const toRoad = run.along === "row" ? (side === 1 ? Math.PI / 2 : -Math.PI / 2) : side === 1 ? Math.PI : 0;
      const spot = (t: number, out: number): [number, number] => (run.along === "row" ? [t, curb + side * out] : [curb + side * out, t]);
      const stopsHere = side === -1 && wide ? along(plan, run, STOP_SPACING, 12, 30) : [];
      for (const t of stopsHere) {
        const [x, z] = spot(t, 1.2);
        // the shelter's open side (and the ad inside it) faces the road: south or east
        const stop = stops[stopCount++ % stops.length];
        props.place(stop.model, x, CURB, z, run.along === "row" ? 0 : Math.PI / 2);
        // you read it standing in front, at the curb
        const [fx, fz] = spot(t, 0);
        readables.push({ at: new THREE.Vector3(fx, 0, fz), reach: 3.6, promptAt: new THREE.Vector3(x, CURB + 4.1, z), card: stop.card });
        const [bx, bz] = spot(t + SHELTER + 1, 0.6);
        props.place(binId, bx, CURB, bz);
      }
      const lamps = along(plan, run, LAMP_SPACING, 5, side === 1 ? LAMP_SPACING / 2 : 0).filter((t) => !stopsHere.some((s) => Math.abs(s - t) < SHELTER + 2));
      for (const t of lamps) lamp(...spot(t, 0.5), toRoad);
      if (side === -1) {
        for (const t of along(plan, run, TREE_SPACING, 4, 3)) {
          if (lamps.some((l) => Math.abs(l - t) < 2.5) || stopsHere.some((s) => Math.abs(s - t) < SHELTER + 2.5)) continue;
          plantTree(...spot(t, 1.35), CURB);
        }
      }
    }
  }

  // ---------------------------------------------------------------------------------------
  // Content: billboards along the south edge of their squares, facing south (the camera
  // sees south and east faces), and name signs over the doors of south-facing buildings

  for (const { id, x, z } of boards) {
    {
      const face = lightbox(billboardArt(CONTENT[id].sign));
      signGlows.push(face.glow);
      const board = billboard(face.material);
      // its own copies of the shared metal, so it can fade on its own when it's in the way
      board.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.material = Array.isArray(o.material) ? o.material.map((m) => (m === face.material ? m : m.clone())) : o.material.clone();
        }
      });
      // on a paved square it stands on the paving; in a park, on the grass
      const ground = world.groundHeight(x, z);
      board.position.set(x, ground, z);
      city.add(board);
      world.addObject(board);
      seeThrough.add(board);
      readables.push({ at: new THREE.Vector3(x, 0, z + 2.5), reach: 5.5, promptAt: new THREE.Vector3(x, ground + 11.8, z), card: CONTENT[id].card });
    }
  }

  for (const { cell, index, item } of data.content.signs) {
    const spot = fronts.get(`${cell[0]},${cell[1]}`)?.[index];
    if (!spot) {
      console.warn(`${data.name}: no south-facing building ${index} in square ${cell} for the "${item}" sign`);
      continue;
    }
    const design = CONTENT[item].sign;
    const width = Math.min(signWidth(design), spot.width - 0.6);
    const face = lightbox(signArt(design, width));
    signGlows.push(face.glow);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, SIGN_HEIGHT), face.material);
    // over the door, just proud of the wall
    sign.position.set(0, 3, spot.depth / 2 + 0.05);
    spot.building.add(sign);
    seeThrough.addPart(spot.building, sign);
    const groundY = spot.building.position.y;
    readables.push({
      at: new THREE.Vector3(spot.x, 0, spot.z + 2.2),
      reach: 4,
      promptAt: new THREE.Vector3(spot.x, groundY + 4.6, spot.z),
      card: CONTENT[item].card,
    });
  }

  // ---------------------------------------------------------------------------------------
  // Edges: invisible walls just outside the outer streets, and woods beyond them

  const edgeGap = 3;
  const west = bounds.x0 - data.columnWidths[0] / 2 - edgeGap;
  const east = bounds.x1 + data.columnWidths[data.columnWidths.length - 1] / 2 + edgeGap;
  const south = bounds.z1 + data.rowWidths[data.rowWidths.length - 1] / 2 + edgeGap;
  world.add(box(west - 1, (bankZ + south) / 2, 2, south - bankZ + 10));
  world.add(box(east + 1, (bankZ + south) / 2, 2, south - bankZ + 10));
  world.add(box((west + east) / 2, south + 1, east - west + 10, 2));
  const woods = (x0: number, x1: number, z0: number, z1: number) => {
    for (let x = x0; x < x1; x += 5.5) {
      for (let z = z0; z < z1; z += 5.5) decor.place(pick(decorTreeIds), x + between(-1.5, 1.5), 0, z + between(-1.5, 1.5), rand() * 6, between(0.9, 1.3));
    }
  };
  woods(west - 40, west - 1, bankZ + 4, south + 40);
  woods(east + 1, east + 40, bankZ + 4, south + 40);
  woods(west - 1, east + 1, south + 1, south + 40);

  // ---------------------------------------------------------------------------------------

  for (const batch of [sidewalks, grassSlabs, paths, junctionPatches, paint, ponds, stone, ...roadBatches.values()]) batch.finish(city);
  props.finish(city);
  decor.finish(city);

  // freeze the static city: its transforms are computed now and never again each frame
  city.traverse((o) => {
    o.matrixAutoUpdate = false;
    o.updateMatrix();
  });
  city.updateMatrixWorld(true);
  city.matrixWorldAutoUpdate = false;

  // the car parked at the start, and you on the sidewalk beside it
  const car = new DrivableCar(lights, skids);
  scene.add(car.group);
  car.place(data.start.x, data.start.z, data.start.heading, world);
  const walker = new Walker();
  scene.add(walker.group);
  walker.place(data.start.walker.x, data.start.walker.z, 0.6, world);

  const [w0, n0, e0, s0] = data.loop;
  const route = lapRoute({ x0: data.columns[w0], x1: data.columns[e0], z0: data.rows[n0], z1: data.rows[s0] }, 2.6, 8);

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
    route,
  };
}
