import * as THREE from "three";
import type { Mode, Prompt } from "../entities/player";

const _screen = new THREE.Vector3();

/** "[E] Get in" floating over the car, when there's something you can do. */
export class WorldPrompt {
  readonly element = document.createElement("div");
  private shown = "";

  constructor() {
    this.element.className = "world-prompt";
    this.element.hidden = true;
    this.element.setAttribute("aria-live", "polite");
  }

  update(prompt: Prompt | null, camera: THREE.Camera): void {
    if (!prompt) {
      this.element.hidden = true;
      this.shown = "";
      return;
    }
    const label = `${prompt.key}|${prompt.text}`;
    if (label !== this.shown) {
      this.shown = label;
      this.element.replaceChildren();
      if (prompt.key) {
        const key = document.createElement("kbd");
        key.textContent = prompt.key;
        this.element.append(key, " ");
      }
      this.element.append(prompt.text);
    }
    _screen.copy(prompt.at).project(camera);
    const x = ((_screen.x + 1) / 2) * window.innerWidth;
    const y = ((1 - _screen.y) / 2) * window.innerHeight;
    this.element.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
    this.element.hidden = false;
  }
}

const KEYS: Record<Mode, [string[], string][]> = {
  walking: [
    [["W", "A", "S", "D"], "walk"],
    [["Shift"], "run"],
    [["E"], "get in the car, read signs"],
  ],
  driving: [
    [["W"], "drive"],
    [["S"], "brake, reverse"],
    [["A", "D"], "steer"],
    [["Space"], "handbrake"],
    [["R"], "read signs"],
    [["E"], "get out"],
  ],
};

/** Seconds of moving about in a mode before its hint goes away. */
const LEARNED_AFTER = 8;

/** Builds one line of key hints, like "[W][A][S][D] walk · [Shift] run". */
export function keyList(mode: Mode): HTMLElement {
  const list = document.createElement("ul");
  list.className = "key-list";
  for (const [keys, action] of KEYS[mode]) {
    const item = document.createElement("li");
    for (const key of keys) {
      const kbd = document.createElement("kbd");
      kbd.textContent = key;
      item.append(kbd);
    }
    item.append(` ${action}`);
    list.append(item);
  }
  return list;
}

/**
 * The keys for walking or driving, along the bottom of the screen. Each goes
 * away after you've been moving in that mode for a few seconds (the Settings
 * menu lists them too). Hidden on touch screens, which get their own controls later.
 */
export class ControlsHint {
  readonly element = document.createElement("div");
  private mode: Mode | null = null;
  private readonly practice: Record<Mode, number> = { walking: 0, driving: 0 };

  constructor() {
    this.element.className = "controls-hint";
    this.element.setAttribute("aria-label", "Controls");
  }

  update(mode: Mode, moving: boolean, dt: number): void {
    if (moving) this.practice[mode] += dt;
    if (mode !== this.mode) {
      this.mode = mode;
      this.element.replaceChildren(keyList(mode));
    }
    this.element.classList.toggle("controls-hint--done", this.practice[mode] > LEARNED_AFTER);
  }
}
