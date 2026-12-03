import * as THREE from "three";

/**
 * Something in the city that gives off light: a streetlight, one of the car's
 * lamps (lit building faces can be too, but that's switched off for now). All
 * of them are spot lights (one shadow map each, which is 6x cheaper than an
 * all-round point light).
 */
export interface LightSource {
  readonly position: THREE.Vector3;
  /** Where the light points. */
  readonly target: THREE.Vector3;
  readonly colour: THREE.Color;
  /** Strength in candela when fully on. */
  power: number;
  /** 0-1, set by whoever owns the light (how many windows are lit, for example). */
  level: number;
  /** Only shines when it's dark (streetlights, headlights). */
  nightOnly: boolean;
  /** Half-angle of the cone, radians. */
  angle: number;
  penumbra: number;
  /** How far the light reaches. */
  distance: number;
  /** Moves every frame (headlights), so its shadows are redrawn every frame. */
  moving: boolean;
  /**
   * Gets a real light before any ordinary source while it shines nearby. Used
   * for the car's lamps, so a pair never loses one of its two lights.
   */
  priority: boolean;
}

/** Something that moves around and must cast fresh shadows when it's near a light. */
export interface Mover {
  readonly position: THREE.Vector3;
  /** True if it moved since the last frame. */
  moved: boolean;
}

interface Slot {
  light: THREE.SpotLight;
  source: LightSource | null;
  /** Fades lights in and out as sources swap, so nothing pops. */
  weight: number;
}

/** Only lights this close to the middle of the view are considered. */
const RANGE = 42;
/** Seconds to fade a light fully in or out. */
const FADE = 0.35;
const SHADOW_SIZE = 512;
/** Added to a priority source's score so it always ranks above ordinary ones. */
const PRIORITY = 1e6;

function strength(source: LightSource, darkness: number): number {
  return source.power * source.level * (source.nightOnly ? darkness : 1);
}

/**
 * Real lights are expensive, so a small fixed pool of shadow-casting spot
 * lights is handed out to the strongest light sources near the middle of the
 * screen. Shadows from lights that aren't moving are drawn once and reused;
 * they are only redrawn when the light moves, swaps to a new source, or
 * something that moves (the car) is within its reach.
 */
export class LocalLights {
  readonly sources: LightSource[] = [];
  /** Pool lights currently lighting something. */
  active = 0;
  /** Shadow maps redrawn in the last frame. */
  shadowRedraws = 0;
  private readonly slots: Slot[] = [];
  private readonly ranked: { source: LightSource; score: number }[] = [];

  constructor(
    private readonly scene: THREE.Scene,
    /** Hard cap from the GPU: every shadow map needs a texture unit in every material. */
    private readonly maxLights: number,
  ) {}

  add(source: LightSource): LightSource {
    this.sources.push(source);
    return source;
  }

  /** How many real lights to use. Changing it recompiles the materials, so only do it from settings. */
  setBudget(count: number): void {
    const budget = THREE.MathUtils.clamp(Math.round(count), 0, this.maxLights);
    while (this.slots.length > budget) {
      const slot = this.slots.pop()!;
      this.scene.remove(slot.light, slot.light.target);
      slot.light.dispose();
    }
    while (this.slots.length < budget) {
      const light = new THREE.SpotLight(0xffffff, 0, 10, 0.8, 0.5, 2);
      light.castShadow = true;
      light.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
      light.shadow.camera.near = 0.3;
      light.shadow.bias = -0.0008;
      light.shadow.normalBias = 0.02;
      light.shadow.autoUpdate = false; // redrawn only when needed (see update)
      light.shadow.needsUpdate = true; // draw it once so it never samples an empty map
      this.scene.add(light, light.target);
      this.slots.push({ light, source: null, weight: 0 });
    }
  }

  get budget(): number {
    return this.slots.length;
  }

  update(focus: THREE.Vector3, darkness: number, dt: number, movers: Mover[]): void {
    // rank the sources near the middle of the view by how bright they look there
    this.ranked.length = 0;
    for (const source of this.sources) {
      const power = strength(source, darkness);
      if (power <= 0.01) continue;
      const dx = source.position.x - focus.x;
      const dz = source.position.z - focus.z;
      const d = Math.hypot(dx, dz);
      if (d > RANGE) continue;
      const score = power / (1 + (d / 12) ** 2);
      this.ranked.push({ source, score: source.priority ? PRIORITY + score : score });
    }
    this.ranked.sort((a, b) => b.score - a.score);
    const wanted = new Set(this.ranked.slice(0, this.slots.length).map((r) => r.source));

    // keep lights on sources that are still wanted; fade out the rest
    const step = dt / FADE;
    for (const slot of this.slots) {
      if (!slot.source) continue;
      if (wanted.has(slot.source)) {
        slot.weight = Math.min(1, slot.weight + step);
        wanted.delete(slot.source);
      } else {
        slot.weight -= step;
        if (slot.weight <= 0) {
          slot.weight = 0;
          slot.source = null;
        }
      }
    }
    // hand free lights to newly wanted sources (strongest first)
    for (const { source } of this.ranked) {
      if (!wanted.has(source)) continue;
      const free = this.slots.find((s) => s.source === null);
      if (!free) break;
      free.source = source;
      free.weight = 0;
      free.light.shadow.needsUpdate = true;
      wanted.delete(source);
    }

    this.active = 0;
    this.shadowRedraws = 0;
    for (const slot of this.slots) {
      const { light, source } = slot;
      if (!source) {
        light.intensity = 0;
        continue;
      }
      light.position.copy(source.position);
      light.target.position.copy(source.target);
      light.target.updateMatrixWorld();
      light.color.copy(source.colour);
      light.angle = source.angle;
      light.penumbra = source.penumbra;
      light.distance = source.distance;
      light.shadow.camera.far = source.distance;
      light.intensity = strength(source, darkness) * slot.weight;
      if (light.intensity <= 0) continue;
      this.active++;

      if (!light.shadow.needsUpdate) {
        const reach = source.distance + 2;
        light.shadow.needsUpdate =
          source.moving || movers.some((m) => m.moved && m.position.distanceToSquared(source.position) < reach * reach);
      }
      if (light.shadow.needsUpdate) this.shadowRedraws++;
    }
  }
}
