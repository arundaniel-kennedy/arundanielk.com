import * as THREE from "three";
import { bostonDay } from "../core/skyClock";
import { rng, type WindowRect } from "../gen/textures";
import type { LightSource, LocalLights } from "./localLights";

/** Lamp colours behind the windows: mostly warm yellow, some bright, a few orange. */
const COLOURS = ["#f4d26b", "#f4d26b", "#fff1b0", "#f39a6b"];
/** How many windows in each area are still lit at midnight. They go out one by one until 4:00. */
const LATE_WINDOWS = 9;
/**
 * The window schedule runs separately in each square of the city this many
 * units across (about one screen), so wherever you are there are a few lights
 * on late at night.
 */
export const AREA_SIZE = 48;
/**
 * Off for now: lit windows glow but don't light the street or cast shadows.
 * Set to true to bring the light spill back (one real light per building face).
 */
const WINDOWS_LIGHT_STREET = false;
/** Light thrown out of a building face per lit window, and the most one face gives. */
const POWER_PER_WINDOW = 3;
const MAX_FACE_POWER = 16;
/** Only windows up to this high (their centre, in world units) light the street below. */
const STREET_REACH = 9;

/**
 * How many windows may be lit at a Boston `hour` (0-24), out of `total` in one area.
 * - noon to 21:00: all of them (each still waits for it to get dark)
 * - 21:00 to midnight: fewer and fewer, down to LATE_WINDOWS
 * - midnight to 4:00: the last ones go out one at a time
 * - 4:00 to noon: none
 */
export function windowsAllowed(hour: number, total: number): number {
  if (hour >= 12 && hour < 21) return total;
  if (hour >= 21) {
    const t = (hour - 21) / 3;
    const eased = t * t * (3 - 2 * t);
    return Math.round(total + (Math.min(LATE_WINDOWS, total) - total) * eased);
  }
  if (hour < 4) return Math.min(total, Math.ceil((LATE_WINDOWS * (4 - hour)) / 4));
  return 0;
}

/** Turns a string into a 32-bit seed. */
function seedFrom(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return hash >>> 0;
}

/** One outside face of a building that shows a facade texture, in the building's own coordinates. */
export interface FaceSpec {
  center: THREE.Vector3;
  normal: THREE.Vector3;
  width: number;
  height: number;
}

interface Pane {
  facade: Facade;
  rect: WindowRect;
  colour: string;
  lit: boolean;
  /** Tonight's switch-off order within its area: rank 0 stays on the longest. */
  rank: number;
  /** How dark it has to be (Daylight's night factor, 0-1) before this one switches on. */
  onAt: number;
}

interface Face extends FaceSpec {
  /** Along the face from left to right as seen from outside (matches the texture's u). */
  right: THREE.Vector3;
  light: LightSource;
}

interface Facade {
  owner: THREE.Object3D;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  localFaces: FaceSpec[];
  faces: Face[];
  panes: Pane[];
  /** Lit windows changed since the light sources were last placed. */
  dirty: boolean;
}

interface Area {
  panes: Pane[];
  key: string;
}

const UP = new THREE.Vector3(0, 1, 0);
const _sum = new THREE.Vector3();

/**
 * Every window in the city as its own light. They come on one by one as it
 * gets dark, start going out at 21:00, are down to a handful per area by
 * midnight and are all off by 4:00. Which ones stay up late is shuffled every
 * night. Each building face with lit windows can also be a real light source
 * that spills onto the street (see LocalLights), but that's off for now
 * (WINDOWS_LIGHT_STREET).
 */
export class WindowLights {
  /** How many windows are lit right now. */
  lit = 0;
  private readonly facades: Facade[] = [];
  private readonly pending: Facade[] = [];
  private readonly areas = new Map<string, Area>();
  private readonly pickColour = rng(41);
  private night = "";

  constructor(private readonly lights: LocalLights) {}

  /**
   * Registers one facade texture: `glow` is its emissive canvas, `windows` where
   * the windows are on it, `faces` the building faces that show it.
   */
  add(owner: THREE.Object3D, glow: THREE.CanvasTexture, windows: WindowRect[], faces: FaceSpec[]): void {
    const facade: Facade = {
      owner,
      ctx: (glow.image as HTMLCanvasElement).getContext("2d")!,
      texture: glow,
      localFaces: faces,
      faces: [],
      panes: [],
      dirty: true,
    };
    for (const rect of windows) {
      const colour = COLOURS[Math.floor(this.pickColour() * COLOURS.length)];
      facade.panes.push({ facade, rect, colour, lit: false, rank: 0, onAt: 1 });
    }
    this.facades.push(facade);
    // where it is in the world isn't known until the building has been placed
    this.pending.push(facade);
  }

  /** `hour` is Boston local time (0-24); `darkness` is Daylight's night factor (0 by day, 1 at night). */
  update(date: Date, hour: number, darkness: number): void {
    if (this.pending.length) this.placePending();

    // a night runs from noon to noon, named after its evening
    const night = bostonDay(new Date(date.getTime() - 12 * 3_600_000));
    if (night !== this.night) {
      this.night = night;
      for (const area of this.areas.values()) this.shuffle(area, seedFrom(`${night}|${area.key}`));
    }

    let lit = 0;
    for (const area of this.areas.values()) {
      const allowed = windowsAllowed(hour, area.panes.length);
      for (const pane of area.panes) {
        const on = pane.rank < allowed && darkness >= pane.onAt;
        if (on) lit++;
        if (on === pane.lit) continue;
        pane.lit = on;
        const { facade } = pane;
        const { x, y, w, h } = pane.rect;
        facade.ctx.fillStyle = on ? pane.colour : "#000000";
        facade.ctx.fillRect(x, y, w, h);
        facade.texture.needsUpdate = true;
        facade.dirty = true;
      }
    }
    this.lit = lit;

    for (const facade of this.facades) if (facade.dirty) this.aimLights(facade);
  }

  /** Works out where newly placed buildings' faces are, which area they belong to, and gives each face a light. */
  private placePending(): void {
    for (const facade of this.pending) {
      facade.owner.updateWorldMatrix(true, false);
      const matrix = facade.owner.matrixWorld;
      const turn = new THREE.Matrix3().setFromMatrix4(matrix);
      // with the spill off, faces get no light (so aimLights has nothing to do)
      if (WINDOWS_LIGHT_STREET) {
        for (const local of facade.localFaces) {
          const center = local.center.clone().applyMatrix4(matrix);
          const normal = local.normal.clone().applyMatrix3(turn).normalize();
          const light = this.lights.add({
            position: new THREE.Vector3(),
            target: new THREE.Vector3(),
            colour: new THREE.Color("#ffd98a"),
            power: 0,
            level: 1,
            nightOnly: false,
            angle: 1.05,
            penumbra: 1,
            distance: 12,
            moving: false,
            priority: false,
          });
          facade.faces.push({ ...local, center, normal, right: new THREE.Vector3().crossVectors(UP, normal), light });
        }
      }

      const origin = new THREE.Vector3().setFromMatrixPosition(matrix);
      const key = `${Math.floor(origin.x / AREA_SIZE)},${Math.floor(origin.z / AREA_SIZE)}`;
      let area = this.areas.get(key);
      if (!area) {
        area = { key, panes: [] };
        this.areas.set(key, area);
      }
      area.panes.push(...facade.panes);
    }
    this.pending.length = 0;
    this.night = ""; // reshuffle so the new windows get a place in tonight's order
  }

  /** Puts each face's light just outside its lower lit windows, pointing down at the street. */
  private aimLights(facade: Facade): void {
    facade.dirty = false;
    const texW = facade.texture.image.width as number;
    const texH = facade.texture.image.height as number;
    for (const face of facade.faces) {
      let count = 0;
      let across = 0;
      let height = 0;
      for (const pane of facade.panes) {
        if (!pane.lit) continue;
        const y = face.center.y + (0.5 - (pane.rect.y + pane.rect.h / 2) / texH) * face.height;
        if (y > STREET_REACH) continue;
        count++;
        across += ((pane.rect.x + pane.rect.w / 2) / texW - 0.5) * face.width;
        height += y;
      }
      face.light.power = Math.min(MAX_FACE_POWER, count * POWER_PER_WINDOW);
      if (count === 0) continue;
      _sum.copy(face.center).addScaledVector(face.right, across / count);
      _sum.y = height / count;
      face.light.position.copy(_sum).addScaledVector(face.normal, 0.4);
      face.light.target.copy(face.light.position).addScaledVector(face.normal, 4);
      face.light.target.y = 0;
    }
  }

  /** A new random order for tonight in one area: who stays up late, and how dark it gets before each light goes on. */
  private shuffle(area: Area, seed: number): void {
    const rand = rng(seed);
    const order = area.panes.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    order.forEach((index, rank) => {
      const pane = area.panes[index];
      pane.rank = rank;
      pane.onAt = 0.05 + rand() * 0.75;
    });
  }
}
