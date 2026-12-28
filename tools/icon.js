'use strict';
// Draws src/ui/icon.png: a mallet with a tick, on a 32x32 grid like the game's own icons. Run: node tools/icon.js
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const N = 32, UP = 16, TURN = -24 * Math.PI / 180, CX = 17, CY = 12.5;
const px = Array.from({ length: N * N }, () => null), at = (x, y) => x >= 0 && y >= 0 && x < N && y < N ? px[y * N + x] : null;
const near = (u, v, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((u - a[0]) * dx + (v - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(u - a[0] - t * dx, v - a[1] - t * dy); };
const tick = (u, v) => Math.min(near(u, v, [-4.2, .2], [-1.2, 3]), near(u, v, [-1.2, 3], [4.4, -3.2]));

for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const dx = x + .5 - CX, dy = y + .5 - CY, u = dx * Math.cos(TURN) + dy * Math.sin(TURN), v = -dx * Math.sin(TURN) + dy * Math.cos(TURN); let c = null;
  if (Math.abs(u) < 2.1 && v > 6 && v < 19) c = v < 8 ? '6b3d1c' : u < -.6 ? 'c98a4b' : '9a5f2c';
  if (Math.abs(u) < 12 && Math.abs(v) < 7) c = Math.abs(u) > 8.6 ? (v < -4.4 ? 'e8eef0' : v > 4 ? '6d7a80' : 'a9b6bb') : v < -4.6 ? 'eeb56c' : v > 4.4 ? '9a5f2c' : 'c98a4b';
  if (Math.abs(u) < 8.6 && Math.abs(v) < 7) { const t = tick(u, v); if (t < 1.35) c = '5ce685'; else if (t < 2.5) c = '14402a'; }
  px[y * N + x] = c;
}
const edge = []; // a dark outline keeps it readable on light and dark bars
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!at(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => at(x + a, y + b))) edge.push(y * N + x);
for (const i of edge) px[i] = '17110c';
for (const [x, y] of [[2, 25], [3, 24], [4, 23], [8, 28], [8, 27], [8, 26], [1, 20], [2, 20]]) if (!at(x, y)) px[y * N + x] = 'ffd447'; // the bonk

const S = N * UP, raw = Buffer.alloc((S * 4 + 1) * S);
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const c = px[(y / UP | 0) * N + (x / UP | 0)]; if (c) { const o = y * (S * 4 + 1) + 1 + x * 4; raw.writeUInt32BE(parseInt(c + 'ff', 16), o); } }
const crc = b => zlib.crc32(b), chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), n = Buffer.alloc(4), e = Buffer.alloc(4); n.writeUInt32BE(d.length); e.writeUInt32BE(crc(b)); return Buffer.concat([n, b, e]); };
const head = Buffer.alloc(13); head.writeUInt32BE(S, 0); head.writeUInt32BE(S, 4); head.set([8, 6, 0, 0, 0], 8);
fs.writeFileSync(process.argv[2] || path.join(__dirname, '../src/ui/icon.png'), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
