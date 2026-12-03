import * as THREE from "three";

const _right = new THREE.Vector3();
const _up = new THREE.Vector3();

/**
 * Isometric follow camera.
 *
 * Pitch is 30 degrees with a 45-degree yaw, so lines along the ground run at the
 * 2:1 angle classic pixel art uses. Each frame the camera is snapped to whole
 * low-res pixels, which stops edges from "crawling" as it moves; the leftover
 * fraction is handed to the renderer so the final image can still glide smoothly.
 */
export class IsoCamera {
  readonly camera: THREE.OrthographicCamera;
  /** Smoothed point the camera looks at. */
  readonly focus = new THREE.Vector3();
  /** Leftover offset in low-res pixels after snapping. */
  readonly subPixel = new THREE.Vector2();
  /** World units visible from top to bottom of the screen. */
  zoom = 34;
  /** Higher = snappier follow. */
  followSharpness = 6;

  private readonly direction = new THREE.Vector3();
  /** Far enough back that the tallest towers never poke through the camera. */
  private readonly distance = 320;

  constructor(yawDeg = 45, pitchDeg = 30) {
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 900);
    const yaw = THREE.MathUtils.degToRad(yawDeg);
    const pitch = THREE.MathUtils.degToRad(pitchDeg);
    this.direction.set(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw));
    this.camera.position.copy(this.direction).multiplyScalar(this.distance);
    this.camera.lookAt(0, 0, 0);
  }

  /** Square pixels: the frustum matches the low-res aspect ratio exactly. */
  setFrustum(lowSize: THREE.Vector2): void {
    const halfH = this.zoom / 2;
    const halfW = halfH * (lowSize.x / lowSize.y);
    const cam = this.camera;
    cam.left = -halfW;
    cam.right = halfW;
    cam.top = halfH;
    cam.bottom = -halfH;
    cam.updateProjectionMatrix();
  }

  update(target: THREE.Vector3 | null, dt: number, lowSize: THREE.Vector2, smooth: boolean): void {
    if (target) {
      // frame-rate independent exponential follow
      const t = 1 - Math.exp(-this.followSharpness * dt);
      this.focus.lerp(target, t);
    }
    this.setFrustum(lowSize);

    // snap the focus to the low-res pixel grid in the camera's own plane
    const worldPerPixel = this.zoom / lowSize.y;
    _right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    _up.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
    const px = this.focus.dot(_right) / worldPerPixel;
    const py = this.focus.dot(_up) / worldPerPixel;
    const sx = Math.round(px);
    const sy = Math.round(py);

    this.camera.position
      .copy(this.focus)
      .addScaledVector(_right, (sx - px) * worldPerPixel)
      .addScaledVector(_up, (sy - py) * worldPerPixel)
      .addScaledVector(this.direction, this.distance);
    this.camera.updateMatrixWorld();

    if (smooth) this.subPixel.set(px - sx, py - sy);
    else this.subPixel.set(0, 0);
  }
}
