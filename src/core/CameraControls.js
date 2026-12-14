// Lets the player orbit the camera:
//  - mouse: drag (any button) to rotate, wheel to zoom, double-click to reset
//  - touch: two fingers drag to rotate, pinch to zoom (one finger stays = steering swipe)
//  - keys handled in Input.js: Q / E quarter turns, C reset
export class CameraControls {
  /**
   * @param {HTMLElement} el surface receiving pointer events (the canvas)
   * @param {import('../world/CameraRig.js').CameraRig} rig
   * @param {{onChange?:()=>void}} [hooks]
   */
  constructor(el, rig, hooks = {}) {
    this.el = el;
    this.rig = rig;
    this.hooks = hooks;
    this.touches = new Map();
    this.drag = null;
    this.pinch = null;

    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => this.down(e));
    window.addEventListener('pointermove', (e) => this.move(e));
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.up(e));
    el.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    el.addEventListener('dblclick', () => this.reset());
  }

  /** Two or more fingers on the screen: steering swipes must ignore them. */
  get multiTouch() {
    return this.touches.size > 1 || !!this.pinch;
  }

  get dragging() {
    return !!this.drag || !!this.pinch;
  }

  reset() {
    this.rig.resetView();
    this.hooks.onChange?.();
  }

  down(e) {
    if (e.pointerType === 'mouse') {
      this.drag = { x: e.clientX, y: e.clientY, moved: 0 };
      this.el.setPointerCapture?.(e.pointerId);
      document.body.classList.add('cam-dragging');
      return;
    }
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.touches.size === 2) {
      const [a, b] = [...this.touches.values()];
      this.pinch = {
        cx: (a.x + b.x) / 2,
        cy: (a.y + b.y) / 2,
        dist: Math.hypot(a.x - b.x, a.y - b.y),
      };
    }
  }

  move(e) {
    if (e.pointerType === 'mouse') {
      if (!this.drag) return;
      const dx = e.clientX - this.drag.x;
      const dy = e.clientY - this.drag.y;
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
      this.drag.moved += Math.abs(dx) + Math.abs(dy);
      this.rig.rotate(-dx * 0.006, dy * 0.005);
      this.hooks.onChange?.();
      return;
    }
    if (!this.touches.has(e.pointerId)) return;
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.touches.size >= 2) {
      const [a, b] = [...this.touches.values()];
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      this.rig.rotate(-(cx - this.pinch.cx) * 0.008, (cy - this.pinch.cy) * 0.006);
      if (this.pinch.dist > 10 && dist > 10) this.rig.zoomBy(this.pinch.dist / dist);
      this.pinch = { cx, cy, dist };
      this.hooks.onChange?.();
    }
  }

  up(e) {
    if (e.pointerType === 'mouse') {
      this.drag = null;
      document.body.classList.remove('cam-dragging');
      return;
    }
    this.touches.delete(e.pointerId);
    if (this.touches.size < 2) this.pinch = null;
  }

  wheel(e) {
    e.preventDefault();
    const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    this.rig.zoomBy(Math.exp(delta * 0.0012));
    this.hooks.onChange?.();
  }
}
