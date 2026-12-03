import * as THREE from "three";
import "./style.css";
import { Keyboard } from "./core/input";
import { SkyClock } from "./core/skyClock";
import { Autopilot } from "./entities/autopilot";
import { Player } from "./entities/player";
import { Daylight } from "./render/daylight";
import { IsoCamera } from "./render/IsoCamera";
import { LocalLights } from "./render/localLights";
import { PRESETS, type LookSettings } from "./render/look";
import { PixelRenderer, PLAYER_LAYER } from "./render/PixelRenderer";
import { setToonSteps } from "./render/toon";
import { createTestBlock } from "./lab/testBlock";
import { BOSTON } from "./cities/boston";
import { createCity } from "./world/cityBuilder";
import { createStyleLab } from "./lab/styleLab";
import { createSettingsMenu, loadGraphics } from "./ui/settingsMenu";
import { createSkyDial } from "./ui/skyDial";
import { ControlsHint, WorldPrompt } from "./ui/prompts";
import { InfoPanel } from "./ui/infoPanel";

// The city with the pixel renderer and Boston's real sun. You walk about, get in
// the car and drive. Visitors get a Settings menu with the graphics presets and
// the controls; ?lab opens the developer sliders; ?block loads the small test
// block instead of the city.

const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
// one canvas pixel per CSS pixel; the browser scales it up crisply (image-rendering: pixelated)
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.BasicShadowMap;

const scene = new THREE.Scene();
// every shadow map takes a texture slot in every material; leave room for the
// material's own textures (colour, glow, toon bands) and the sun's shadow
const lights = new LocalLights(scene, Math.max(0, renderer.capabilities.maxTextures - 6));
const params = new URLSearchParams(location.search);
const level = params.has("block") ? createTestBlock(scene, lights) : createCity(scene, lights, BOSTON);
const iso = new IsoCamera();
const pixels = new PixelRenderer(renderer);
const clock = new SkyClock();
const daylight = new Daylight(scene, level.lights, level.glows);
const keyboard = new Keyboard();
const player = new Player(level.walker, level.car, level.world, new Autopilot(level.route));
const movers = [level.car.mover, level.walker.mover];
/** From the scene toward the camera, for seeing through buildings in the way. */
const toCamera = new THREE.Vector3();
/** How strongly you're outlined (0-1): fades in while a building hides you. */
let playerGlow = 0;
/** Which of you (walker or car) is on the outline layer. */
let outlined: string | null = null;
const outline = (mode: string) => {
  outlined = mode;
  level.walker.group.traverse((o) => (mode === "walking" ? o.layers.enable(PLAYER_LAYER) : o.layers.disable(PLAYER_LAYER)));
  level.car.group.traverse((o) => (mode === "driving" ? o.layers.enable(PLAYER_LAYER) : o.layers.disable(PLAYER_LAYER)));
};

let look: LookSettings = { ...PRESETS[loadGraphics()] };
let autopilot = false;
let toonSteps = 0;

const applyLook = (next: LookSettings) => {
  look = next;
  pixels.apply(look);
  if (look.toonSteps !== toonSteps) {
    toonSteps = look.toonSteps;
    setToonSteps(toonSteps);
  }
  if (look.lights !== lights.budget) lights.setBudget(look.lights);
  level.lights.sun.castShadow = look.shadows;
  iso.zoom = look.zoom;
};

const hud = document.createElement("div");
hud.className = "hud";
const dial = createSkyDial();
hud.append(dial.element);
const prompt = new WorldPrompt();
const hint = new ControlsHint();
const info = new InfoPanel();
document.body.append(hud, prompt.element, hint.element, info.element);
player.readables = level.readables;
player.onRead = (card) => info.open(card);
/** No keys pressed: what the player gets while a card is open. */
const idle = { x: 0, y: 0, run: false, brake: false };

/** Everything for one frame: time, movement, light, then drawing. */
const frame = (dt: number) => {
  clock.tick(dt);
  const now = clock.now();
  // while a card is open, the game ignores the keys (they go to the card)
  const reading = info.isOpen;
  const use = keyboard.takeUse();
  const read = keyboard.takeRead();
  player.update(dt, reading ? idle : keyboard.read(), !reading && use, autopilot, !reading && read, reading);
  level.skids.update(dt);
  // after the player, so the car's lamps (on, off, braking) show this frame
  daylight.update(now, iso.focus);
  level.windows.update(now, clock.hour, daylight.night);
  iso.update(player.focus, dt, pixels.lowSize, look.smoothCamera);
  toCamera.copy(iso.camera.position).sub(iso.focus).normalize();
  level.seeThrough.update(player.position, player.mode === "driving" ? 1.8 : 0.45, toCamera, dt);
  if (player.mode !== outlined) outline(player.mode);
  const hidden = level.seeThrough.hiding ? 1 : 0;
  playerGlow += (hidden - playerGlow) * Math.min(1, dt * 8);
  if (!hidden && playerGlow < 0.02) playerGlow = 0;
  lights.update(iso.focus, daylight.night, dt, movers);
  dial.update(now, clock.hour, daylight.sun, daylight.sky);
  pixels.render(scene, iso.camera, iso.subPixel, level.seeThrough.ghosts, playerGlow);
  prompt.update(reading ? null : player.prompt, iso.camera);
  hint.update(player.mode, player.moving, dt);
};

let last = performance.now();
const loop = (time: number) => {
  // seconds since last frame, capped so a background tab doesn't teleport the car
  // (the first frame's timestamp can be slightly older than `last`, so never below 0)
  const dt = THREE.MathUtils.clamp((time - last) / 1000, 0, 0.1);
  last = time;
  frame(dt);
};

/**
 * Average milliseconds per frame, CPU and GPU together: draws `count` frames
 * back to back and waits for the GPU to finish each one.
 */
const measureFrameTime = (count = 120): number => {
  renderer.setAnimationLoop(null);
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  const finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  for (let i = 0; i < 10; i++) {
    frame(1 / 60);
    finish();
  }
  const start = performance.now();
  for (let i = 0; i < count; i++) {
    frame(1 / 60);
    finish();
  }
  const ms = (performance.now() - start) / count;
  last = performance.now();
  renderer.setAnimationLoop(loop);
  return ms;
};

if (params.has("lab")) {
  const lab = createStyleLab(
    (state) => {
      applyLook(state.look);
      autopilot = state.autopilot;
      Object.assign(level.car.handling, state.handling);
    },
    clock,
    { windows: level.windows, lights, car: level.car, measure: measureFrameTime },
  );
  look = lab.look;
  autopilot = lab.autopilot;
  Object.assign(level.car.handling, lab.handling);
  // for poking at things from the browser console while developing
  Object.assign(window, { retroCity: { player, level, clock, lights, iso, frame, pixels, renderer, applyLook, look: () => look } });
} else {
  hud.append(createSettingsMenu(loadGraphics(), (name) => applyLook({ ...PRESETS[name] })));
}

pixels.setSize(window.innerWidth, window.innerHeight, look.pixelSize);
window.addEventListener("resize", () => pixels.setSize(window.innerWidth, window.innerHeight, look.pixelSize));
applyLook(look);
iso.focus.copy(player.focus);
renderer.setAnimationLoop(loop);
