import * as THREE from "three";
import { skyDirection, solarPosition, type SunPosition } from "../world/sun";

/** A glowing material (lamp, headlight) and how bright it is by day and at night. */
export interface Glow {
  material: THREE.MeshToonMaterial;
  day: number;
  night: number;
  /** Multiplies both, for lights that switch: 0 = off, 1 = normal, more = brighter (brake lights). */
  level?: number;
}

export interface SceneLights {
  /** The one shadow-casting light: the sun by day, the moon at night. */
  sun: THREE.DirectionalLight;
  ambient: THREE.AmbientLight;
  hemi: THREE.HemisphereLight;
}

/**
 * Lighting at a given sun height. Between keys everything blends, so the light
 * warms from white to gold to orange as the sun sets, the fill light (what
 * shadows look like) turns peach, then purple, then night blue.
 */
interface LightKey {
  /** Sun elevation in degrees. */
  elevation: number;
  sky: string;
  /** Colour and strength of the main light (the sun by day, the moon by night). */
  light: string;
  lightIntensity: number;
  ambient: string;
  ambientIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  /** 0 = full day, 1 = full night (street lamps, headlights). */
  night: number;
}

const KEYS: LightKey[] = [
  // deep night: cool moonlight
  { elevation: -18, sky: "#0b0e22", light: "#9cb2e4", lightIntensity: 0.75, ambient: "#34407a", ambientIntensity: 0.85, hemiSky: "#2e3a70", hemiGround: "#121a32", hemiIntensity: 0.35, night: 1 },
  { elevation: -9, sky: "#171b42", light: "#a8b8e4", lightIntensity: 0.7, ambient: "#40437e", ambientIntensity: 0.78, hemiSky: "#3a3f80", hemiGround: "#181d34", hemiIntensity: 0.35, night: 1 },
  // dusk / dawn: no direct light, purple fill (the moon hands over to the sun here)
  { elevation: -4, sky: "#3d2f66", light: "#ff7438", lightIntensity: 0, ambient: "#6a5c98", ambientIntensity: 0.66, hemiSky: "#6b5299", hemiGround: "#241c36", hemiIntensity: 0.34, night: 0.8 },
  // sunrise / sunset: low orange sun
  { elevation: 0, sky: "#d9776a", light: "#ff7438", lightIntensity: 0.75, ambient: "#a5809f", ambientIntensity: 0.7, hemiSky: "#f08a64", hemiGround: "#33233a", hemiIntensity: 0.36, night: 0.4 },
  // golden hour
  { elevation: 5, sky: "#f0a877", light: "#ff9c55", lightIntensity: 1.55, ambient: "#cfa6a0", ambientIntensity: 0.76, hemiSky: "#f4c27a", hemiGround: "#3f4a35", hemiIntensity: 0.36, night: 0 },
  { elevation: 14, sky: "#a7d2ec", light: "#ffd6a4", lightIntensity: 2.1, ambient: "#c4cbec", ambientIntensity: 0.85, hemiSky: "#bfe0f3", hemiGround: "#4a7a4a", hemiIntensity: 0.35, night: 0 },
  // full day
  { elevation: 35, sky: "#79c0ea", light: "#fff3dc", lightIntensity: 2.4, ambient: "#c9d6ff", ambientIntensity: 0.9, hemiSky: "#bfe5f7", hemiGround: "#4a8c4f", hemiIntensity: 0.35, night: 0 },
  { elevation: 90, sky: "#6fbbea", light: "#fffaf0", lightIntensity: 2.6, ambient: "#cdd9ff", ambientIntensity: 0.92, hemiSky: "#c6e8f8", hemiGround: "#4a8c4f", hemiIntensity: 0.35, night: 0 },
];

/** Below this the main light comes from the moon. The light is fully off here, so the switch can't be seen. */
const MOON_HANDOVER = -4;
/** The moon isn't simulated yet: it rides high, opposite the sun. */
const MOON_ELEVATION = 42;
/** Keep the sun's light just above the horizon while it sets, so it never shines up from underground. */
const MIN_LIGHT_ELEVATION = 3;

const scratch = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _target = new THREE.Vector3();

/** Half the width of the area the sun's shadows cover, around wherever you are. */
const SHADOW_REACH = 55;

/** Soft fill plus a sun that casts crisp shadows (colours and direction come from Daylight). */
export function createSceneLights(scene: THREE.Scene): SceneLights {
  const ambient = new THREE.AmbientLight();
  const hemi = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -SHADOW_REACH;
  sc.right = SHADOW_REACH;
  sc.top = SHADOW_REACH;
  sc.bottom = -SHADOW_REACH;
  sc.near = 1;
  sc.far = 240;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(ambient, hemi, sun, sun.target);
  return { sun, ambient, hemi };
}

function blend(from: string, to: string, t: number, out: THREE.Color): void {
  out.set(from).lerp(scratch.set(to), t);
}

/** Moves the sun to where it really is over Boston and colours the light, sky and glows to match. */
export class Daylight {
  readonly sun: SunPosition = { azimuth: 180, elevation: 45 };
  /** 0 by day, 1 at night. */
  night = 0;
  readonly sky = new THREE.Color();
  private readonly direction = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    private readonly lights: SceneLights,
    private readonly glows: Glow[],
  ) {
    scene.background = this.sky;
  }

  /**
   * `focus`: where the camera is looking. The sun's shadows only cover an area
   * about 110 units across, so that area follows you, moving in whole shadow
   * pixels so the shadow edges don't shimmer as it goes.
   */
  update(date: Date, focus?: THREE.Vector3): void {
    Object.assign(this.sun, solarPosition(date));
    const el = this.sun.elevation;
    const { sun, ambient, hemi } = this.lights;

    // the two keys around the current elevation, and how far between them we are
    let i = 0;
    while (i < KEYS.length - 2 && el > KEYS[i + 1].elevation) i++;
    const a = KEYS[i];
    const b = KEYS[i + 1];
    const t = THREE.MathUtils.clamp((el - a.elevation) / (b.elevation - a.elevation), 0, 1);
    const lerp = (from: number, to: number) => THREE.MathUtils.lerp(from, to, t);

    blend(a.sky, b.sky, t, this.sky);
    blend(a.light, b.light, t, sun.color);
    sun.intensity = lerp(a.lightIntensity, b.lightIntensity);
    blend(a.ambient, b.ambient, t, ambient.color);
    ambient.intensity = lerp(a.ambientIntensity, b.ambientIntensity);
    blend(a.hemiSky, b.hemiSky, t, hemi.color);
    blend(a.hemiGround, b.hemiGround, t, hemi.groundColor);
    hemi.intensity = lerp(a.hemiIntensity, b.hemiIntensity);
    this.night = lerp(a.night, b.night);

    // direction: the real sun by day, a stand-in moon at night
    const from: SunPosition =
      el > MOON_HANDOVER
        ? { azimuth: this.sun.azimuth, elevation: Math.max(el, MIN_LIGHT_ELEVATION) }
        : { azimuth: (this.sun.azimuth + 180) % 360, elevation: MOON_ELEVATION };
    skyDirection(from, this.direction);
    if (focus) {
      // the shadow camera's own sideways and up directions (as three.js aims it)
      const d = this.direction;
      _x.crossVectors(UP, d).normalize();
      _y.crossVectors(d, _x);
      const texel = (sun.shadow.camera.right - sun.shadow.camera.left) / sun.shadow.mapSize.x;
      const along = Math.round(focus.dot(_x) / texel) * texel;
      const up = Math.round(focus.dot(_y) / texel) * texel;
      _target.copy(_x).multiplyScalar(along).addScaledVector(_y, up).addScaledVector(d, focus.dot(d));
      sun.target.position.copy(_target);
      sun.target.updateMatrixWorld();
    }
    sun.position.copy(sun.target.position).addScaledVector(this.direction, 120);

    for (const glow of this.glows) {
      glow.material.emissiveIntensity = THREE.MathUtils.lerp(glow.day, glow.night, this.night) * (glow.level ?? 1);
    }
  }
}
