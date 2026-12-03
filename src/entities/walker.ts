import * as THREE from "three";
import { character, HIP_HEIGHT, type CharacterModel, type Outfit } from "../gen/character";
import type { Mover } from "../render/localLights";
import type { CollisionWorld, Shape } from "../world/colliders";

const WALK_SPEED = 4.2;
const RUN_SPEED = 7.5;
/** How quickly it gets up to speed and stops (units/s per second). */
const ACCELERATION = 32;
/** How quickly it turns to face where it's going (radians/s). */
const TURN_RATE = 14;
/** Size on the ground, for collisions. */
export const WALKER_RADIUS = 0.3;
/** Distance covered by one step. */
const STEP_LENGTH = 0.75;

/**
 * Screen directions on the ground. The camera looks north-west, so "up" on the
 * screen is north-west in the world and "right" is north-east.
 */
const SCREEN_UP = new THREE.Vector3(-1, 0, -1).normalize();
const SCREEN_RIGHT = new THREE.Vector3(1, 0, -1).normalize();

const _wish = new THREE.Vector3();
const _before = new THREE.Vector3();

/** Shortest signed angle from a to b. */
function angleTo(a: number, b: number): number {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

/**
 * The person you play on foot: walks where the keys point (relative to the
 * screen), runs with Shift, bumps into things, steps up onto sidewalks and swings
 * its arms and legs in time with its steps.
 */
export class Walker {
  readonly model: CharacterModel;
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  /** Facing angle about y (0 = facing +z). */
  heading = 0;
  readonly mover: Mover;
  private phase = 0;
  private swing = 0;

  constructor(outfit?: Outfit) {
    this.model = character(outfit);
    this.mover = { position: this.position, moved: false };
  }

  get group(): THREE.Group {
    return this.model.group;
  }

  /** Puts it somewhere at once (no walking there). */
  place(x: number, z: number, heading: number, world: CollisionWorld): void {
    this.position.set(x, world.groundHeight(x, z), z);
    this.velocity.set(0, 0, 0);
    this.heading = heading;
    this.sync();
  }

  /** `x`, `y`: -1..1 from the controls, relative to the screen. `obstacles`: things that move, like the parked car. */
  update(dt: number, x: number, y: number, run: boolean, world: CollisionWorld, obstacles: Shape[]): void {
    _wish.set(0, 0, 0).addScaledVector(SCREEN_RIGHT, x).addScaledVector(SCREEN_UP, y);
    if (_wish.lengthSq() > 1) _wish.normalize();
    _wish.multiplyScalar(run ? RUN_SPEED : WALK_SPEED);

    // ease the velocity toward where the keys point
    const change = _wish.sub(this.velocity);
    const maxChange = ACCELERATION * dt;
    if (change.length() > maxChange) change.setLength(maxChange);
    this.velocity.add(change);

    _before.copy(this.position);
    this.position.addScaledVector(this.velocity, dt);
    world.resolveCircle(this.position, WALKER_RADIUS, obstacles);
    // what actually happened (walking into a wall shouldn't swing the legs at full speed)
    const moved = Math.hypot(this.position.x - _before.x, this.position.z - _before.z);
    const speed = dt > 0 ? moved / dt : 0;
    if (dt > 0 && moved < this.velocity.length() * dt * 0.5) {
      this.velocity.set((this.position.x - _before.x) / dt, 0, (this.position.z - _before.z) / dt);
    }

    // step straight up onto a curb, drop down a little more gently
    const ground = world.groundHeight(this.position.x, this.position.z);
    this.position.y = ground > this.position.y ? ground : THREE.MathUtils.lerp(this.position.y, ground, Math.min(1, dt * 18));

    if (_wish.set(x, 0, y).lengthSq() > 0 && this.velocity.lengthSq() > 0.04) {
      const target = Math.atan2(this.velocity.x, this.velocity.z);
      const turn = angleTo(this.heading, target);
      this.heading += THREE.MathUtils.clamp(turn, -TURN_RATE * dt, TURN_RATE * dt);
    }

    // walk cycle: one full swing every two steps
    this.phase = (this.phase + (moved / STEP_LENGTH) * Math.PI) % (Math.PI * 2);
    const target = THREE.MathUtils.clamp(speed / WALK_SPEED, 0, 1) * (speed > WALK_SPEED + 0.5 ? 0.8 : 0.55);
    this.swing = THREE.MathUtils.lerp(this.swing, target, Math.min(1, dt * 12));
    this.mover.moved = moved > 1e-4;
    this.sync(speed);
  }

  /** Moves the model to match the state and poses its limbs. */
  private sync(speed = 0): void {
    const { group, body, leftArm, rightArm, leftLeg, rightLeg } = this.model;
    group.position.copy(this.position);
    group.rotation.y = this.heading;
    const s = Math.sin(this.phase);
    leftLeg.rotation.x = s * this.swing;
    rightLeg.rotation.x = -s * this.swing;
    leftArm.rotation.x = -s * this.swing * 0.9;
    rightArm.rotation.x = s * this.swing * 0.9;
    // bob up on each step and lean into a run
    body.position.y = HIP_HEIGHT + Math.abs(Math.cos(this.phase)) * this.swing * 0.09;
    body.rotation.x = THREE.MathUtils.clamp((speed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED), 0, 1) * 0.14;
  }
}
