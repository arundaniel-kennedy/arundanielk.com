import * as THREE from "three";
import { hexToSrgb, RETRO_PALETTE, type LookSettings } from "./look";

const MAX_PALETTE = 32;

/**
 * Things on this layer are drawn but left out of the outline and crease
 * detection: flat marks on the ground (skid marks), which would otherwise get
 * lightened edges, even after they've faded away.
 */
export const DECAL_LAYER = 1;

/** You (the walker or the car you're in): drawn on this layer too, so you can be outlined when hidden. */
export const PLAYER_LAYER = 2;

/** Colour of the outline round you when a building is in the way (the HUD's yellow). */
const PLAYER_OUTLINE = "#f4d26b";

const fullscreenVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/** Low-res pass: outlines, crease highlights, colour reduction and dithering. */
const postFrag = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform sampler2D tNormal;
  uniform vec2 uResolution;
  uniform float uNear;
  uniform float uFar;
  uniform float uOutline;
  uniform float uHighlight;
  uniform float uOutlineDepth;
  uniform int uPaletteMode;
  uniform float uLevels;
  uniform float uDither;
  uniform vec3 uPalette[${MAX_PALETTE}];
  uniform int uPaletteSize;
  uniform sampler2D tPlayer;
  uniform float uPlayerGlow;
  uniform vec3 uPlayerColor;
  uniform float uPlayerWidth;
  varying vec2 vUv;

  // orthographic depth buffers are linear between near and far
  float depthAt(vec2 uv) { return mix(uNear, uFar, texture2D(tDepth, uv).x); }
  vec3 normalAt(vec2 uv) { return normalize(texture2D(tNormal, uv).xyz * 2.0 - 1.0); }

  vec3 toSrgb(vec3 c) {
    c = max(c, 0.0);
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  }

  float bayer4(vec2 p) {
    float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
    int i = int(mod(p.x, 4.0)) + int(mod(p.y, 4.0)) * 4;
    return (m[i] + 0.5) / 16.0;
  }

  void main() {
    vec2 texel = 1.0 / uResolution;
    vec3 color = toSrgb(texture2D(tColor, vUv).rgb);
    bool background = texture2D(tDepth, vUv).x >= 0.9999;

    if (!background) {
      float dC = depthAt(vUv);
      vec3 nC = normalAt(vUv);
      float silhouette = 0.0;
      float crease = 0.0;
      vec2 offsets[4] = vec2[4](vec2(1.0, 0.0), vec2(-1.0, 0.0), vec2(0.0, 1.0), vec2(0.0, -1.0));
      for (int i = 0; i < 4; i++) {
        vec2 uv = vUv + offsets[i] * texel;
        float dN = depthAt(uv);
        // this pixel is in front of its neighbour by a clear gap: outer edge of an object
        silhouette = max(silhouette, step(uOutlineDepth, dN - dC));
        // same surface depth but a different facing: a crease; light only one side of it
        vec3 nN = normalAt(uv);
        float sameSurface = 1.0 - step(uOutlineDepth, abs(dN - dC));
        float turned = step(0.3, 1.0 - dot(nC, nN));
        float facesUs = step(0.0, dot(nC - nN, vec3(0.6, 0.8, 0.4)));
        crease = max(crease, sameSurface * turned * facesUs);
      }
      if (silhouette > 0.5) {
        color *= 1.0 - 0.7 * uOutline;
      } else if (crease > 0.5) {
        color = mix(color, min(color * 1.3 + 0.07, vec3(1.0)), uHighlight);
      }
    }

    float d = (bayer4(gl_FragCoord.xy) - 0.5) * uDither;
    if (uPaletteMode == 1) {
      float steps = uLevels - 1.0;
      color = floor(color * steps + 0.5 + d) / steps;
    } else if (uPaletteMode == 2) {
      vec3 c = color + d * 0.15;
      vec3 best = uPalette[0];
      float bestDist = 1e9;
      for (int i = 0; i < ${MAX_PALETTE}; i++) {
        if (i >= uPaletteSize) break;
        vec3 diff = (c - uPalette[i]) * vec3(0.30, 0.59, 0.11);
        float dist = dot(diff, diff) + dot(c - uPalette[i], c - uPalette[i]) * 0.2;
        if (dist < bestDist) { bestDist = dist; best = uPalette[i]; }
      }
      color = best;
    }

    // a ring round you, just outside your silhouette, while a building hides you
    if (uPlayerGlow > 0.0 && texture2D(tPlayer, vUv).r < 0.5) {
      vec2 around[8] = vec2[8](vec2(1.0, 0.0), vec2(-1.0, 0.0), vec2(0.0, 1.0), vec2(0.0, -1.0),
                               vec2(1.0, 1.0), vec2(-1.0, 1.0), vec2(1.0, -1.0), vec2(-1.0, -1.0));
      float edge = 0.0;
      for (int r = 1; r <= 2; r++) {
        if (float(r) > uPlayerWidth) break;
        for (int i = 0; i < 8; i++) edge = max(edge, texture2D(tPlayer, vUv + around[i] * texel * float(r)).r);
      }
      color = mix(color, uPlayerColor, edge * uPlayerGlow);
    }
    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }
`;

/** Full-res pass: crisp nearest-neighbour upscale, shifted by the camera's sub-pixel remainder. */
const blitFrag = /* glsl */ `
  uniform sampler2D tFinal;
  uniform vec2 uScale;
  uniform vec2 uOffset;
  varying vec2 vUv;
  void main() {
    gl_FragColor = texture2D(tFinal, vUv * uScale + uOffset);
  }
`;

function lowResTarget(type: THREE.TextureDataType, withDepth: boolean): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    generateMipmaps: false,
    depthBuffer: true,
  });
  if (withDepth) {
    target.depthTexture = new THREE.DepthTexture(1, 1);
    target.depthTexture.type = THREE.UnsignedIntType;
  }
  return target;
}

/**
 * Renders the scene at a fraction of the screen resolution, adds outlines,
 * crease highlights and colour reduction there, then scales the result up
 * with hard edges. This is the whole "3D pixel art" look.
 */
export class PixelRenderer {
  readonly lowSize = new THREE.Vector2(1, 1);
  private readonly colorTarget = lowResTarget(THREE.HalfFloatType, true);
  private readonly normalTarget = lowResTarget(THREE.UnsignedByteType, false);
  private readonly finalTarget = lowResTarget(THREE.UnsignedByteType, false);
  /** Where you are on screen (white), for the outline round you. */
  private readonly playerTarget = lowResTarget(THREE.UnsignedByteType, false);
  private readonly normalMaterial = new THREE.MeshNormalMaterial();
  private readonly playerMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private readonly postMaterial: THREE.ShaderMaterial;
  private readonly blitMaterial: THREE.ShaderMaterial;
  private readonly quadScene = new THREE.Scene();
  private readonly quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad: THREE.Mesh;
  private screen = new THREE.Vector2(1, 1);
  private pixelSize = 3;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    renderer.shadowMap.autoUpdate = false;

    const palette = Array.from({ length: MAX_PALETTE }, (_, i) =>
      new THREE.Vector3(...hexToSrgb(RETRO_PALETTE[Math.min(i, RETRO_PALETTE.length - 1)])),
    );
    this.postMaterial = new THREE.ShaderMaterial({
      vertexShader: fullscreenVert,
      fragmentShader: postFrag,
      uniforms: {
        tColor: { value: this.colorTarget.texture },
        tDepth: { value: this.colorTarget.depthTexture },
        tNormal: { value: this.normalTarget.texture },
        uResolution: { value: this.lowSize },
        uNear: { value: 0.1 },
        uFar: { value: 1000 },
        uOutline: { value: 0.75 },
        uHighlight: { value: 0.45 },
        uOutlineDepth: { value: 0.6 },
        uPaletteMode: { value: 2 },
        uLevels: { value: 6 },
        uDither: { value: 0.15 },
        uPalette: { value: palette },
        uPaletteSize: { value: RETRO_PALETTE.length },
        tPlayer: { value: this.playerTarget.texture },
        uPlayerGlow: { value: 0 },
        uPlayerColor: { value: new THREE.Vector3(...hexToSrgb(PLAYER_OUTLINE)) },
        uPlayerWidth: { value: 1 },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.blitMaterial = new THREE.ShaderMaterial({
      vertexShader: fullscreenVert,
      fragmentShader: blitFrag,
      uniforms: {
        tFinal: { value: this.finalTarget.texture },
        uScale: { value: new THREE.Vector2(1, 1) },
        uOffset: { value: new THREE.Vector2(0, 0) },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMaterial);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  /** Low-res size for a screen size; the camera needs it to keep pixels square and snapped. */
  setSize(width: number, height: number, pixelSize: number): void {
    this.screen.set(width, height);
    this.pixelSize = pixelSize;
    const w = Math.max(1, Math.ceil(width / pixelSize));
    const h = Math.max(1, Math.ceil(height / pixelSize));
    this.lowSize.set(w, h);
    this.colorTarget.setSize(w, h);
    this.normalTarget.setSize(w, h);
    this.finalTarget.setSize(w, h);
    this.playerTarget.setSize(w, h);
    this.renderer.setSize(width, height, false);
    // the low-res image covers slightly more than the screen; show exactly pixelSize per pixel
    this.blitMaterial.uniforms.uScale.value.set(width / (w * pixelSize), height / (h * pixelSize));
  }

  apply(look: LookSettings): void {
    const u = this.postMaterial.uniforms;
    u.uOutline.value = look.outline;
    u.uHighlight.value = look.highlight;
    u.uOutlineDepth.value = look.outlineDepth;
    u.uPaletteMode.value = look.palette === "off" ? 0 : look.palette === "posterize" ? 1 : 2;
    u.uLevels.value = look.posterizeLevels;
    u.uDither.value = look.dither;
    // one art pixel wide; two when pixels are screen pixels, so it still reads
    u.uPlayerWidth.value = look.pixelSize <= 1 ? 2 : 1;
    if (look.pixelSize !== this.pixelSize) this.setSize(this.screen.x, this.screen.y, look.pixelSize);
  }

  /**
   * `subPixel` is the camera's leftover offset in low-res pixels (see IsoCamera).
   * `ghosts`: see-through objects, left out of the outline pass so they don't
   * outline what's behind them. `playerGlow` (0-1): how strongly to outline
   * whatever is on PLAYER_LAYER.
   */
  render(
    scene: THREE.Scene,
    camera: THREE.OrthographicCamera,
    subPixel: THREE.Vector2,
    ghosts?: Set<THREE.Object3D>,
    playerGlow = 0,
  ): void {
    const { renderer } = this;
    const u = this.postMaterial.uniforms;
    u.uNear.value = camera.near;
    u.uFar.value = camera.far;

    // 1. colour + depth at low res (shadows rendered once per frame)
    renderer.shadowMap.needsUpdate = true;
    renderer.setRenderTarget(this.colorTarget);
    camera.layers.enable(DECAL_LAYER);
    renderer.render(scene, camera);

    // 2. view-space normals for crease detection (without decals)
    const background = scene.background;
    scene.background = null;
    scene.overrideMaterial = this.normalMaterial;
    renderer.setRenderTarget(this.normalTarget);
    renderer.setClearColor(0x8080ff, 1);
    renderer.clear();
    camera.layers.disable(DECAL_LAYER);
    ghosts?.forEach((g) => (g.visible = false));
    renderer.render(scene, camera);
    ghosts?.forEach((g) => (g.visible = true));
    camera.layers.enable(DECAL_LAYER);
    scene.overrideMaterial = null;
    scene.background = background;

    // 2b. where you are on screen, only when you're to be outlined
    u.uPlayerGlow.value = playerGlow;
    if (playerGlow > 0) {
      const layers = camera.layers.mask;
      camera.layers.set(PLAYER_LAYER);
      scene.background = null;
      scene.overrideMaterial = this.playerMaterial;
      renderer.setRenderTarget(this.playerTarget);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.render(scene, camera);
      scene.overrideMaterial = null;
      scene.background = background;
      camera.layers.mask = layers;
    }

    // 3. outlines + palette, still low res
    this.quad.material = this.postMaterial;
    renderer.setRenderTarget(this.finalTarget);
    renderer.render(this.quadScene, this.quadCamera);

    // 4. crisp upscale to the screen
    this.blitMaterial.uniforms.uOffset.value.set(subPixel.x / this.lowSize.x, subPixel.y / this.lowSize.y);
    this.quad.material = this.blitMaterial;
    renderer.setRenderTarget(null);
    renderer.render(this.quadScene, this.quadCamera);
  }
}
