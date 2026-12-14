// Keyboard (WASD / arrows + shortcuts), swipe gestures and an on-screen D-pad.
// Inputs are forwarded immediately as semantic actions so turns feel instant.

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

export class Input {
  /**
   * @param {{onDir:(d:string)=>void, onPause:()=>void, onConfirm:()=>void, onRestart:()=>void, onMusic:()=>void,
   *   onCamTurn?:(dir:number)=>void, onCamReset?:()=>void, isMultiTouch?:()=>boolean}} handlers
   */
  constructor(handlers, touchSurface, dpad) {
    this.h = handlers;
    window.addEventListener('keydown', (e) => this.onKey(e));

    // Swipe on the game canvas.
    let sx = 0, sy = 0, tracking = false;
    touchSurface.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      tracking = true;
      sx = e.clientX;
      sy = e.clientY;
    });
    touchSurface.addEventListener('pointermove', (e) => {
      if (!tracking) return;
      if (this.h.isMultiTouch?.()) {
        // Two fingers = camera gesture, never steering.
        tracking = false;
        return;
      }
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.hypot(dx, dy) > 28) {
        this.h.onDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
        sx = e.clientX;
        sy = e.clientY;
      }
    });
    const end = () => (tracking = false);
    touchSurface.addEventListener('pointerup', end);
    touchSurface.addEventListener('pointercancel', end);

    // D-pad buttons.
    dpad?.querySelectorAll('[data-dir]').forEach((b) => {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.h.onDir(b.dataset.dir);
        b.classList.add('pressed');
      });
      const up = () => b.classList.remove('pressed');
      b.addEventListener('pointerup', up);
      b.addEventListener('pointerleave', up);
    });
  }

  onKey(e) {
    if (e.target instanceof HTMLInputElement) return;
    const dir = KEYMAP[e.code];
    if (dir) {
      e.preventDefault();
      if (!e.repeat) this.h.onDir(dir);
      return;
    }
    switch (e.code) {
      case 'Space':
      case 'KeyP':
      case 'Escape':
        e.preventDefault();
        if (!e.repeat) this.h.onPause();
        break;
      case 'Enter':
        e.preventDefault();
        if (!e.repeat) this.h.onConfirm();
        break;
      case 'KeyR':
        if (!e.repeat) this.h.onRestart();
        break;
      case 'KeyM':
        if (!e.repeat) this.h.onMusic();
        break;
      case 'KeyQ':
        this.h.onCamTurn?.(-1);
        break;
      case 'KeyE':
        this.h.onCamTurn?.(1);
        break;
      case 'KeyC':
        if (!e.repeat) this.h.onCamReset?.();
        break;
      default:
    }
  }
}
