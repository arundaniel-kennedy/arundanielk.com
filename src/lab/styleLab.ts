import GUI from "lil-gui";
import { DEFAULT_PRESET, PRESETS, type LookSettings } from "../render/look";
import { LAB_DAYS, type SkyClock } from "../core/skyClock";
import { COUPE, type Handling } from "../entities/car";

const STORAGE_KEY = "retro-city:style-lab";

export interface LabState {
  look: LookSettings;
  /** The car drives laps by itself (you're put in it). For screenshots and speed tests. */
  autopilot: boolean;
  /** How the car drives: speeds, brakes, grip and drift, tuned live. */
  handling: Handling;
}

function load(): LabState {
  const fallback: LabState = {
    look: { ...PRESETS[DEFAULT_PRESET] },
    autopilot: false,
    handling: { ...COUPE },
  };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<LabState> | null;
    if (saved?.look) {
      return {
        look: { ...fallback.look, ...saved.look },
        autopilot: saved.autopilot ?? fallback.autopilot,
        handling: { ...fallback.handling, ...saved.handling },
      };
    }
  } catch {
    // storage blocked or corrupt: start from the default preset
  }
  return fallback;
}

function save(state: LabState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // private mode etc.: the lab still works, it just won't remember
  }
}

function toast(message: string): void {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  document.body.append(el);
  setTimeout(() => el.remove(), 2200);
}

/** Live numbers and tools the lab shows, supplied by main. */
export interface LabHooks {
  windows: { lit: number };
  lights: { active: number; shadowRedraws: number };
  car: { speed: number; slideAngle: number };
  /** Average milliseconds per frame (CPU + GPU). */
  measure(): number;
}

/** Copies text for pasting to Claude, or shows it to copy by hand if the clipboard is blocked. */
async function copyText(text: string, what: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${what} copied - paste them to Claude`);
  } catch {
    window.prompt(`Copy these ${what.toLowerCase()}:`, text);
  }
}

/**
 * Developer panel (open with ?lab): every look setting as a slider, a time
 * machine for the sky, light and speed tools, and the car's handling. Calls
 * `onChange` with the full state whenever anything moves; the look, autopilot
 * and handling are remembered between reloads, the time isn't.
 */
export function createStyleLab(onChange: (state: LabState) => void, clock: SkyClock, hooks: LabHooks): LabState {
  const state = load();
  const gui = new GUI({ title: "Style lab" });
  const changed = () => {
    save(state);
    onChange(state);
  };
  const refresh = () => gui.controllersRecursive().forEach((c) => c.updateDisplay());

  const presets = { preset: DEFAULT_PRESET };
  gui
    .add(presets, "preset", Object.keys(PRESETS))
    .name("Preset")
    .onChange((name: string) => {
      Object.assign(state.look, PRESETS[name]);
      refresh();
      changed();
    });

  const look = gui.addFolder("Look");
  look.add(state.look, "pixelSize", 1, 6, 1).name("Pixel size").onChange(changed);
  look.add(state.look, "outline", 0, 1, 0.05).name("Outline").onChange(changed);
  look.add(state.look, "highlight", 0, 1, 0.05).name("Edge highlight").onChange(changed);
  look.add(state.look, "outlineDepth", 0.1, 3, 0.1).name("Outline depth gap").onChange(changed);
  look.add(state.look, "toonSteps", 2, 6, 1).name("Light bands").onChange(changed);
  look.add(state.look, "palette", ["off", "posterize", "palette"]).name("Colours").onChange(changed);
  look.add(state.look, "posterizeLevels", 3, 10, 1).name("Posterize levels").onChange(changed);
  look.add(state.look, "dither", 0, 1, 0.05).name("Dither").onChange(changed);
  look.add(state.look, "shadows").name("Shadows").onChange(changed);

  const camera = gui.addFolder("Camera");
  camera.add(state.look, "zoom", 14, 80, 1).name("Zoom (view height)").onChange(changed);
  camera.add(state.look, "smoothCamera").name("Smooth camera").onChange(changed);

  const time = gui.addFolder("Time");
  const live = time.add(clock, "realTime").name("Real Boston time");
  // touching any of these switches to the manual clock
  const manual = () => {
    clock.realTime = false;
    live.updateDisplay();
  };
  time.add(clock, "day", LAB_DAYS).name("Day").onChange(manual);
  time.add(clock, "hour", 0, 24, 0.05).name("Hour").listen().onChange(manual);
  time.add(clock, "speed", 0, 240, 1).name("Fast-forward (min/s)").onChange(manual);

  const perf = gui.addFolder("Lights and speed");
  perf.add(state.look, "lights", 0, 10, 1).name("Real lights").onChange(changed);
  perf.add(state, "autopilot").name("Autopilot (car drives laps)").onChange(changed);
  perf.add(hooks.windows, "lit").name("Lit windows").listen().disable();
  perf.add(hooks.lights, "active").name("Real lights on").listen().disable();
  perf.add(hooks.lights, "shadowRedraws").name("Shadow redraws").listen().disable();
  const speed = { frame: "-" };
  perf.add(speed, "frame").name("Frame time").listen().disable();
  perf
    .add(
      {
        measure: () => {
          const ms = hooks.measure();
          speed.frame = `${ms.toFixed(2)} ms (${Math.round(1000 / ms)} fps max)`;
          toast(`Frame time: ${speed.frame}`);
        },
      },
      "measure",
    )
    .name("Measure frame time");

  // the car's handling, live: drive about while you move these
  const drive = gui.addFolder("Car handling");
  const h = state.handling;
  const tuning: [keyof Handling, string, number, number, number][] = [
    ["maxSpeed", "Top speed", 6, 30, 0.5],
    ["maxReverse", "Reverse speed", 2, 12, 0.5],
    ["engine", "Acceleration", 2, 25, 0.5],
    ["brakes", "Brakes (S)", 5, 60, 1],
    ["maxSteer", "Steering lock", 0.2, 1, 0.05],
    ["grip", "Grip", 2, 30, 0.5],
    ["handbrakeGrip", "Handbrake grip", 0.5, 15, 0.25],
    ["handbrakeSpin", "Handbrake spin", 1, 3, 0.05],
    ["handbrake", "Handbrake slowing", 0, 10, 0.25],
    ["handbrakeDrag", "Handbrake slowing per speed", 0, 3, 0.05],
  ];
  for (const [key, label, min, max, step] of tuning) drive.add(h, key, min, max, step).name(label).onChange(changed);
  // read live while you drive, rounded so they're readable
  const readout = {
    get speed() {
      return Math.abs(hooks.car.speed).toFixed(1);
    },
    get slide() {
      return `${Math.round(hooks.car.slideAngle)}°`;
    },
  };
  drive.add(readout, "speed").name("Speed now").listen().disable();
  drive.add(readout, "slide").name("Slide angle now").listen().disable();
  drive.add({ copy: () => copyText(JSON.stringify(h, null, 2), "Handling numbers") }, "copy").name("Copy handling");
  drive
    .add(
      {
        reset: () => {
          Object.assign(h, COUPE);
          refresh();
          changed();
        },
      },
      "reset",
    )
    .name("Reset to the coupe");

  const actions = {
    copy: () => copyText(JSON.stringify(state.look, null, 2), "Settings"),
    reset: () => {
      Object.assign(state.look, PRESETS[DEFAULT_PRESET]);
      presets.preset = DEFAULT_PRESET;
      refresh();
      changed();
    },
  };
  gui.add(actions, "copy").name("Copy settings");
  gui.add(actions, "reset").name("Reset to Balanced");

  return state;
}
