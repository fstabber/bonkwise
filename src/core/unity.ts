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
  pathId: number;
  scriptPathId: number;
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
      const pathId = Number(table.readBigInt64LE(p));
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
      const scriptPathId = type === SCRIPT ? Number(start.readBigInt64LE(20)) : 0;
      out.push({
        type,
        pathId,
        scriptPathId,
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

/** Unpacks one LZ4 block (used inside UnityFS bundles). */
function lz4Decode(src: Buffer, outLen: number): Buffer {
  const out = Buffer.alloc(outLen);
  let ip = 0;
  let op = 0;
  while (ip < src.length) {
    const token = byteAt(src, ip++);
    let lit = token >> 4;
    if (lit === 15) {
      let extra = 255;
      while (extra === 255 && ip < src.length) {
        extra = byteAt(src, ip++);
        lit += extra;
      }
    }
    src.copy(out, op, ip, ip + lit);
    ip += lit;
    op += lit;
    if (ip >= src.length) break;
    const offset = byteAt(src, ip) | (byteAt(src, ip + 1) << 8);
    ip += 2;
    let match = (token & 0x0f) + 4;
    if ((token & 0x0f) === 15) {
      let extra = 255;
      while (extra === 255 && ip < src.length) {
        extra = byteAt(src, ip++);
        match += extra;
      }
    }
    for (let i = 0; i < match && op < outLen; i++) {
      out[op] = byteAt(out, op - offset);
      op++;
    }
  }
  return out;
}

/** Extracts the embedded asset files from a UnityFS bundle. */
export function readBundle(file: string): { path: string; data: Buffer }[] {
  const b = fs.readFileSync(file);
  let p = 0;
  const cstr = () => {
    const z = b.indexOf(0, p);
    if (z < 0) throw new Error(`${path.basename(file)}: truncated header`);
    const s = b.toString('utf8', p, z);
    p = z + 1;
    return s;
  };
  if (cstr() !== 'UnityFS') throw new Error(`${path.basename(file)}: not a UnityFS bundle`);
  const version = b.readUInt32BE(p);
  p += 4;
  cstr();
  cstr();
  p += 8; // bundle size
  const compInfoSize = b.readUInt32BE(p);
  const uncompInfoSize = b.readUInt32BE(p + 4);
  const flags = b.readUInt32BE(p + 8);
  p += 12;
  if (version >= 7) p = (p + 15) & ~15;

  const infoAtEnd = (flags & 0x80) !== 0;
  const infoRaw = infoAtEnd ? b.subarray(b.length - compInfoSize) : b.subarray(p, p + compInfoSize);
  const info = (flags & 0x3f) === 0 ? infoRaw : lz4Decode(infoRaw, uncompInfoSize);

  let ip = 16; // 16-byte hash
  const blockCount = info.readInt32BE(ip);
  ip += 4;
  const blocks: { uncomp: number; comp: number; flags: number }[] = [];
  for (let i = 0; i < blockCount; i++) {
    blocks.push({
      uncomp: info.readUInt32BE(ip),
      comp: info.readUInt32BE(ip + 4),
      flags: info.readUInt16BE(ip + 8),
    });
    ip += 10;
  }
  const nodeCount = info.readInt32BE(ip);
  ip += 4;
  const nodes: { offset: number; size: number; path: string }[] = [];
  for (let i = 0; i < nodeCount; i++) {
    const offset = Number(info.readBigInt64BE(ip));
    const size = Number(info.readBigInt64BE(ip + 8));
    ip += 20; // offset + size + flags
    const z = info.indexOf(0, ip);
    const nodePath = info.toString('utf8', ip, z);
    ip = z + 1;
    nodes.push({ offset, size, path: nodePath });
  }

  let dp = infoAtEnd ? p : p + compInfoSize;
  if ((flags & 0x200) !== 0) dp = (dp + 15) & ~15;
  const parts: Buffer[] = [];
  for (const bl of blocks) {
    const slice = b.subarray(dp, dp + bl.comp);
    dp += bl.comp;
    parts.push((bl.flags & 0x3f) === 0 ? slice : lz4Decode(slice, bl.uncomp));
  }
  const all = Buffer.concat(parts);
  return nodes.map((n) => ({ path: n.path, data: all.subarray(n.offset, n.offset + n.size) }));
}

/** Reads every Unity Localization StringTable entry (entryId -> text) from an in-memory serialized asset. */
export function readStringTables(buf: Buffer): Map<bigint, string> {
  const out = new Map<bigint, string>();
  if (buf.length < 48 || buf.readUInt32BE(8) !== 22) return out;
  const table = buf.subarray(48, 48 + buf.readUInt32BE(20));
  const dataOff = Number(buf.readBigUInt64BE(32));
  let p = table.indexOf(0) + 5;
  const hasTree = table[p++];
  const int = () => {
    p += 4;
    return table.readInt32LE(p - 4);
  };
  const types: number[] = [];
  for (let n = int(); n > 0; n--) {
    const type = int();
    p += type === SCRIPT ? 35 : 19;
    if (hasTree) {
      const nodeCount = int();
      const strBufSize = int();
      p += nodeCount * 32 + strBufSize;
      const depCount = int();
      p += depCount * 4;
    }
    types.push(type);
  }
  for (let n = int(); n > 0; n--) {
    p = (p + 3) & ~3;
    const pos = dataOff + Number(table.readBigInt64LE(p + 8));
    const size = table.readUInt32LE(p + 16);
    const type = types[table.readInt32LE(p + 20)];
    p += 24;
    if (type !== SCRIPT) continue;
    const obj = buf.subarray(pos, pos + size);
    if (obj.length < 36) continue;
    const nameLen = obj.readUInt32LE(28);
    if (!nameLen || nameLen > 120) continue;
    let q = (32 + nameLen + 3) & ~3;
    if (q + 4 > obj.length) continue;
    const locLen = obj.readUInt32LE(q);
    q += 4 + ((locLen + 3) & ~3) + 12; // m_LocaleId + m_SharedData PPtr
    if (q + 4 > obj.length) continue;
    const metaCount = obj.readInt32LE(q);
    q += 4 + metaCount * 8;
    if (q + 4 > obj.length) continue;
    const count = obj.readInt32LE(q);
    q += 4;
    if (count < 0 || count > 10000) continue;
    for (let i = 0; i < count && q + 12 <= obj.length; i++) {
      const id = obj.readBigInt64LE(q);
      const slen = obj.readUInt32LE(q + 8);
      q += 12;
      if (q + slen > obj.length) break;
      out.set(id, obj.toString('utf8', q, q + slen));
      q += (slen + 3) & ~3;
      if (q + 4 > obj.length) break;
      const emCount = obj.readInt32LE(q);
      q += 4 + emCount * 8;
    }
  }
  return out;
}
