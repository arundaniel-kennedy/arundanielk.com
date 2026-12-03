import { DEFAULT_PRESET, PRESETS } from "../render/look";
import { keyList } from "./prompts";

const STORAGE_KEY = "retro-city:graphics";

const NOTES: Record<string, string> = {
  Crisp: "Small pixels, full colour",
  Balanced: "The classic look",
  Chunky: "Big pixels, easiest to run",
  "Smooth 3D": "No pixel effect",
};

/** The graphics setting the visitor picked last time, or the default. */
export function loadGraphics(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && saved in PRESETS) return saved;
  } catch {
    // storage blocked: use the default
  }
  return DEFAULT_PRESET;
}

function saveGraphics(name: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, name);
  } catch {
    // private mode etc.: the choice just won't be remembered
  }
}

/**
 * The "Settings" button and its panel: the graphics setting (which picks one
 * of the look presets; `onPick` applies it) and a list of the controls.
 */
export function createSettingsMenu(current: string, onPick: (name: string) => void): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "settings";

  const button = document.createElement("button");
  button.type = "button";
  button.className = "hud-button";
  button.textContent = "Settings";
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", "settings-panel");

  const panel = document.createElement("section");
  panel.id = "settings-panel";
  panel.className = "panel";
  panel.hidden = true;
  panel.setAttribute("aria-label", "Settings");

  const fieldset = document.createElement("fieldset");
  const legend = document.createElement("legend");
  legend.textContent = "Graphics";
  fieldset.append(legend);
  for (const name of Object.keys(PRESETS)) {
    const label = document.createElement("label");
    label.className = "choice";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "graphics";
    input.value = name;
    input.checked = name === current;
    input.addEventListener("change", () => {
      saveGraphics(name);
      onPick(name);
    });
    const title = document.createElement("span");
    title.className = "choice__name";
    title.textContent = name;
    const note = document.createElement("span");
    note.className = "choice__note";
    note.textContent = NOTES[name] ?? "";
    label.append(input, title, note);
    fieldset.append(label);
  }

  const controls = document.createElement("section");
  controls.setAttribute("aria-label", "Controls");
  for (const [mode, title] of [["walking", "On foot"], ["driving", "Driving"]] as const) {
    const head = document.createElement("h2");
    head.className = "panel__subhead";
    head.textContent = title;
    controls.append(head, keyList(mode));
  }

  const sky = document.createElement("p");
  sky.className = "panel__note";
  sky.textContent = "The sky follows the real sun over Boston: its direction, height and the colour of its light change through the day.";

  const done = document.createElement("button");
  done.type = "button";
  done.className = "hud-button panel__done";
  done.textContent = "Done";

  panel.append(fieldset, controls, sky, done);
  wrap.append(button, panel);

  let open = false;
  const setOpen = (next: boolean) => {
    open = next;
    panel.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    if (open) panel.querySelector<HTMLInputElement>("input:checked")?.focus();
  };
  button.addEventListener("click", () => setOpen(!open));
  done.addEventListener("click", () => {
    setOpen(false);
    button.focus();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && open) {
      setOpen(false);
      button.focus();
    }
  });
  // clicking or tapping the city closes it
  document.addEventListener("pointerdown", (event) => {
    if (open && !wrap.contains(event.target as Node)) setOpen(false);
  });

  return wrap;
}
