import * as THREE from "three";
import type { Controls } from "../core/input";
import type { InfoCard } from "../content/content";
import type { CollisionWorld } from "../world/colliders";
import type { Readable } from "../world/level";
import type { Autopilot } from "./autopilot";
import { NO_INPUT, type DriveInput, type DrivableCar } from "./car";
import { WALKER_RADIUS, type Walker } from "./walker";

export type Mode = "walking" | "driving";

/** How close (centre to centre) you have to be to get in. The car is 4.4 long. */
const REACH = 3.4;
/** You can only get out at about walking pace; faster than this, E brakes first. */
const EXIT_SPEED = 1.5;
/**
 * Where to try to step out, in car space: the driver's door (on the left, which
 * is +x when facing +z), then the passenger door, then behind and in front.
 */
const EXITS: [number, number, number][] = [
  [1.7, 0.3, Math.PI / 2],
  [-1.7, 0.3, -Math.PI / 2],
  [0, -3.2, Math.PI],
  [0, 3.2, 0],
];
/** From the car you can read signs this much further away than on foot (you're out on the road). */
const CAR_READ_EXTRA = 9;
/** How far ahead of you the camera looks, in seconds of travel. */
const LEAD_WALKING = 0.25;
const LEAD_DRIVING = 0.45;

export interface Prompt {
  /** The key to press, and what it does. */
  key: string;
  text: string;
  /** Where in the world it points at. */
  at: THREE.Vector3;
}

const _spot = new THREE.Vector3();
const _velocity = new THREE.Vector3();

/**
 * You: either walking or driving. Handles getting in and out of the car, which
 * keys do what in each mode, and where the camera should look.
 */
export class Player {
  mode: Mode = "walking";
  /** Where the camera should look: you, plus a little way ahead when moving. */
  readonly focus = new THREE.Vector3();
  /** What pressing a key would do right now, if anything. */
  prompt: Prompt | null = null;
  /** Seconds left on a short message (like "No room to get out"). */
  private noticeTime = 0;
  private notice = "";
  /** E was pressed at speed: brake, then get out. */
  private leaving = false;
  private autopiloting = false;
  private readonly lead = new THREE.Vector3();
  private readonly promptAt = new THREE.Vector3();
  /** Things you can read on foot, and what to do when you read one. */
  readables: Readable[] = [];
  onRead: ((card: InfoCard) => void) | null = null;

  constructor(
    readonly walker: Walker,
    readonly car: DrivableCar,
    private readonly world: CollisionWorld,
    private readonly autopilot: Autopilot | null = null,
  ) {
    this.focus.copy(walker.position);
  }

  /** Where you actually are: on foot, or the car you're in. */
  get position(): THREE.Vector3 {
    return this.mode === "walking" ? this.walker.position : this.car.position;
  }

  /** True while there's movement to show (for hiding the controls hint once you've got the hang of it). */
  get moving(): boolean {
    return this.mode === "walking" ? this.walker.mover.moved : this.car.mover.moved;
  }

  /**
   * `use`: the get in / get out key was pressed this frame; `read`: the read key.
   * `autopilot`: let the car drive itself (lab). `reading`: a card is open, so the
   * car brakes to a stop.
   */
  update(dt: number, controls: Controls, use: boolean, autopilot = false, read = false, reading = false): void {
    this.noticeTime = Math.max(0, this.noticeTime - dt);
    const { car } = this;
    if (autopilot && this.autopilot) {
      if (!this.autopiloting) {
        // get in and start on the route
        if (this.mode === "walking") this.getIn();
        const start = this.autopilot.start(car.position);
        car.place(start.x, start.z, start.heading, this.world);
      }
      this.leaving = false;
      car.update(dt, this.autopilot.drive(car.position, car.heading, car.speed, car.model.wheelBase), this.world);
    } else if (this.mode === "walking") {
      this.walk(dt, controls, use);
      if (read) this.readNearest();
    } else {
      this.drive(dt, controls, use, reading);
      if (read) this.readNearest();
    }
    this.autopiloting = autopilot && this.autopilot !== null;
    this.updatePrompt();
    this.updateFocus(dt);
  }

  private walk(dt: number, controls: Controls, use: boolean): void {
    const { walker, car } = this;
    walker.update(dt, controls.x, controls.y, controls.run, this.world, [car.footprint()]);
    car.update(dt, NO_INPUT, this.world); // a parked car still settles if it was rolling
    if (!use) return;
    // E does whatever is closest: get in the car, or read the sign
    const sign = this.nearestReadable();
    const carDistance = this.nearCar() ? walker.position.distanceTo(car.position) : Infinity;
    if (sign && sign.distance < carDistance) this.onRead?.(sign.readable.card);
    else if (carDistance < Infinity) this.getIn();
  }

  /** The closest thing within reading distance, if any (further from the car). */
  private nearestReadable(): { readable: Readable; distance: number } | null {
    const driving = this.mode === "driving";
    const { position } = driving ? this.car : this.walker;
    const extra = driving ? CAR_READ_EXTRA : 0;
    let best: { readable: Readable; distance: number } | null = null;
    for (const readable of this.readables) {
      const distance = Math.hypot(readable.at.x - position.x, readable.at.z - position.z);
      if (distance < readable.reach + extra && (!best || distance < best.distance)) best = { readable, distance };
    }
    return best;
  }

  private readNearest(): void {
    const sign = this.nearestReadable();
    if (sign) this.onRead?.(sign.readable.card);
  }

  private drive(dt: number, controls: Controls, use: boolean, reading: boolean): void {
    const { car } = this;
    if (reading) {
      car.update(dt, { throttle: 0, steer: 0, handbrake: false, brake: true }, this.world);
      return;
    }
    if (use) {
      if (Math.abs(car.speed) < EXIT_SPEED) this.getOut();
      else this.leaving = !this.leaving;
    }
    if (this.mode !== "driving") return;
    let input: DriveInput = { throttle: controls.y, steer: -controls.x, handbrake: controls.brake };
    if (this.leaving) {
      input = { throttle: 0, steer: 0, handbrake: true };
      if (Math.abs(car.speed) < 0.5) {
        this.leaving = false;
        this.getOut();
        if (this.mode !== "driving") return;
      }
    }
    car.update(dt, input, this.world);
  }

  private nearCar(): boolean {
    return this.walker.position.distanceTo(this.car.position) < REACH;
  }

  private getIn(): void {
    this.mode = "driving";
    this.car.occupied = true;
    this.walker.group.visible = false;
    this.walker.mover.moved = false;
    this.leaving = false;
  }

  /** Steps out of the first free door (or the back or front). Stays in if there's no room anywhere. */
  private getOut(): void {
    const { car, walker } = this;
    const obstacle = [car.footprint()];
    for (const [x, z, turn] of EXITS) {
      car.group.localToWorld(_spot.set(x, 0, z));
      if (!this.world.isFree(_spot.x, _spot.z, WALKER_RADIUS + 0.05, obstacle)) continue;
      walker.place(_spot.x, _spot.z, car.heading + turn, this.world);
      walker.group.visible = true;
      car.stop();
      car.occupied = false;
      this.mode = "walking";
      return;
    }
    this.notice = "No room to get out";
    this.noticeTime = 1.6;
  }

  private updatePrompt(): void {
    const { car } = this;
    this.promptAt.copy(car.position).setY(car.position.y + 2.4);
    if (this.noticeTime > 0) {
      this.prompt = { key: "", text: this.notice, at: this.promptAt };
    } else if (this.mode === "walking") {
      const sign = this.nearestReadable();
      const carDistance = this.nearCar() ? this.walker.position.distanceTo(car.position) : Infinity;
      if (sign && sign.distance < carDistance) this.prompt = { key: "E", text: sign.readable.card.title, at: sign.readable.promptAt };
      else this.prompt = carDistance < Infinity ? { key: "E", text: "Get in", at: this.promptAt } : null;
    } else if (this.leaving) {
      this.prompt = { key: "", text: "Stopping…", at: this.promptAt };
    } else {
      // a sign you can read from here comes first; otherwise, once slow, getting out
      const sign = this.nearestReadable();
      if (sign) this.prompt = { key: "R", text: sign.readable.card.title, at: sign.readable.promptAt };
      else this.prompt = Math.abs(car.speed) < EXIT_SPEED ? { key: "E", text: "Get out", at: this.promptAt } : null;
    }
  }

  private updateFocus(dt: number): void {
    const driving = this.mode === "driving";
    const at = driving ? this.car.position : this.walker.position;
    if (driving) {
      _velocity.set(this.car.velocity.x, 0, this.car.velocity.y).multiplyScalar(LEAD_DRIVING);
    } else {
      _velocity.copy(this.walker.velocity).multiplyScalar(LEAD_WALKING);
    }
    // ease the look-ahead so turning doesn't swing the camera about
    this.lead.lerp(_velocity, Math.min(1, dt * 2.5));
    this.focus.copy(at).add(this.lead).setY(0);
  }
}
