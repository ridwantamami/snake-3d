// Global tuning values for SNAKE 3D. Everything gameplay/visual related lives here
// so balancing the game never requires digging through the systems.

export const GRID = 20;            // arena is GRID x GRID cells
export const CELL = 1;             // world units per cell

export const SPEED = {
  startInterval: 0.165,            // seconds per grid step at the start
  minInterval: 0.062,              // fastest possible step
  perFood: 0.0042,                 // interval decrease per apple eaten
  foodsPerLevel: 5,                // apples per "speed level" shown in HUD
};

export const SCORE = {
  apple: 10,
  golden: 50,
  goldenEvery: 5,                  // a golden fruit appears after every N apples
  goldenLifetime: 7,               // seconds (game time) before it vanishes
  appleGrowth: 1,
  goldenGrowth: 3,
};

export const SNAKE = {
  startLength: 4,
  radius: 0.34,                    // body radius in world units
  flatten: 0.86,                   // vertical squash of the body cross-section
  radialSegments: 18,
  samplesPerUnit: 6,               // body rings per world unit
  maxRings: 3200,
  neckLift: 0.26,                  // the head is carried a little above the floor
  wiggle: 0.075,                   // lateral slither amplitude
  wiggleFreq: 2.4,
  textureLength: 2.0,              // world units covered by one repeat of the skin texture
};

export const COLORS = {
  green: 0x4caf3c,
  greenDark: 0x2f7d32,
  lime: 0x9bd33f,
  yellow: 0xf5e36b,
  yellowDeep: 0xe2c84a,
  tongue: 0xe8414f,
  mouth: 0x8e2333,
  apple: 0xff3d4f,
  gold: 0xffc93c,
  sand: 0xf1e2b6,
  sandDark: 0xe6d29c,
  sky: 0xbfe3e8,
  grass: 0x86c45a,
};

export const STORAGE_KEYS = {
  highScore: 'snake3d.highScore',
  settings: 'snake3d.settings',
};

// Optional: drop a glTF model at this path to replace the procedural head
// (node named "head") and body segment (node named "body"/"segment").
export const MODEL_URL = 'assets/snake.glb';
