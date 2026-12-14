import { Game } from './Game.js';

function boot() {
  const container = document.getElementById('game');
  try {
    const game = new Game(container);
    window.__snake3d = game; // handy for debugging and automated play tests
  } catch (err) {
    console.error(err);
    const el = document.getElementById('fatal');
    if (el) {
      el.hidden = false;
      el.querySelector('p').textContent = 'WebGL tidak tersedia atau gagal dimulai: ' + (err && err.message ? err.message : err);
    }
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
