/**
 * Keyboard controls. Keys are read by position (`event.code`), so WASD sits in
 * the same place on any keyboard layout. Keys pressed while typing in a form
 * field or using the Settings menu are left alone.
 */

/** The controls the game asks about, whatever keys they're on. */
export interface Controls {
  /** -1 (left) to 1 (right). */
  x: number;
  /** -1 (down / back) to 1 (up / forward). */
  y: number;
  run: boolean;
  brake: boolean;
}

const UP = ["KeyW", "ArrowUp"];
const DOWN = ["KeyS", "ArrowDown"];
const LEFT = ["KeyA", "ArrowLeft"];
const RIGHT = ["KeyD", "ArrowRight"];
const RUN = ["ShiftLeft", "ShiftRight"];
const BRAKE = ["Space"];
/** Get in or out of the car, or read a sign on foot. (Not Enter: that has to keep opening links and buttons.) */
const USE = ["KeyE"];
/** Read the nearest sign, on foot or from the car. */
const READ = ["KeyR"];
/** Keys the page would otherwise use to scroll or to press a focused button. */
const GAME_KEYS = new Set([...UP, ...DOWN, ...LEFT, ...RIGHT, ...BRAKE]);

/** Typing in a field, or using the Settings panel (arrow keys pick an option there), an info card or the lab. */
function isBusyElsewhere(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest("input, select, textarea, .lil-gui, .panel, .info-card") !== null)
  );
}

export class Keyboard {
  /** True from the first time any game key is pressed. */
  used = false;
  private readonly down = new Set<string>();
  private usePressed = false;
  private readPressed = false;

  constructor(target: Window = window) {
    target.addEventListener("keydown", (event) => {
      if (isBusyElsewhere(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
      if (GAME_KEYS.has(event.code)) {
        event.preventDefault();
        // a button or link left focused (Settings, after closing it) would otherwise catch Space
        if (event.target instanceof HTMLElement && event.target.matches("button, a")) event.target.blur();
      }
      if (USE.includes(event.code) && !event.repeat) this.usePressed = true;
      if (READ.includes(event.code) && !event.repeat) this.readPressed = true;
      this.down.add(event.code);
      this.used = true;
    });
    target.addEventListener("keyup", (event) => this.down.delete(event.code));
    // keys held while the tab loses focus never send keyup
    target.addEventListener("blur", () => this.down.clear());
  }

  private any(codes: string[]): boolean {
    return codes.some((code) => this.down.has(code));
  }

  read(): Controls {
    return {
      x: Number(this.any(RIGHT)) - Number(this.any(LEFT)),
      y: Number(this.any(UP)) - Number(this.any(DOWN)),
      run: this.any(RUN),
      brake: this.any(BRAKE),
    };
  }

  /** True once per press of the get in / get out key. */
  takeUse(): boolean {
    const pressed = this.usePressed;
    this.usePressed = false;
    return pressed;
  }

  /** True once per press of the read key. */
  takeRead(): boolean {
    const pressed = this.readPressed;
    this.readPressed = false;
    return pressed;
  }
}
