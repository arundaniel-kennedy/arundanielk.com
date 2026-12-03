import * as THREE from "three";
import type { SignDesign } from "../content/content";
import type { Glow } from "../render/daylight";
import { toon } from "../render/toon";
import { drawTextCentered, GLYPH_H, measureText } from "./pixelFont";
import { canvasTexture, PPU } from "./textures";

/**
 * Sign faces for billboards, bus-stop ads and building signs. They're drawn at
 * the world's own texture density (PPU), so text stays crisp at the default
 * look; that's also why sign text has to be short.
 */

/** Billboard face size in world units (matches the billboard prop's board). */
export const BILLBOARD = { width: 12.4, height: 6.4 };
/** Bus-stop ad panel size in world units (matches the bus stop prop): room for 9 letters a line. */
export const AD = { width: 6.8, height: 2 };
/** Height of a sign over a building's door. */
export const SIGN_HEIGHT = 1.25;

/** A billboard: the headline in a coloured band, then a few lines under it. */
export function billboardArt(design: SignDesign): THREE.CanvasTexture {
  const w = Math.round(BILLBOARD.width * PPU);
  const h = Math.round(BILLBOARD.height * PPU);
  return canvasTexture(w, h, (ctx) => {
    ctx.fillStyle = design.accent;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = design.background;
    ctx.fillRect(2, 2, w - 4, h - 4);
    const big = measureText(design.headline, 2) <= w - 10;
    const band = big ? GLYPH_H * 2 + 5 : GLYPH_H + 5;
    ctx.fillStyle = design.accent;
    ctx.fillRect(2, 2, w - 4, band);
    drawTextCentered(ctx, design.headline, w / 2, 5, design.background, big ? 2 : 1);
    const room = h - 2 - (2 + band);
    // one or two short lines (a couple of skills) are drawn big
    const scale = design.lines.length <= 2 && design.lines.every((l) => measureText(l, 2) <= w - 10) ? 2 : 1;
    const line = GLYPH_H * scale + 3;
    let y = 2 + band + Math.round((room - design.lines.length * line) / 2) + 2;
    for (const text of design.lines) {
      drawTextCentered(ctx, text, w / 2, y, design.text, scale);
      y += line;
    }
  });
}

/** A bus-stop ad: a headline and a short second line, as big as the panel allows. */
export function adArt(design: SignDesign): THREE.CanvasTexture {
  const w = Math.round(AD.width * PPU);
  const h = Math.round(AD.height * PPU);
  return canvasTexture(w, h, (ctx) => {
    ctx.fillStyle = design.background;
    ctx.fillRect(0, 0, w, h);
    drawTextCentered(ctx, design.headline, w / 2, 1, design.text, 1);
    if (design.lines[0]) drawTextCentered(ctx, design.lines[0], w / 2, GLYPH_H + 2, design.accent, 1);
  });
}

/** A name sign over a building's door, `width` units wide. */
export function signArt(design: SignDesign, width: number): THREE.CanvasTexture {
  const w = Math.round(width * PPU);
  const h = Math.round(SIGN_HEIGHT * PPU);
  return canvasTexture(w, h, (ctx) => {
    ctx.fillStyle = design.background;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = design.accent;
    ctx.fillRect(0, 0, w, 1);
    ctx.fillRect(0, h - 1, w, 1);
    drawTextCentered(ctx, design.headline, w / 2, Math.round((h - GLYPH_H) / 2), design.text, 1);
  });
}

/** How wide a building sign needs to be for its headline (with a little margin). */
export function signWidth(design: SignDesign): number {
  return (measureText(design.headline) + 8) / PPU;
}

/** A material for a sign face that lights up at night like a lightbox. Its glow goes to Daylight. */
export function lightbox(texture: THREE.Texture): { material: THREE.MeshToonMaterial; glow: Glow } {
  const material = toon(0xffffff, { map: texture, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0 });
  return { material, glow: { material, day: 0, night: 0.85 } };
}
