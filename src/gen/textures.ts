import * as THREE from "three";
import { drawTextCentered, measureText } from "./pixelFont";

/**
 * Texture pixels per world unit. At the default zoom and pixel size, one
 * texture pixel lands on roughly one screen "art pixel", which keeps textures crisp.
 */
export const PPU = 8;

/** Small deterministic random generator, so textures look the same on every load. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestMipmapNearestFilter;
  texture.generateMipmaps = true;
  return texture;
}

/** Sprinkles single darker/lighter pixels over the canvas for surface grit. */
function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, colors: string[], density: number, seed: number) {
  const rand = rng(seed);
  const count = Math.round(w * h * density);
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 1, 1);
  }
}

// ---------------------------------------------------------------------------------------
// Facades

export type FacadeKind = "brick" | "brownstone" | "glass" | "shop";

export interface FacadeStyle {
  kind: FacadeKind;
  wall: string;
  wallDark: string;
  trim: string;
  glass: string;
  /** Daytime sky reflection on curtain-wall panes. */
  glassLit: string;
  /** Floor height in world units. */
  floorHeight?: number;
  seed?: number;
}

/** A window's rectangle on a facade texture, in texture pixels from the top left. */
export interface WindowRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * One side of a building, `widthUnits` across and `heightUnits` tall: the facade
 * itself (`map`), a black canvas the same size for its night lights (`glow`,
 * used as an emissive map), and where every window is, so each one can be
 * switched on and off.
 */
export function facadeTexture(
  widthUnits: number,
  heightUnits: number,
  style: FacadeStyle,
): { map: THREE.CanvasTexture; glow: THREE.CanvasTexture; windows: WindowRect[] } {
  const w = Math.round(widthUnits * PPU);
  const h = Math.round(heightUnits * PPU);
  const windows: WindowRect[] = [];
  const addWindow = (x: number, y: number, rw: number, rh: number) => {
    // clip to the texture (the top row of a curtain wall can run off the edge)
    const height = Math.min(rh, h - y);
    if (rw > 0 && height > 0) windows.push({ x, y, w: rw, h: height });
  };
  const map = canvasTexture(w, h, (ctx) => {
    const rand = rng(style.seed ?? 1);
    const floorPx = Math.round((style.floorHeight ?? 3) * PPU);

    if (style.kind === "glass") {
      // curtain wall: tinted glass, mullions every 2 units, floor bands
      ctx.fillStyle = style.glass;
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += floorPx) {
        ctx.fillStyle = style.trim;
        ctx.fillRect(0, y, w, 2);
        // every pane is an office window; a few catch the sky in the day
        for (let x = 0; x < w; x += PPU * 2) {
          if (rand() < 0.18) {
            ctx.fillStyle = style.glassLit;
            ctx.fillRect(x + 1, y + 3, PPU * 2 - 2, floorPx - 5);
          }
          addWindow(x + 1, y + 3, PPU * 2 - 2, floorPx - 5);
        }
      }
      ctx.fillStyle = style.trim;
      for (let x = 0; x < w; x += PPU * 2) ctx.fillRect(x, 0, 1, h);
      // diagonal sky reflection
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      for (let i = 0; i < h; i++) ctx.fillRect((i * 2 + 12) % Math.max(1, w), i, 3, 1);
      return;
    }

    // masonry base
    ctx.fillStyle = style.wall;
    ctx.fillRect(0, 0, w, h);
    if (style.kind === "brick") {
      ctx.fillStyle = style.wallDark;
      for (let y = 0; y < h; y += 2) {
        ctx.fillRect(0, y, w, 1);
        const shift = (y / 2) % 2 === 0 ? 0 : 2;
        for (let x = shift; x < w; x += 4) ctx.fillRect(x, y, 1, 2);
      }
    } else {
      speckle(ctx, w, h, [style.wallDark], 0.06, style.seed ?? 3);
    }

    // windows, floor by floor (ground floor handled separately)
    const winW = Math.max(5, Math.round(PPU * 1.1));
    const winH = Math.round(floorPx * 0.55);
    const bays = Math.max(1, Math.floor(w / (winW * 2)));
    const gap = (w - bays * winW) / (bays + 1);
    const floors = Math.floor(h / floorPx);
    for (let f = 1; f < floors; f++) {
      const top = h - (f + 1) * floorPx + Math.round(floorPx * 0.2);
      // cornice line between floors
      ctx.fillStyle = style.trim;
      ctx.fillRect(0, h - f * floorPx, w, 1);
      for (let b = 0; b < bays; b++) {
        const left = Math.round(gap + b * (winW + gap));
        ctx.fillStyle = style.trim;
        ctx.fillRect(left - 1, top - 1, winW + 2, winH + 2);
        ctx.fillStyle = style.glass;
        ctx.fillRect(left, top, winW, winH);
        // some blinds half down, so the windows aren't all identical by day
        if (rand() < 0.3) {
          ctx.fillStyle = style.trim;
          ctx.fillRect(left, top, winW, Math.max(2, Math.round(winH * (0.25 + rand() * 0.3))));
        }
        addWindow(left, top, winW, winH);
        // glint and sill
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.fillRect(left + 1, top + 1, 1, Math.max(1, winH - 3));
        ctx.fillStyle = style.trim;
        ctx.fillRect(left - 1, top + winH + 1, winW + 2, 1);
      }
    }
    // top cornice
    ctx.fillStyle = style.trim;
    ctx.fillRect(0, 0, w, 2);

    // ground floor: shopfront or door with steps
    const groundTop = h - floorPx;
    if (style.kind === "shop") {
      ctx.fillStyle = style.trim;
      ctx.fillRect(0, groundTop, w, 3);
      ctx.fillStyle = style.glass;
      ctx.fillRect(2, groundTop + 5, w - 4, floorPx - 9);
      addWindow(2, groundTop + 5, w - 4, floorPx - 9);
      ctx.fillStyle = "rgba(255,255,255,0.3)";
      for (let x = 4; x < w - 4; x += 9) ctx.fillRect(x, groundTop + 6, 1, floorPx - 11);
      ctx.fillStyle = style.wallDark;
      ctx.fillRect(Math.round(w / 2) - 3, groundTop + 5, 6, floorPx - 5);
    } else {
      const doorW = 7;
      const doorH = Math.round(floorPx * 0.7);
      const doorX = Math.round(w / 2 - doorW / 2);
      ctx.fillStyle = style.trim;
      ctx.fillRect(doorX - 1, h - doorH - 1, doorW + 2, doorH + 1);
      ctx.fillStyle = style.wallDark;
      ctx.fillRect(doorX, h - doorH, doorW, doorH);
      // fanlight over the door
      ctx.fillStyle = style.glass;
      ctx.fillRect(doorX + 2, h - doorH + 2, doorW - 4, 3);
      addWindow(doorX + 2, h - doorH + 2, doorW - 4, 3);
      for (let b = 0; b < bays; b++) {
        const left = Math.round(gap + b * (winW + gap));
        if (Math.abs(left + winW / 2 - w / 2) < winW) continue;
        ctx.fillStyle = style.trim;
        ctx.fillRect(left - 1, groundTop + 4, winW + 2, winH + 2);
        ctx.fillStyle = style.glass;
        ctx.fillRect(left, groundTop + 5, winW, winH);
        addWindow(left, groundTop + 5, winW, winH);
      }
    }
  });
  // all dark to start with; WindowLights paints each window in as it switches on
  const glow = canvasTexture(w, h, (ctx) => {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, w, h);
  });
  return { map, glow, windows };
}

export function roofTexture(widthUnits: number, depthUnits: number, base: string, dark: string, seed = 7): THREE.CanvasTexture {
  return canvasTexture(widthUnits * PPU, depthUnits * PPU, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, [dark], 0.08, seed);
    ctx.strokeStyle = dark;
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  });
}

// ---------------------------------------------------------------------------------------
// Ground

/** One 8-unit tile of road, lanes running left to right; repeat along the length. */
export function roadTexture(widthUnits: number): THREE.CanvasTexture {
  const texture = canvasTexture(8 * PPU, widthUnits * PPU, (ctx, w, h) => {
    ctx.fillStyle = "#3a3d5c";
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, ["#2f3250", "#45486a"], 0.12, 11);
    // edge lines
    ctx.fillStyle = "#b3b7cc";
    ctx.fillRect(0, 3, w, 1);
    ctx.fillRect(0, h - 4, w, 1);
    // dashed centre line
    ctx.fillStyle = "#f4d26b";
    ctx.fillRect(0, Math.round(h / 2) - 1, w / 2, 2);
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

export function asphaltTexture(sizeUnits: number): THREE.CanvasTexture {
  const texture = canvasTexture(sizeUnits * PPU, sizeUnits * PPU, (ctx, w, h) => {
    ctx.fillStyle = "#3a3d5c";
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, ["#2f3250", "#45486a"], 0.12, 13);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function sidewalkTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(16, 16, (ctx, w, h) => {
    ctx.fillStyle = "#b3b7cc";
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, ["#a3a7bd", "#c3c6d6"], 0.1, 17);
    ctx.fillStyle = "#7f84a3";
    ctx.fillRect(0, 0, w, 1);
    ctx.fillRect(0, 0, 1, h);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Warm gravel for park paths; repeats every 2 units. */
export function pathTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(16, 16, (ctx, w, h) => {
    ctx.fillStyle = "#d39566";
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, ["#b26b45", "#ecc9a0"], 0.16, 23);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Water with a few light ripples; repeats every 8 units. */
export function waterTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = "#245d94";
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, ["#18365c"], 0.05, 29);
    const rand = rng(31);
    ctx.fillStyle = "#3f8fca";
    for (let i = 0; i < 14; i++) ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 3 + Math.floor(rand() * 5), 1);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function grassTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(32, 32, (ctx, w, h) => {
    ctx.fillStyle = "#4a8c4f";
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, ["#3f7d45", "#58994f", "#79b95a"], 0.14, 19);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// ---------------------------------------------------------------------------------------
// Signs

export function billboardTexture(lines: { text: string; color: string; scale: number }[], bg: string, border: string): THREE.CanvasTexture {
  const w = 12 * PPU;
  const h = 6 * PPU;
  return canvasTexture(w, h, (ctx) => {
    ctx.fillStyle = border;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = bg;
    ctx.fillRect(2, 2, w - 4, h - 4);
    const total = lines.reduce((sum, l) => sum + 7 * l.scale, 0) + (lines.length - 1) * 3;
    let y = Math.round((h - total) / 2);
    for (const line of lines) {
      drawTextCentered(ctx, line.text, w / 2, y, line.color, line.scale);
      y += 7 * line.scale + 3;
    }
  });
}

/** Portrait poster for bus-stop ad panels. */
export function posterTexture(title: string, body: string[], bg: string, accent: string): THREE.CanvasTexture {
  const w = 3 * PPU;
  const h = 5 * PPU;
  return canvasTexture(w, h, (ctx) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, w, 10);
    drawTextCentered(ctx, title, w / 2, 2, bg, 1);
    let y = 13;
    for (const line of body) {
      if (measureText(line) <= w - 2) drawTextCentered(ctx, line, w / 2, y, accent, 1);
      y += 9;
    }
  });
}

export function carWindowTexture(): THREE.CanvasTexture {
  return canvasTexture(16, 8, (ctx, w, h) => {
    ctx.fillStyle = "#245d94";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#79c0ea";
    ctx.fillRect(2, 1, 1, h - 2);
    ctx.fillRect(4, 1, 1, h - 3);
  });
}
