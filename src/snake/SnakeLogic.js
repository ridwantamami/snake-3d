// Pure grid logic for the snake: no rendering here. The renderer reads
// `cells`, `tailFrom` and the step progress to interpolate smoothly.

export const DIRS = {
  up: { x: 0, z: -1 },
  down: { x: 0, z: 1 },
  left: { x: -1, z: 0 },
  right: { x: 1, z: 0 },
};

const sameDir = (a, b) => a.x === b.x && a.z === b.z;
const opposite = (a, b) => a.x === -b.x && a.z === -b.z;

export class SnakeLogic {
  constructor(gridSize) {
    this.grid = gridSize;
    this.reset();
  }

  reset(length = 4) {
    const mid = Math.floor(this.grid / 2);
    const startX = mid - 3;
    this.cells = [];
    for (let i = 0; i < length; i++) this.cells.push({ x: startX - i, z: mid });
    this.dir = { ...DIRS.right };
    this.queue = [];
    this.pendingGrowth = 0;
    this.prevHead = { ...this.cells[0] };
    this.tailFrom = { ...this.cells[this.cells.length - 1] };
    this.steps = 0;
  }

  get head() {
    return this.cells[0];
  }

  /** Queue a direction change. Returns true if accepted. */
  turn(dirName) {
    const d = DIRS[dirName];
    if (!d) return false;
    const last = this.queue.length ? this.queue[this.queue.length - 1] : this.dir;
    if (sameDir(d, last) || opposite(d, last)) return false;
    if (this.queue.length >= 3) this.queue.shift();
    this.queue.push(d);
    return true;
  }

  /** The direction the snake will take on its next step (used by the head's look-ahead). */
  nextDir() {
    return this.queue.length ? this.queue[0] : this.dir;
  }

  grow(n) {
    this.pendingGrowth += n;
  }

  occupies(x, z, ignoreTail = false) {
    const n = ignoreTail ? this.cells.length - 1 : this.cells.length;
    for (let i = 0; i < n; i++) {
      const c = this.cells[i];
      if (c.x === x && c.z === z) return true;
    }
    return false;
  }

  /** Would moving in direction d kill the snake right now? */
  isDeadly(d) {
    const nx = this.head.x + d.x;
    const nz = this.head.z + d.z;
    if (nx < 0 || nz < 0 || nx >= this.grid || nz >= this.grid) return true;
    return this.occupies(nx, nz, this.pendingGrowth === 0);
  }

  /**
   * Advance one grid step.
   * @returns {{dead: boolean, reason?: string, head: {x:number,z:number}}}
   */
  step() {
    while (this.queue.length) {
      const d = this.queue.shift();
      if (!opposite(d, this.dir) && !sameDir(d, this.dir)) {
        this.dir = d;
        break;
      }
    }
    const nx = this.head.x + this.dir.x;
    const nz = this.head.z + this.dir.z;
    if (nx < 0 || nz < 0 || nx >= this.grid || nz >= this.grid) {
      return { dead: true, reason: 'wall', head: { x: nx, z: nz } };
    }
    const growing = this.pendingGrowth > 0;
    if (this.occupies(nx, nz, !growing)) {
      return { dead: true, reason: 'self', head: { x: nx, z: nz } };
    }

    this.prevHead = { ...this.head };
    this.tailFrom = { ...this.cells[this.cells.length - 1] };
    this.cells.unshift({ x: nx, z: nz });
    if (growing) {
      this.pendingGrowth--;
    } else {
      this.cells.pop();
    }
    this.steps++;
    return { dead: false, head: this.cells[0], grew: growing };
  }

  /** Cheap autopilot used for the animated menu background (attract mode). */
  autopilot(target) {
    const options = Object.keys(DIRS).filter((k) => {
      const d = DIRS[k];
      return !opposite(d, this.dir) && !this.isDeadly(d);
    });
    if (!options.length) return;
    let best = null;
    let bestScore = -Infinity;
    for (const k of options) {
      const d = DIRS[k];
      const nx = this.head.x + d.x;
      const nz = this.head.z + d.z;
      const space = this.floodSize(nx, nz, this.cells.length + 4);
      const dist = target ? Math.abs(target.x - nx) + Math.abs(target.z - nz) : 0;
      const s = (space >= this.cells.length + 2 ? 1000 : space * 10) - dist * 3 + Math.random();
      if (s > bestScore) {
        bestScore = s;
        best = k;
      }
    }
    if (best && !sameDir(DIRS[best], this.dir)) {
      this.queue.length = 0;
      this.turn(best);
    }
  }

  floodSize(sx, sz, limit) {
    const seen = new Set();
    const blocked = new Set(this.cells.slice(0, -1).map((c) => c.x + ',' + c.z));
    const stack = [[sx, sz]];
    while (stack.length && seen.size < limit) {
      const [x, z] = stack.pop();
      const key = x + ',' + z;
      if (x < 0 || z < 0 || x >= this.grid || z >= this.grid) continue;
      if (seen.has(key) || blocked.has(key)) continue;
      seen.add(key);
      stack.push([x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]);
    }
    return seen.size;
  }
}
