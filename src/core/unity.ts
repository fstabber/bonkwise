// Reads Unity's asset files: a table of objects, then the objects one after another.
import fs from 'node:fs';
import path from 'node:path';

import { byteAt } from './util.ts';

/** Kinds of objects, by Unity's own numbers. */
export const TEXTURE = 28;
export const FONT = 128;
export const SCRIPT = 114;
type ObjectType = typeof TEXTURE | typeof FONT | typeof SCRIPT;
const isWanted = (type: number | undefined): type is ObjectType =>
  type === TEXTURE || type === FONT || type === SCRIPT;

/** Kinds of pictures. The last two are compressed. */
const ALPHA = 1;
const RGBA = 4;
const DXT1 = 10;
export const DXT5 = 12;

/** Raw pixels with 1 or 4 bytes each, top row first. */
export interface Texture {
  w: number;
  h: number;
  each: 1 | 4;
  d: Buffer;
}
export interface UnityObject {
  type: ObjectType;
  name: string;
  /** Where the rest starts, after the name. */
  body: number;
  read: () => Buffer;
}

function readPart(file: string, position: number, length: number): Buffer {
  const fd = fs.openSync(file, 'r');
  try {
    const b = Buffer.alloc(length);
    return b.subarray(0, fs.readSync(fd, b, 0, length, position));
  } finally {
    fs.closeSync(fd);
  }
}

/** A colour packed in 16 bits. */
const unpackColour = (c: number) => [
  ((c >> 11) * 255) / 31,
  (((c >> 5) & 63) * 255) / 63,
  ((c & 31) * 255) / 31,
];
/** The colours of one 4x4 block: two are stored, the others are mixes of them. */
function blockColours(c0: number, c1: number, transparent: boolean) {
  const [a, b] = [unpackColour(c0), unpackColour(c1)];
  const mix = (m: number, n: number) => a.map((v, i) => (m * v + n * (b[i] ?? 0)) / (m + n));
  return transparent ? [a, b, mix(1, 1), [0, 0, 0]] : [a, b, mix(2, 1), mix(1, 2)];
}
/** Step n of the eight between two stored transparencies. */
function blockAlpha(n: number, a0: number, a1: number) {
  if (n < 2) return n ? a1 : a0;
  if (a0 > a1) return ((8 - n) * a0 + (n - 1) * a1) / 7;
  if (n < 6) return ((6 - n) * a0 + (n - 1) * a1) / 5;
  return n === 6 ? 0 : 255;
}
/** Unpacks a DXT1 or DXT5 picture (4x4 blocks) to RGBA. */
export function unpack(b: Buffer, w: number, h: number, format: typeof DXT1 | typeof DXT5): Buffer {
  const d = Buffer.alloc(w * h * 4);
  const soft = format === DXT5; // it has transparency, in 8 more bytes before the colours
  const size = soft ? 16 : 8;
  const wide = Math.ceil(w / 4);
  for (let q = 0; q < wide * Math.ceil(h / 4); q++) {
    const start = q * size;
    const colour = start + size - 8;
    const [c0, c1] = [b.readUInt16LE(colour), b.readUInt16LE(colour + 2)];
    const transparent = !soft && c0 <= c1;
    const colours = blockColours(c0, c1, transparent);
    const picks = b.readUInt32LE(colour + 4);
    const [a0, a1] = [byteAt(b, start), byteAt(b, start + 1)];
    const alphas = soft ? b.readUIntLE(start + 2, 6) : 0;
    for (let i = 0; i < 16; i++) {
      const x = (q % wide) * 4 + (i % 4);
      const y = Math.floor(q / wide) * 4 + (i >> 2);
      if (x >= w || y >= h) continue;
      const pick = (picks >>> (2 * i)) & 3;
      let alpha = transparent && pick === 3 ? 0 : 255;
      if (soft) alpha = blockAlpha(Math.floor(alphas / 2 ** (3 * i)) % 8, a0, a1);
      d.set([...(colours[pick] ?? []), alpha].map(Math.round), 4 * (y * w + x));
    }
  }
  return d;
}

/** Every texture, font and script object of one file. */
export function readObjects(file: string): UnityObject[] {
  const head = readPart(file, 0, 48);
  if (head.length < 48 || head.readUInt32BE(8) !== 22)
    throw new Error(`${path.basename(file)}: unknown format`);
  const table = readPart(file, 48, head.readUInt32BE(20));
  const data = Number(head.readBigUInt64BE(32));
  let p = table.indexOf(0) + 5; // after Unity's version and the platform
  if (table[p++]) throw new Error(`${path.basename(file)}: unknown layout`);
  const int = () => {
    p += 4;
    return table.readInt32LE(p - 4);
  };

  const types: number[] = [];
  for (let n = int(); n > 0; n--) {
    const type = int();
    p += type === SCRIPT ? 35 : 19;
    types.push(type);
  }
  const out: UnityObject[] = [];
  const fd = fs.openSync(file, 'r');
  try {
    const start = Buffer.alloc(160);
    for (let n = int(); n > 0; n--) {
      p = (p + 3) & ~3;
      const position = data + Number(table.readBigInt64LE(p + 8));
      const size = table.readUInt32LE(p + 16);
      const type = types[table.readInt32LE(p + 20)];
      p += 24;
      if (!isWanted(type)) continue;
      const nameAt = type === SCRIPT ? 32 : 4; // after its length
      const got = fs.readSync(fd, start, 0, Math.min(size, start.length), position);
      if (got < nameAt) continue;
      const length = start.readUInt32LE(nameAt - 4);
      if (length > 100 || !length) continue;
      out.push({
        type,
        name: start.toString('latin1', nameAt, Math.min(got, nameAt + length)),
        body: (nameAt + length + 3) & ~3,
        read: () => readPart(file, position, size),
      });
    }
  } finally {
    fs.closeSync(fd);
  }
  return out;
}

/** The pixels of a texture; null for kinds the app doesn't need. */
export function readTexture(o: UnityObject, folder: string): Texture | null {
  const b = o.read();
  const w = b.readInt32LE(o.body + 4);
  const h = b.readInt32LE(o.body + 8);
  const length = b.readUInt32LE(o.body + 12);
  const format = b.readInt32LE(o.body + 20);
  const packed = format === DXT1 || format === DXT5;
  const each = format === ALPHA ? 1 : 4;
  if (!packed && ((format !== RGBA && format !== ALPHA) || w * h * each > length)) return null;

  // big pictures are in a second file; its name, size and position come last
  const tail = b.toString('latin1', Math.max(0, b.length - 80));
  const second = /([\w.]+\.resS)\0*$/.exec(tail)?.[1];
  let stored: Buffer;
  if (second) {
    const q = b.lastIndexOf(second, undefined, 'latin1') - 4;
    const position = Number(b.readBigUInt64LE(q - 12));
    stored = readPart(path.join(folder, second), position, b.readUInt32LE(q - 4));
  } else stored = b.subarray(b.length - 16 - length, b.length - 16);
  if (packed) stored = unpack(stored, w, h, format);

  const row = w * each;
  const d = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) stored.copy(d, y * row, (h - 1 - y) * row, (h - y) * row); // stored upside down
  return { w, h, each, d };
}
