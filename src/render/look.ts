/** Everything that defines the "3D pixel art" look, so it can be tuned live and saved. */
export interface LookSettings {
  /** Screen (CSS) pixels per art pixel. 1 = no pixelation. */
  pixelSize: number;
  /** How strongly silhouette edges are darkened, 0-1. */
  outline: number;
  /** How strongly creases (where surfaces meet at an angle) are lightened, 0-1. */
  highlight: number;
  /** Depth gap, in world units, that counts as a silhouette edge. */
  outlineDepth: number;
  /** Number of light bands in the toon shading. */
  toonSteps: number;
  /** Colour reduction: none, per-channel posterize, or snap to the fixed palette. */
  palette: "off" | "posterize" | "palette";
  /** Levels per channel when posterizing. */
  posterizeLevels: number;
  /** Ordered-dither strength, 0-1. Softens banding at the cost of texture. */
  dither: number;
  /** Shadows from the sun. */
  shadows: boolean;
  /** How many nearby light sources (streetlights, the car's lamps) really light their surroundings and cast shadows. */
  lights: number;
  /** Keeps camera motion smooth by shifting the finished image by the sub-pixel remainder. */
  smoothCamera: boolean;
  /** Visible world height in units: smaller = closer. */
  zoom: number;
}

export const PRESETS: Record<string, LookSettings> = {
  Crisp: {
    pixelSize: 2, outline: 0.55, highlight: 0.35, outlineDepth: 0.6, toonSteps: 4,
    palette: "off", posterizeLevels: 8, dither: 0, shadows: true, lights: 6, smoothCamera: true, zoom: 34,
  },
  Balanced: {
    pixelSize: 3, outline: 0.75, highlight: 0.45, outlineDepth: 0.6, toonSteps: 3,
    palette: "palette", posterizeLevels: 6, dither: 0.15, shadows: true, lights: 6, smoothCamera: true, zoom: 34,
  },
  Chunky: {
    pixelSize: 4, outline: 0.9, highlight: 0.5, outlineDepth: 0.6, toonSteps: 3,
    palette: "palette", posterizeLevels: 5, dither: 0.3, shadows: true, lights: 4, smoothCamera: true, zoom: 30,
  },
  "Smooth 3D": {
    pixelSize: 1, outline: 0.4, highlight: 0.25, outlineDepth: 0.6, toonSteps: 4,
    palette: "off", posterizeLevels: 8, dither: 0, shadows: true, lights: 6, smoothCamera: true, zoom: 34,
  },
};

export const DEFAULT_PRESET = "Balanced";

/**
 * Original retro palette (sRGB). Colour reduction snaps every pixel to the
 * nearest of these, which is what gives the scene a consistent "pixel game" feel.
 */
export const RETRO_PALETTE = [
  // inks and cool greys
  "#16172a", "#262941", "#3a3d5c", "#565a7c", "#7f84a3", "#b3b7cc", "#e4e6ef", "#fbfbf7",
  // browns, brick and brownstone
  "#3b2622", "#5e3a2c", "#874f36", "#b26b45", "#d39566", "#ecc9a0",
  // reds and oranges
  "#7a2534", "#b23c43", "#e0604f", "#f39a6b",
  // yellows
  "#d9a43a", "#f4d26b", "#fff1b0",
  // greens
  "#243f2e", "#2f6240", "#4a8c4f", "#79b95a", "#b6dd7b",
  // blues and sky
  "#18365c", "#245d94", "#3f8fca", "#79c0ea", "#bfe5f7",
  // purple
  "#5b3a7a",
] as const;

/** "#rrggbb" -> [r, g, b] in 0-1, kept in sRGB (no conversion). */
export function hexToSrgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
