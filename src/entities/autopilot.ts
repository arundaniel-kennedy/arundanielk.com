import * as THREE from "three";
import type { DriveInput } from "./car";

/** How far ahead along the route it aims, in units. */
const LOOK_AHEAD = 7;
const SAMPLES = 400;

const _target = new THREE.Vector3();

/**
 * Drives the car round a closed route by itself (the lab uses it for screenshots
 * and speed tests). It steers toward a point a little way ahead on the route,
 * which is how a driver naturally follows a road ("pure pursuit").
 */
export class Autopilot {
  private readonly points: THREE.Vector3[];
  private readonly spacing: number;
  private index = -1;

  constructor(
    route: THREE.Curve<THREE.Vector3>,
    private readonly cruise = 9,
  ) {
    this.points = route.getSpacedPoints(SAMPLES).slice(0, SAMPLES);
    this.spacing = route.getLength() / SAMPLES;
  }

  /**
   * Where to start: the nearest point on the route and the way it runs there
   * (as a heading). Switching on away from the road, it would otherwise cut
   * across whatever is in between.
   */
  start(position: THREE.Vector3): { x: number; z: number; heading: number } {
    this.index = -1;
    this.findNearest(position);
    const here = this.points[this.index];
    const next = this.points[(this.index + 1) % this.points.length];
    return { x: here.x, z: here.z, heading: Math.atan2(next.x - here.x, next.z - here.z) };
  }

  drive(position: THREE.Vector3, heading: number, speed: number, wheelBase: number): DriveInput {
    this.findNearest(position);
    _target.copy(this.points[(this.index + Math.round(LOOK_AHEAD / this.spacing)) % this.points.length]);

    // angle to the target from where the car is facing, then the wheel angle that arcs onto it
    const dx = _target.x - position.x;
    const dz = _target.z - position.z;
    const alpha = Math.atan2(Math.sin(Math.atan2(dx, dz) - heading), Math.cos(Math.atan2(dx, dz) - heading));
    const wheel = Math.atan2(2 * wheelBase * Math.sin(alpha), Math.hypot(dx, dz));
    return {
      throttle: THREE.MathUtils.clamp((this.cruise - speed) * 0.5, -1, 1),
      steer: THREE.MathUtils.clamp(wheel / 0.45, -1, 1),
      handbrake: false,
    };
  }

  /** Nearest point on the route (searching everywhere the first time, then just nearby). */
  private findNearest(position: THREE.Vector3): void {
    const n = this.points.length;
    const from = this.index < 0 ? 0 : this.index - 10;
    const count = this.index < 0 ? n : 40;
    let best = Infinity;
    for (let i = from; i < from + count; i++) {
      const k = ((i % n) + n) % n;
      const d = this.points[k].distanceToSquared(position);
      if (d < best) {
        best = d;
        this.index = k;
      }
    }
  }
}
