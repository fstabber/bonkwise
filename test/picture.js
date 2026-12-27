'use strict';
// Loads a test picture (8-bit RGB PNG, no interlacing) and optionally resizes it, without any packages.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { image } = require('../src/core/reader.js');

function load(name) {
  const b = fs.readFileSync(path.join(__dirname, 'fixtures', name + '.png')), parts = []; let w, h;
  for (let p = 8; p < b.length;) { const n = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8); if (t === 'IHDR') { w = b.readUInt32BE(p + 8); h = b.readUInt32BE(p + 12); if (b[p + 16] !== 8 || b[p + 17] !== 2) throw new Error('need 8-bit RGB'); } if (t === 'IDAT') parts.push(b.subarray(p + 8, p + 8 + n)); p += 12 + n; }
  const raw = zlib.inflateSync(Buffer.concat(parts)), row = w * 3, d = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) for (let x = 0, f = raw[y * (row + 1)]; x < row; x++) {
    const o = y * row + x, l = x > 2 ? d[o - 3] : 0, u = y ? d[o - row] : 0, c = x > 2 && y ? d[o - row - 3] : 0; let v = 0;
    if (f === 1) v = l; else if (f === 2) v = u; else if (f === 3) v = (l + u) >> 1; else if (f === 4) { const q = l + u - c, a = Math.abs(q - l), e = Math.abs(q - u), g = Math.abs(q - c); v = a <= e && a <= g ? l : e <= g ? u : c; }
    d[o] = raw[y * (row + 1) + 1 + x] + v;
  }
  return image(w, h, d);
}
/** Area average when shrinking, smooth when growing: close to how a scaled screen looks. */
function resize(im, W) {
  if (W === im.w) return im;
  const { w, h } = im, H = Math.round(h * W / w);
  const taps = (from, to) => Array.from({ length: to }, (_, x) => { const k = from / to, r = Math.max(1, k), c = (x + .5) * k - .5, out = []; let t = 0; for (let q = Math.ceil(c - r); q <= c + r; q++) { const g = 1 - Math.abs(q - c) / r; if (g > 0) { out.push([Math.min(from - 1, Math.max(0, q)), g]); t += g; } } for (const o of out) o[1] /= t; return out; });
  const mid = new Float32Array(W * h * 3), d = Buffer.alloc(W * H * 3), tx = taps(w, W), row = new Float32Array(W * 3);
  for (let y = 0; y < h; y++) for (let x = 0, o = y * W * 3; x < W; x++, o += 3) for (const [q, g] of tx[x]) { const i = 3 * (y * w + q); mid[o] += g * im.d[i]; mid[o + 1] += g * im.d[i + 1]; mid[o + 2] += g * im.d[i + 2]; }
  taps(h, H).forEach((t, y) => { row.fill(0); for (const [q, g] of t) for (let x = 0, i = q * W * 3; x < row.length; x++, i++) row[x] += g * mid[i]; for (let x = 0; x < row.length; x++) d[y * W * 3 + x] = row[x] + .5; });
  return image(W, H, d);
}
module.exports = { load, resize };
