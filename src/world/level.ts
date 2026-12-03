import type * as THREE from "three";
import type { InfoCard } from "../content/content";
import type { DrivableCar } from "../entities/car";
import type { Walker } from "../entities/walker";
import type { Glow, SceneLights } from "../render/daylight";
import type { SeeThrough } from "../render/seeThrough";
import type { SkidMarks } from "../render/skidMarks";
import type { WindowLights } from "../render/windowLights";
import type { CollisionWorld } from "./colliders";

/** Something you can walk up to and read (a billboard, an ad, a sign): E opens its card. */
export interface Readable {
  /** Where to stand, on the ground. */
  at: THREE.Vector3;
  /** How close you have to be. */
  reach: number;
  /** Where the "[E] ..." prompt floats. */
  promptAt: THREE.Vector3;
  card: InfoCard;
}

/** A place to play: the city, or the small test block. Everything main needs to run it. */
export interface Level {
  lights: SceneLights;
  /** Things that glow at night (streetlights, the car's lamps). */
  glows: Glow[];
  /** Every building window, each switched on and off through the night. */
  windows: WindowLights;
  /** Everything solid, and the raised sidewalks. */
  world: CollisionWorld;
  car: DrivableCar;
  walker: Walker;
  /** Tyre marks; fade them every frame with `update(dt)`. */
  skids: SkidMarks;
  /** Buildings that fade when they're between you and the camera. */
  seeThrough: SeeThrough;
  /** Billboards, ads and signs you can read. */
  readables: Readable[];
  /** A lap for the lab's autopilot. */
  route: THREE.Curve<THREE.Vector3>;
}
