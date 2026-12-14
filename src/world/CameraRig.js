// Follow camera that the player can orbit: drag to rotate around the snake,
// scroll / pinch to zoom, Q/E to turn 90 degrees, C to reset. It glides toward
// the snake with damped smoothing, frames the arena on any aspect ratio and
// supports screen shake. In the menu it slowly orbits the arena by itself.
import * as THREE from 'three';
import { GRID, CELL } from '../config.js';
import { damp, clamp, lerpAngle } from '../utils/math.js';

const DEFAULT_PITCH = Math.atan2(0.8, 0.6); // ~53 degrees above the floor
const MIN_PITCH = THREE.MathUtils.degToRad(22);
const MAX_PITCH = THREE.MathUtils.degToRad(86);
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 1.7;
const QUARTER = Math.PI / 2;

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.target = new THREE.Vector3();
    this.current = new THREE.Vector3();
    this.shakeAmt = 0;
    this.kick = 0;
    this.mode = 'menu';
    this.distance = 1;
    this.zoom = 1.12;
    this.followStrength = 0.55;

    // Player controlled view (kept between games).
    this.userYaw = 0;
    this.userPitch = DEFAULT_PITCH;
    this.userZoom = 1;
    // Menu showcase orbit.
    this.menuYaw = 0.6;
    this.lastInteract = -10;
    this.clock = 0;
    // Smoothed values actually used for the camera.
    this.yaw = this.menuYaw;
    this.pitch = THREE.MathUtils.degToRad(50);

    this._offset = new THREE.Vector3();
    this.resize();
  }

  resize() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera.aspect = aspect;
    // Narrow screens need more distance so the arena width still fits.
    this.portrait = aspect < 1;
    this.distance = this.portrait ? clamp(1 / Math.pow(aspect, 0.6), 1, 1.8) : 1;
    this.followStrength = this.portrait ? 1 : 0.55;
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------- user control
  get inPlay() {
    return this.mode === 'play' || this.mode === 'dead';
  }

  /** Drag rotation in radians. */
  rotate(dYaw, dPitch) {
    this.lastInteract = this.clock;
    if (this.inPlay) {
      this.userYaw += dYaw;
      this.userPitch = clamp(this.userPitch + dPitch, MIN_PITCH, MAX_PITCH);
    } else {
      this.menuYaw += dYaw;
      this.userPitch = clamp(this.userPitch + dPitch, MIN_PITCH, MAX_PITCH);
    }
  }

  /** Turn by whole quarter turns, snapping to the grid axes. */
  turnQuarter(dir) {
    this.lastInteract = this.clock;
    if (this.inPlay) this.userYaw = Math.round(this.userYaw / QUARTER) * QUARTER + dir * QUARTER;
    else this.menuYaw += dir * QUARTER;
  }

  zoomBy(factor) {
    this.lastInteract = this.clock;
    this.userZoom = clamp(this.userZoom * factor, MIN_ZOOM, MAX_ZOOM);
  }

  resetView() {
    this.lastInteract = this.clock;
    // Return to the nearest full turn so the camera doesn't spin around wildly.
    this.userYaw = Math.round(this.userYaw / (Math.PI * 2)) * Math.PI * 2;
    this.userPitch = DEFAULT_PITCH;
    this.userZoom = 1;
  }

  /** True when the view differs from the default. */
  get isCustom() {
    const yawOff = Math.abs(((this.userYaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
    return (
      Math.min(yawOff, Math.PI * 2 - yawOff) > 0.02 ||
      Math.abs(this.userPitch - DEFAULT_PITCH) > 0.02 ||
      Math.abs(this.userZoom - 1) > 0.02
    );
  }

  /**
   * Which quarter turn the camera currently faces (0..3). Used to keep the
   * controls relative to the screen: "up" always moves away from the camera.
   */
  get quarter() {
    const q = Math.round(this.yaw / QUARTER) % 4;
    return (q + 4) % 4;
  }

  /** Compass heading for the HUD needle (radians). */
  get heading() {
    return this.yaw;
  }

  // -------------------------------------------------------------- effects
  shake(amount) {
    this.shakeAmt = Math.max(this.shakeAmt, amount);
  }

  punch(amount = 1) {
    this.kick = Math.max(this.kick, amount);
  }

  setMode(mode) {
    if (mode === 'play' && this.mode === 'menu') {
      // Spin the shortest way from the showcase orbit into the player's view.
      const d = Math.round((this.yaw - this.userYaw) / (Math.PI * 2));
      this.userYaw += d * Math.PI * 2;
    }
    if (mode === 'menu' && this.mode !== 'menu') this.menuYaw = this.yaw;
    this.mode = mode;
  }

  snapTo(pos) {
    this.current.copy(pos);
    this.target.copy(pos);
  }

  update(dt, headPos, time) {
    this.clock += dt;
    if (this.override) {
      // Debug/test hook: { pos: Vector3-like, look: Vector3-like }
      this.camera.position.set(this.override.pos.x, this.override.pos.y, this.override.pos.z);
      this.camera.lookAt(this.override.look.x, this.override.look.y, this.override.look.z);
      return;
    }
    const half = (GRID * CELL) / 2;
    if (this.mode === 'play' && headPos) {
      const k = this.followStrength;
      this.target.set(
        clamp(headPos.x * k, -half * 0.75, half * 0.75),
        0,
        clamp(headPos.z * k, -half * 0.75, half * 0.75),
      );
    } else if (this.mode !== 'dead') {
      this.target.set(0, 0, 0);
    }
    this.current.lerp(this.target, damp(this.inPlay ? 3.2 : 1.5, dt));

    // Menu: auto orbit unless the player has just been dragging.
    if (!this.inPlay && this.clock - this.lastInteract > 3) this.menuYaw += dt * 0.12;
    const yawGoal = this.inPlay ? this.userYaw : this.menuYaw;
    const pitchGoal = this.inPlay ? this.userPitch : Math.min(this.userPitch, THREE.MathUtils.degToRad(50));
    this.yaw = lerpAngle(this.yaw, yawGoal, damp(10, dt));
    this.pitch += (pitchGoal - this.pitch) * damp(10, dt);

    const zoomGoal = (this.inPlay ? 0.7 : 1.12) * this.userZoom;
    this.zoom += (zoomGoal - this.zoom) * damp(6, dt);

    const dist = 22 * this.distance * this.zoom;
    const flat = Math.cos(this.pitch) * dist;
    const off = this._offset.set(Math.sin(this.yaw) * flat, Math.sin(this.pitch) * dist, Math.cos(this.yaw) * flat);

    this.kick = Math.max(0, this.kick - dt * 4);
    const kickScale = 1 - this.kick * 0.035;
    this.camera.position.copy(this.current).addScaledVector(off, kickScale);
    // Never dip below the floor/walls when looking from a low angle.
    this.camera.position.y = Math.max(this.camera.position.y, 1.2);

    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.8);
    const s = this.shakeAmt * this.shakeAmt * 0.6;
    if (s > 0) {
      this.camera.position.x += (Math.sin(time * 71) + Math.sin(time * 37)) * s;
      this.camera.position.y += Math.sin(time * 53) * s;
      this.camera.position.z += (Math.cos(time * 67) + Math.sin(time * 29)) * s;
    }
    // Look slightly past the snake (rotated with the camera) to frame what's ahead.
    const lookAhead = this.mode === 'play' ? (this.portrait ? 1.6 : -0.8) : 0;
    this.camera.lookAt(
      this.current.x + Math.sin(this.yaw) * lookAhead,
      0,
      this.current.z + Math.cos(this.yaw) * lookAhead,
    );
  }
}
