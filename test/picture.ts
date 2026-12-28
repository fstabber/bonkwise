// Loads a test picture (8-bit RGB PNG, no interlacing) and optionally resizes it, without any packages.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

import { image } from '../src/core/picture.ts';
import type { Picture } from '../src/core/picture.ts';
import { byteAt } from '../src/core/util.ts';

/** PNG's guess for a byte: whichever neighbour is closest to left + up - corner. */
function paeth(left: number, up: number, corner: number) {
  const guess = left + up - corner;
  const [a, b, c] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)];
  if (a <= b && a <= c) return left;
  return b <= c ? up : corner;
}

export function load(name: string): Picture {
  const b = fs.readFileSync(path.join(import.meta.dirname, 'fixtures', `${name}.png`));
  const parts: Buffer[] = [];
  let [w, h] = [0, 0];
  for (let p = 8; p < b.length;) {
    const length = b.readUInt32BE(p);
    const type = b.toString('latin1', p + 4, p + 8);
    if (type === 'IHDR') {
      [w, h] = [b.readUInt32BE(p + 8), b.readUInt32BE(p + 12)];
      if (b[p + 16] !== 8 || b[p + 17] !== 2) throw new Error('need 8-bit RGB');
    }
    if (type === 'IDAT') parts.push(b.subarray(p + 8, p + 8 + length));
    p += 12 + length;
  }
  const lines = zlib.inflateSync(Buffer.concat(parts));
  const row = w * 3;
  const d = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    const filter = lines[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const o = y * row + x;
      const left = x > 2 ? byteAt(d, o - 3) : 0;
      const up = y ? byteAt(d, o - row) : 0;
      const corner = x > 2 && y ? byteAt(d, o - row - 3) : 0;
      let guess = 0;
      if (filter === 1) guess = left;
      else if (filter === 2) guess = up;
      else if (filter === 3) guess = (left + up) >> 1;
      else if (filter === 4) guess = paeth(left, up, corner);
      d[o] = byteAt(lines, y * (row + 1) + 1 + x) + guess;
    }
  }
  return image(w, h, d);
}

/** Which old pixels each new pixel is made of, and how much of each. */
function shares(from: number, to: number): (readonly [pixel: number, share: number])[][] {
  const scale = from / to;
  const reach = Math.max(1, scale);
  return Array.from({ length: to }, (_, x) => {
    const centre = (x + 0.5) * scale - 0.5;
    const parts: [number, number][] = [];
    for (let q = Math.ceil(centre - reach); q <= centre + reach; q++) {
      const share = 1 - Math.abs(q - centre) / reach;
      if (share > 0) parts.push([Math.min(from - 1, Math.max(0, q)), share]);
    }
    const total = parts.reduce((t, [, share]) => t + share, 0);
    return parts.map(([q, share]) => [q, share / total]);
  });
}
/** Area average when shrinking, smooth when growing: close to how a scaled screen looks. */
export function resize(im: Picture, width: number): Picture {
  if (width === im.w) return im;
  const height = Math.round((im.h * width) / im.w);
  const middle = new Float32Array(width * im.h * 3);
  const columns = shares(im.w, width);
  for (let y = 0; y < im.h; y++)
    for (const [x, parts] of columns.entries()) {
      let [r, g, b] = [0, 0, 0];
      for (const [q, share] of parts) {
        const i = 3 * (y * im.w + q);
        r += share * byteAt(im.d, i);
        g += share * byteAt(im.d, i + 1);
        b += share * byteAt(im.d, i + 2);
      }
      middle.set([r, g, b], 3 * (y * width + x));
    }
  const d = Buffer.alloc(width * height * 3);
  const line = new Float32Array(width * 3);
  for (const [y, parts] of shares(im.h, height).entries()) {
    line.fill(0);
    for (const [q, share] of parts)
      for (let x = 0; x < line.length; x++)
        line[x] = (line[x] ?? 0) + share * (middle[q * line.length + x] ?? 0);
    for (let x = 0; x < line.length; x++) d[y * line.length + x] = (line[x] ?? 0) + 0.5;
  }
  return image(width, height, d);
}
