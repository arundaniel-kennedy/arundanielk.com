import type * as THREE from "three";
import { bostonDateAt, bostonDay, formatBostonTime } from "../core/skyClock";
import { solarPosition, type SunPosition } from "../world/sun";

// the dial is drawn at this size in art pixels, then shown at 2x with hard edges
const W = 64;
const H = 24;
const HORIZON = 15;
const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

/** Art-pixel row for a sun elevation: up to 90 degrees above the horizon line, down to 90 below. */
function rowFor(elevation: number): number {
  const y = elevation >= 0 ? HORIZON - (elevation / 90) * (HORIZON - 2) : HORIZON + (-elevation / 90) * (H - HORIZON - 2);
  return Math.round(y);
}

function describe({ azimuth, elevation }: SunPosition): string {
  if (elevation >= 0) return `Sun ${Math.round(elevation)}° ${COMPASS[Math.round(azimuth / 45) % 8]}`;
  if (elevation > -6) return "Twilight";
  return "Night";
}

export interface SkyDial {
  element: HTMLElement;
  /** `hour` is Boston local time (fractional); `sky` is the current sky colour. */
  update(date: Date, hour: number, sun: SunPosition, sky: THREE.Color): void;
}

/**
 * Small HUD readout: Boston time plus today's path of the sun across the sky,
 * with the sun's current spot on it, over a swatch of the current sky colour.
 */
export function createSkyDial(): SkyDial {
  const element = document.createElement("div");
  element.className = "sky-dial";
  element.title = "The sun's path over Boston today";

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  canvas.className = "sky-dial__chart";
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d")!;

  const text = document.createElement("div");
  text.className = "sky-dial__text";
  const time = document.createElement("div");
  time.className = "sky-dial__time";
  const sunLine = document.createElement("div");
  sunLine.className = "sky-dial__sun";
  text.append(time, sunLine);
  element.append(canvas, text);

  // the day's path only changes with the date, so it's worked out once per day
  let pathDay = "";
  let path: number[] = [];
  let drawn = "";

  return {
    element,
    update(date, hour, sun, sky) {
      const day = bostonDay(date);
      if (day !== pathDay) {
        pathDay = day;
        path = Array.from({ length: W }, (_, x) => rowFor(solarPosition(bostonDateAt(((x + 0.5) / W) * 24, date)).elevation));
      }

      const label = formatBostonTime(date);
      const note = describe(sun);
      const sunX = Math.min(W - 1, Math.floor((hour / 24) * W));
      const sunY = rowFor(sun.elevation);
      const skyHex = `#${sky.getHexString()}`;
      const key = `${day}|${label}|${note}|${sunX},${sunY}|${skyHex}`;
      if (key === drawn) return;
      drawn = key;

      time.textContent = `Boston ${label}`;
      sunLine.textContent = note;
      element.setAttribute("aria-label", `Boston time ${label}. ${note}.`);

      ctx.fillStyle = skyHex;
      ctx.fillRect(0, 0, W, HORIZON);
      ctx.fillStyle = "#262941";
      ctx.fillRect(0, HORIZON, W, H - HORIZON);
      ctx.fillStyle = "#565a7c";
      ctx.fillRect(0, HORIZON, W, 1);

      // the sun's path today: bright above the horizon, faint below it
      for (let x = 0; x < W; x++) {
        const y = path[x];
        ctx.fillStyle = y < HORIZON ? "rgba(251, 251, 247, 0.55)" : "rgba(127, 132, 163, 0.6)";
        ctx.fillRect(x, y, 1, 1);
      }

      ctx.fillStyle = sun.elevation >= 0 ? "#f4d26b" : "#b26b45";
      ctx.fillRect(sunX - 1, sunY - 1, 3, 3);
      if (sun.elevation >= 0) {
        ctx.fillStyle = "#fff1b0";
        ctx.fillRect(sunX, sunY, 1, 1);
      }
    },
  };
}
