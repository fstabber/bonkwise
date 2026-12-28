// Draws static/icon.png: a mallet with a tick, on a 32x32 grid like the game's own icons. Run: node tools/icon.ts
import fs from 'node:fs';
import path from 'node:path';

import { png } from './png.ts';

const N = 32; // cells
const UP = 16; // pixels in a cell
const TURN = (-24 * Math.PI) / 180;
const [CX, CY] = [17, 12.5];
/** Like "5ce685". */
type Colour = string;
type Point = readonly [number, number];

/** Distance from a point to a line between two others. */
function near([u, v]: Point, [ax, ay]: Point, [bx, by]: Point) {
  const [dx, dy] = [bx - ax, by - ay];
  const t = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(u - ax - t * dx, v - ay - t * dy);
}
const toTick = (p: Point) =>
  Math.min(near(p, [-4.2, 0.2], [-1.2, 3]), near(p, [-1.2, 3], [4.4, -3.2]));

/** The mallet, standing upright around 0, 0. */
function colourOf(u: number, v: number): Colour | null {
  if (Math.abs(u) < 12 && Math.abs(v) < 7) {
    if (Math.abs(u) > 8.6) {
      if (v < -4.4) return 'e8eef0';
      return v > 4 ? '6d7a80' : 'a9b6bb';
    }
    const tick = toTick([u, v]);
    if (tick < 1.35) return '5ce685';
    if (tick < 2.5) return '14402a';
    if (v < -4.6) return 'eeb56c';
    return v > 4.4 ? '9a5f2c' : 'c98a4b';
  }
  if (Math.abs(u) < 2.1 && v > 6 && v < 19) {
    if (v < 8) return '6b3d1c';
    return u < -0.6 ? 'c98a4b' : '9a5f2c';
  }
  return null;
}

const cells = new Map<string, Colour>();
const key = (x: number, y: number) => `${x},${y}`;
for (let y = 0; y < N; y++)
  for (let x = 0; x < N; x++) {
    const [dx, dy] = [x + 0.5 - CX, y + 0.5 - CY];
    const [cos, sin] = [Math.cos(TURN), Math.sin(TURN)];
    const c = colourOf(dx * cos + dy * sin, -dx * sin + dy * cos);
    if (c) cells.set(key(x, y), c);
  }
// a dark outline keeps it readable on light and dark bars
const inside = new Set(cells.keys());
for (let y = 0; y < N; y++)
  for (let x = 0; x < N; x++) {
    const beside = [key(x + 1, y), key(x - 1, y), key(x, y + 1), key(x, y - 1)];
    if (!inside.has(key(x, y)) && beside.some((k) => inside.has(k))) cells.set(key(x, y), '17110c');
  }
// the bonk
for (const at of ['2,25', '3,24', '4,23', '8,28', '8,27', '8,26', '1,20', '2,20'])
  if (!cells.has(at)) cells.set(at, 'ffd447');

const SIZE = N * UP;
const pixels = Buffer.alloc(SIZE * SIZE * 4);
for (let y = 0; y < SIZE; y++)
  for (let x = 0; x < SIZE; x++) {
    const c = cells.get(key(Math.trunc(x / UP), Math.trunc(y / UP)));
    if (c) pixels.writeUInt32BE(parseInt(`${c}ff`, 16), 4 * (y * SIZE + x));
  }
const file = process.argv[2] ?? path.join(import.meta.dirname, '../static/icon.png');
fs.writeFileSync(file, png(SIZE, SIZE, 4, pixels));
