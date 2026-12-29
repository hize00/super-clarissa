export const ZONE_WIDTH = 300;
export const WORLD_END = 3300;
export const TOWER_POSITION = 3165;

export const GROUND_SEGMENTS = [
  [-300, 660],
  [700, 1560],
  [1600, 2740],
  [2930, 3700],
];

export const BLOCK_POSITIONS = [
  190, 177, 190, 170, 170, 190, 190, 170, 205, 300,
].map((offset, index) => index * ZONE_WIDTH + offset);

export const GATE_POSITIONS = [...Array(9)]
  .map((_, index) => index * ZONE_WIDTH + 285)
  .concat(3070);

export const PLATFORM_POSITIONS = [
  [95, -34, 36],
  [640, -36, 30],
  [985, -34, 40],
  [1640, -34, 36],
  [2150, -34, 36],
  [2490, -36, 40],
];

export const SPRINGS: Array<{ x: number; w: number; y: number; b: number }> = [
  { x: 450, w: 72, y: -15, b: 0 },
  { x: 1862, w: 60, y: -16, b: 0 },
];
