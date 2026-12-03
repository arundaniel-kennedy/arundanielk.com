import * as THREE from "three";
import { retroCar, type Car } from "../gen/vehicle";
import type { Glow } from "../render/daylight";
import type { LightSource, LocalLights, Mover } from "../render/localLights";
import type { SkidMarks } from "../render/skidMarks";
import type { Box, CollisionWorld } from "../world/colliders";

/** What the driver is doing this frame. */
export interface DriveInput {
  /** 1 = accelerate, -1 = brake, then reverse once stopped. */
  throttle: number;
  /** 1 = steer left, -1 = steer right. */
  steer: number;
  handbrake: boolean;
  /** Foot brake that stops the car but never reverses it (used while you read a sign). */
  brake?: boolean;
}

export const NO_INPUT: DriveInput = { throttle: 0, steer: 0, handbrake: false };

/**
 * How a car drives. Each kind of car gets its own numbers; how much it slides
 * and drifts comes down to the three grip ones.
 */
export interface Handling {
  /** Top speeds, units per second (the coupe is 4.4 units long). */
  maxSpeed: number;
  maxReverse: number;
  /** Pull of the engine from standstill; it fades toward top speed. */
  engine: number;
  brakes: number;
  /** Front wheel angle at a standstill (radians); less at speed so it doesn't spin out. */
  maxSteer: number;
  /**
   * How firmly the tyres hold the road sideways, per second. High: the car goes
   * where it points. Lower: it carries its momentum and runs a little wide in
   * fast corners.
   */
  grip: number;
  /** Sideways grip with the handbrake on (back wheels locked). Lower: longer, wider drifts. */
  handbrakeGrip: number;
  /** How much faster the car turns with the handbrake on. Higher: the back swings out further. */
  handbrakeSpin: number;
  /**
   * How the handbrake slows the car: a steady part (units/s per second) plus a
   * part that grows with speed (per second), so the faster you're going, the
   * more speed the skidding tyres scrub off. It slows the whole slide, sideways too.
   */
  handbrake: number;
  handbrakeDrag: number;
}

/**
 * The red coupe: lively but not loose. Fast corners run about 8 degrees wide.
 * A handbrake turn swings the back out by about 30 degrees and turns the car
 * round a third tighter than steering alone; it straightens up about a third of
 * a second after you let go.
 */
export const COUPE: Handling = {
  maxSpeed: 16,
  maxReverse: 5.5,
  engine: 10,
  brakes: 24,
  maxSteer: 0.65,
  grip: 14,
  handbrakeGrip: 4.5,
  handbrakeSpin: 1.8,
  handbrake: 2.5,
  handbrakeDrag: 0.9,
};

/** Slowing down when coasting: rolling resistance plus a little air drag. */
const ROLLING = 2.5;
const AIR = 0.03;
/** How fast the front wheels turn (radians per second). */
const STEER_RATE = 4;
/** How quickly the car's turning catches up with the steering: slower while sliding, so a drift carries on a little. */
const TURN_RESPONSE = 12;
const SLIDING_TURN_RESPONSE = 4;
/** How quickly grip comes back after the handbrake is let go (per second). */
const GRIP_RECOVERY = 5;
/** The back tyres leave marks under the handbrake, or when sliding sideways faster than this. */
const MARK_SLIDE = 2.5;
/** Hitting something faster than this bounces the car back a little. */
const BOUNCE_SPEED = 4;
const BOUNCE = 0.25;

/**
 * The car's lamps. `reach` is how far ahead (behind) of the lamp its beam meets
 * the road, `spread` how far out to the side, `angle` the cone's half-angle,
 * `distance` how far the light reaches before it fades out.
 * Narrow cones aimed fairly steeply down give two separate pools of light.
 */
const HEADLIGHT = { power: 60, angle: 0.52, reach: 2, spread: 0.3, distance: 16 };
const TAILLIGHT = { power: 16, angle: 0.69, reach: 0.5, spread: 0.2, distance: 3 };
/** How much brighter the taillights get under braking. */
const BRAKE_LIGHT = 2.4;

interface Lamp {
  light: LightSource;
  /** Where it sits and points, in car space. */
  at: THREE.Vector3;
  aim: THREE.Vector3;
  rear: boolean;
}

const _push = new THREE.Vector2();
const _contact = new THREE.Vector3();

/**
 * The car you drive. Arcade handling with momentum: the car has a velocity of
 * its own and the tyres pull it round toward where the car points, so it
 * carries its speed into corners and slides when grip runs out. The handbrake
 * locks the back wheels: the back steps out into a drift and the tyres leave
 * marks. It bumps off anything solid, steers its front wheels, leans in
 * corners, has brake lights, and head- and taillights that are on while
 * someone is in it.
 */
export class DrivableCar {
  readonly model: Car;
  readonly handling: Handling;
  readonly position = new THREE.Vector3();
  /** Where it's actually going, on the ground (x, z): not always where it points. */
  readonly velocity = new THREE.Vector2();
  /** Facing angle about y (0 = facing +z). */
  heading = 0;
  /** Someone's in it: lights on. */
  occupied = false;
  braking = false;
  readonly mover: Mover;
  readonly glows: Glow[];
  private steer = 0;
  /** Turning speed, radians per second. */
  private spin = 0;
  /** Sideways grip right now (drops with the handbrake, comes back after). */
  private grip: number;
  private pitch = 0;
  private roll = 0;
  private readonly lamps: Lamp[] = [];
  private readonly body: Box;
  /** One trail per back tyre. */
  private readonly tyres: number[];

  constructor(
    lights: LocalLights,
    private readonly skids: SkidMarks | null = null,
    handling: Handling = COUPE,
    color?: string,
  ) {
    // its own copy, so it can be tuned live (the lab does) without changing every car
    this.handling = { ...handling };
    this.model = retroCar(color);
    this.grip = handling.grip;
    this.tyres = skids ? [skids.newTyre(), skids.newTyre()] : [];
    this.mover = { position: this.position, moved: false };
    this.glows = [this.model.headlights, this.model.taillights];
    this.body = { kind: "box", x: 0, z: 0, hw: this.model.halfWidth, hd: this.model.halfLength, angle: 0 };

    // one light per lamp, so there are two pools in front and two behind. Each
    // lamp sits just outside its lens (the lenses are at x = +-0.6) and is aimed
    // down at the road and a little outwards.
    const lamp = (rear: boolean, side: number) => {
      const spec = rear ? TAILLIGHT : HEADLIGHT;
      const end = rear ? -1 : 1;
      // the taillights sit a little further out, so their steep beams miss the bumper below
      const z = end * (rear ? 2.3 : 2.2);
      this.lamps.push({
        rear,
        light: lights.add({
          position: new THREE.Vector3(),
          target: new THREE.Vector3(),
          colour: new THREE.Color(rear ? "#e0604f" : "#fff1b0"),
          power: spec.power,
          level: 0,
          nightOnly: true,
          angle: spec.angle,
          penumbra: rear ? 0.4 : 0.35,
          distance: spec.distance,
          moving: false,
          priority: true,
        }),
        at: new THREE.Vector3(side * 0.6, rear ? 0.74 : 0.72, z),
        aim: new THREE.Vector3(side * (0.6 + spec.spread), 0, z + end * spec.reach),
      });
    };
    for (const side of [-1, 1]) {
      lamp(false, side);
      lamp(true, side);
    }
  }

  get group(): THREE.Group {
    return this.model.group;
  }

  /** Where it is on the ground, as a box (for things that bump into it). */
  footprint(): Box {
    return { ...this.body, x: this.position.x, z: this.position.z, angle: this.heading };
  }

  /** Forward speed (negative when reversing). */
  get speed(): number {
    return this.velocity.x * Math.sin(this.heading) + this.velocity.y * Math.cos(this.heading);
  }

  /** How far the car is sliding sideways: the angle between where it points and where it's going, in degrees. */
  get slideAngle(): number {
    const across = this.velocity.x * Math.cos(this.heading) - this.velocity.y * Math.sin(this.heading);
    return this.velocity.length() < 1 ? 0 : (Math.atan2(Math.abs(across), Math.abs(this.speed)) * 180) / Math.PI;
  }

  /** Stops dead. */
  stop(): void {
    this.velocity.set(0, 0);
    this.spin = 0;
  }

  /** Puts it somewhere at once, standing still. */
  place(x: number, z: number, heading: number, world: CollisionWorld): void {
    this.position.set(x, world.groundHeight(x, z), z);
    this.heading = heading;
    this.stop();
    this.sync(0, false);
  }

  update(dt: number, input: DriveInput, world: CollisionWorld): void {
    const h = this.handling;
    this.braking = false;

    // the velocity, split into along the car and across it (+ is to the car's left)
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const sx = fz;
    const sz = -fx;
    let forward = this.velocity.x * fx + this.velocity.y * fz;
    let across = this.velocity.x * sx + this.velocity.y * sz;
    const before = forward;

    // engine and brakes work along the car
    const brake = (amount: number) => {
      this.braking = true;
      forward = Math.abs(forward) <= amount ? 0 : forward - Math.sign(forward) * amount;
    };
    const t = input.throttle;
    if (t > 0) {
      if (forward < -0.3) brake(h.brakes * dt);
      else forward += h.engine * t * (1 - Math.max(0, forward) / h.maxSpeed) * dt;
    } else if (t < 0) {
      if (forward > 0.3) brake(h.brakes * dt);
      else forward += h.engine * 0.6 * t * (1 - Math.max(0, -forward) / h.maxReverse) * dt;
    }
    if (input.brake) brake(h.brakes * dt);
    if (input.handbrake) {
      // locked tyres scrub off speed in whatever direction the car is going, more the faster it goes
      this.braking = true;
      const sliding = Math.hypot(forward, across);
      if (sliding > 0) {
        const keep = Math.max(0, sliding - (h.handbrake + h.handbrakeDrag * sliding) * dt) / sliding;
        forward *= keep;
        across *= keep;
      }
    }
    // coasting: slow down toward a stop, but never roll backwards from it
    const drag = (ROLLING + AIR * forward * forward) * dt;
    if (t === 0 || Math.sign(t) !== Math.sign(forward)) {
      forward = Math.abs(forward) <= drag ? 0 : forward - Math.sign(forward) * drag;
    }

    // the tyres pull the sideways part of the velocity away; with the handbrake on, much less
    const wantedGrip = input.handbrake ? h.handbrakeGrip : h.grip;
    this.grip = wantedGrip < this.grip ? wantedGrip : this.grip + (wantedGrip - this.grip) * Math.min(1, dt * GRIP_RECOVERY);
    across *= Math.exp(-this.grip * dt);
    if (Math.abs(across) < 0.01) across = 0;

    // steering: the front wheels turn toward the input, less at speed
    const maxSteer = h.maxSteer / (1 + Math.abs(forward) / 14);
    const wanted = THREE.MathUtils.clamp(input.steer, -1, 1) * maxSteer;
    this.steer += THREE.MathUtils.clamp(wanted - this.steer, -STEER_RATE * dt, STEER_RATE * dt);
    // how fast the wheels say the car should turn; the handbrake lets the back swing round faster
    let turn = (forward / this.model.wheelBase) * Math.tan(this.steer);
    if (input.handbrake) turn *= h.handbrakeSpin;
    const response = input.handbrake ? SLIDING_TURN_RESPONSE : TURN_RESPONSE;
    this.spin += (turn - this.spin) * Math.min(1, dt * response);
    if (Math.abs(this.spin) < 1e-3 && turn === 0) this.spin = 0;
    this.heading += this.spin * dt;

    // momentum: the velocity keeps its direction while the car turns under it
    // (it's rebuilt on the axes from before the turn); next frame the tyres pull it round
    this.velocity.set(fx * forward + sx * across, fz * forward + sz * across);

    // move, then push out of anything solid, losing the speed that went into it
    const startX = this.position.x;
    const startZ = this.position.z;
    this.body.x = startX + this.velocity.x * dt;
    this.body.z = startZ + this.velocity.y * dt;
    this.body.angle = this.heading;
    world.resolveBox(this.body, _push);
    if (_push.lengthSq() > 1e-8) {
      _push.normalize();
      const into = this.velocity.dot(_push);
      if (into < 0) {
        this.velocity.addScaledVector(_push, -into * (1 + (-into > BOUNCE_SPEED ? BOUNCE : 0)));
        this.spin *= 0.6;
      }
    }
    this.position.x = this.body.x;
    this.position.z = this.body.z;
    const ground = world.groundHeight(this.position.x, this.position.z);
    this.position.y = THREE.MathUtils.lerp(this.position.y, ground, Math.min(1, dt * 15));

    const moved = Math.hypot(this.position.x - startX, this.position.z - startZ);
    this.mover.moved = moved > 1e-4 || this.spin !== 0;

    // lean out of corners, squat when accelerating, dip when braking
    const accel = dt > 0 ? (forward - before) / dt : 0;
    const k = Math.min(1, dt * 8);
    this.pitch = THREE.MathUtils.lerp(this.pitch, THREE.MathUtils.clamp(-accel * 0.005, -0.05, 0.06), k);
    this.roll = THREE.MathUtils.lerp(this.roll, THREE.MathUtils.clamp(forward * this.spin * 0.004, -0.06, 0.06), k);
    this.sync(dt, input.handbrake);

    // skid marks from the back tyres
    if (this.skids) {
      const sliding = Math.abs(this.velocity.x * Math.cos(this.heading) - this.velocity.y * Math.sin(this.heading));
      const marking = (input.handbrake && this.velocity.length() > 1) || sliding > MARK_SLIDE;
      const { track, wheelBase } = this.model;
      this.tyres.forEach((tyre, i) => {
        this.model.group.localToWorld(_contact.set(i === 0 ? -track : track, 0, -wheelBase / 2));
        _contact.y = world.groundHeight(_contact.x, _contact.z);
        this.skids!.mark(tyre, _contact, marking);
      });
    }
  }

  /** Moves the model, wheels and lamps to match the state. `locked`: the back wheels don't turn (handbrake). */
  private sync(dt: number, locked: boolean): void {
    const { group, body, frontWheels, rearWheels, steering, wheelRadius } = this.model;
    group.position.copy(this.position);
    group.rotation.y = this.heading;
    body.rotation.set(this.pitch, 0, this.roll);
    const roll = (this.speed * dt) / wheelRadius;
    for (const wheel of frontWheels) wheel.rotation.x += roll;
    if (!locked) for (const wheel of rearWheels) wheel.rotation.x += roll;
    for (const mount of steering) mount.rotation.y = this.steer;
    group.updateMatrixWorld();

    const on = this.occupied ? 1 : 0;
    const brakeLevel = this.braking ? BRAKE_LIGHT : 1;
    this.model.headlights.level = on;
    this.model.taillights.level = on * brakeLevel;
    for (const { light, at, aim, rear } of this.lamps) {
      group.localToWorld(light.position.copy(at));
      group.localToWorld(light.target.copy(aim));
      light.level = rear ? on * brakeLevel : on;
      light.moving = this.mover.moved;
    }
  }
}
