/* Aurora Courier — the world of Mirelle Bay.
   A deterministic heightfield: a lantern-lit valley between two ridges,
   a winding river, patchwork fields, a small harbour town on the west
   coast and the courier strip at the far end. Everything is generated
   from maths, so the game ships with no image or audio assets. */
"use strict";
window.AC = window.AC || {};

AC.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
AC.lerp = (a, b, t) => a + (b - a) * t;
AC.smooth = (a, b, v) => {
  const t = AC.clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/* Deterministic 2D hash -> [0,1), for fields, trees and houses. */
AC.hash2 = (x, z) => {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

AC.RUNWAY = { x: 0, z0: 5050, z1: 5850, halfWidth: 26 };
AC.SEA_LEVEL = 0;

/* The river meanders down the valley floor. */
AC.riverX = (z) => 210 * Math.sin(z / 1050) + 90 * Math.sin(z / 430 + 1.7);

/* Terrain height in metres at world (x east, z north). */
AC.terrainHeight = function (x, z) {
  // Rolling valley floor.
  let h = 26
    + 16 * Math.sin(x / 620 + 1.3) * Math.cos(z / 780)
    + 11 * Math.sin(z / 340 + x / 900)
    + 6 * Math.sin(x / 150) * Math.sin(z / 190);
  // East and west ridges climb away from the valley.
  const ridgeE = AC.smooth(650, 2100, x);
  const ridgeW = AC.smooth(-750, -2200, x);
  h += ridgeE * ridgeE * (330 + 90 * Math.sin(z / 700 + 2.0));
  h += ridgeW * ridgeW * (300 + 80 * Math.cos(z / 820));
  // Far north wall behind the strip, and gentle hills to the south.
  h += AC.smooth(6400, 8600, z) * 260;
  h += AC.smooth(-2600, -5200, z) * 120;
  // The coast falls away to the sea in the west.
  const coast = AC.smooth(-980, -1650, x);
  h = AC.lerp(h, -26, coast);
  // Carve the river channel.
  const rd = Math.abs(x - AC.riverX(z));
  if (rd < 95 && x > -980) h = AC.lerp(3.5, h, AC.smooth(26, 95, rd));
  // Flatten the courier strip and its apron.
  const rw = AC.RUNWAY;
  const inX = AC.smooth(rw.halfWidth + 130, rw.halfWidth + 18, Math.abs(x - rw.x));
  const inZ = AC.smooth(rw.z0 - 260, rw.z0 - 30, z) * AC.smooth(rw.z1 + 300, rw.z1 + 40, z);
  h = AC.lerp(h, 24, Math.min(inX, inZ));
  // Flatten the harbour town bench.
  const td = Math.hypot(x + 620, z - 2750);
  h = AC.lerp(h, 15, AC.smooth(430, 190, td));
  return h;
};

/* Colour of a terrain cell, by height, slope and biome. Returns [r,g,b]. */
AC.terrainColor = function (x, z, h, slope) {
  const n = AC.hash2(Math.floor(x / 70), Math.floor(z / 70));
  let c;
  if (h < 1.2) {                       // sea / river water
    const shimmer = 0.5 + 0.5 * Math.sin(x / 90 + z / 140);
    c = [26 + 14 * shimmer, 92 + 26 * shimmer, 128 + 30 * shimmer];
  } else if (h < 6) {                  // wet sand and shore
    c = [196, 172, 120];
  } else if (h > 300) {                // snow caps
    const t = AC.smooth(300, 390, h);
    c = [AC.lerp(112, 238, t), AC.lerp(112, 242, t), AC.lerp(118, 248, t)];
  } else if (slope > 0.62) {           // bare rock
    const v = 96 + n * 34;
    c = [v, v * 0.96, v * 1.04];
  } else if (h > 150) {                // high moor and pine forest
    c = n > 0.45 ? [44, 92, 58] : [58, 104, 62];
  } else {
    // Valley floor: patchwork fields near the river, meadow beyond.
    const rd = Math.abs(x - AC.riverX(z));
    if (rd < 520) {
      const field = AC.hash2(Math.floor(x / 260), Math.floor(z / 260));
      const palette = [
        [116, 168, 74], [142, 184, 82], [196, 178, 92],
        [96, 152, 70], [168, 196, 96], [128, 172, 88],
      ];
      c = palette[Math.floor(field * palette.length) % palette.length];
    } else {
      c = n > 0.5 ? [74, 138, 72] : [64, 126, 68];
    }
  }
  // Gentle per-cell variation so the mesh never looks flat-shaded-flat.
  const v = 0.94 + n * 0.12;
  return [c[0] * v, c[1] * v, c[2] * v];
};

/* The eight lantern rings of the evening run, south to north. */
AC.RINGS = [
  { x: 0,    y: 175, z: -420,  r: 46 },
  { x: -260, y: 215, z: 520,   r: 46 },
  { x: 300,  y: 255, z: 1420,  r: 44 },
  { x: -120, y: 310, z: 2280,  r: 44 },
  { x: 420,  y: 350, z: 3120,  r: 42 },
  { x: 60,   y: 300, z: 3920,  r: 42 },
  { x: -300, y: 235, z: 4520,  r: 40 },
  { x: 0,    y: 165, z: 4920,  r: 40 },
];

/* Harbour town houses (deterministic), wind turbines and the lighthouse. */
AC.buildTown = function () {
  const houses = [];
  for (let i = 0; i < 90; i++) {
    const a = AC.hash2(i, 7) * Math.PI * 2;
    const d = 40 + AC.hash2(i, 13) * 300;
    const x = -620 + Math.cos(a) * d * 1.25;
    const z = 2750 + Math.sin(a) * d;
    if (Math.abs(x - AC.riverX(z)) < 60) continue;
    houses.push({
      x, z, w: 16 + AC.hash2(i, 21) * 14, d: 14 + AC.hash2(i, 31) * 12,
      h: 9 + AC.hash2(i, 41) * 15,
      tone: AC.hash2(i, 51),
    });
  }
  return houses;
};
AC.TURBINES = [
  { x: 1180, z: 900 }, { x: 1320, z: 1750 }, { x: 1240, z: 2650 },
  { x: -1250, z: 1500 }, { x: -1380, z: 3400 }, { x: 1420, z: 3600 },
];
AC.LIGHTHOUSE = { x: -1120, z: 2750 };

/* Storm cells that drift over the valley: turbulence, not death. */
AC.STORMS = [
  { x: 780, y: 360, z: 2200, r: 300 },
  { x: -480, y: 380, z: 3500, r: 340 },
  { x: 260, y: 300, z: 4300, r: 260 },
];

/* Clouds: soft billboards scattered over the whole bay. */
AC.buildClouds = function () {
  const clouds = [];
  for (let i = 0; i < 84; i++) {
    clouds.push({
      x: -2600 + AC.hash2(i, 101) * 5200,
      y: 500 + AC.hash2(i, 103) * 280,
      z: -2600 + AC.hash2(i, 107) * 9800,
      s: 95 + AC.hash2(i, 109) * 175,
      tone: AC.hash2(i, 113),
    });
  }
  return clouds;
};
