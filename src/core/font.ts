// Turns the game's fonts into letters to compare with.
import type { Letter } from './text.ts';
import type { Texture } from './unity.ts';
import { byteAt, must } from './util.ts';

type Point = readonly [x: number, y: number];
/** Closed polygons, in font units. */
export type Shape = readonly (readonly Point[])[];

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789%.:+-,'()&?!";

const at = <T>(list: readonly T[], i: number) => must(list[i], 'part of the font');

/** Looks up a character in the font's table: the number of its glyph, or 0. */
function glyphFinder(ttf: Buffer, cmap: number): (code: number) => number {
  let map = 0;
  for (let i = 0, n = ttf.readUInt16BE(cmap + 2); i < n; i++) {
    const o = cmap + ttf.readUInt32BE(cmap + 8 + 8 * i);
    if (ttf.readUInt16BE(o) === 4) map = o;
  }
  if (!map) throw new Error('unknown font');
  const n = ttf.readUInt16BE(map + 6);
  return (code) => {
    for (let i = 0; i < n; i += 2) {
      const end = ttf.readUInt16BE(map + 14 + i);
      const start = ttf.readUInt16BE(map + 16 + n + i);
      if (code > end) continue;
      if (code < start) return 0;
      const delta = ttf.readUInt16BE(map + 16 + 2 * n + i);
      const r = map + 16 + 3 * n + i;
      const offset = ttf.readUInt16BE(r);
      if (!offset) return (code + delta) & 65535;
      const g = ttf.readUInt16BE(r + offset + 2 * (code - start));
      return g && (g + delta) & 65535;
    }
    return 0;
  };
}

interface Corner {
  x: number;
  y: number;
  /** On the outline; otherwise it is the handle of a curve. */
  on: boolean;
}
/** Replaces the curves in an outline by short lines. */
function straighten(corners: readonly Corner[]): Point[] {
  const points = corners.flatMap((p, i) => {
    const next = at(corners, (i + 1) % corners.length);
    // there is a corner halfway between two curve handles
    return p.on || next.on ? [p] : [p, { x: (p.x + next.x) / 2, y: (p.y + next.y) / 2, on: true }];
  });
  const first = Math.max(
    0,
    points.findIndex((p) => p.on),
  );
  const ring = [...points.slice(first), ...points.slice(0, first)];
  return ring.flatMap((q, i): Point[] => {
    if (q.on) return [[q.x, q.y]];
    const [a, b] = [at(ring, i - 1), at(ring, (i + 1) % ring.length)];
    return [0.25, 0.5, 0.75].map((t) => [
      (1 - t) ** 2 * a.x + 2 * t * (1 - t) * q.x + t * t * b.x,
      (1 - t) ** 2 * a.y + 2 * t * (1 - t) * q.y + t * t * b.y,
    ]);
  });
}

/** The outlines in a TrueType font: gives a character's shape, or null when it has none. */
export function outlines(ttf: Buffer): (character: string) => Shape | null {
  const tables = new Map<string, number>();
  for (let i = 0, n = ttf.readUInt16BE(4); i < n; i++)
    tables.set(ttf.toString('latin1', 12 + 16 * i, 16 + 16 * i), ttf.readUInt32BE(20 + 16 * i));
  const table = (name: string) => must(tables.get(name), `the font's ${name} table`);
  const [glyf, loca] = [table('glyf'), table('loca')];
  const long = ttf.readInt16BE(table('head') + 50);
  const place = (g: number) =>
    glyf + (long ? ttf.readUInt32BE(loca + 4 * g) : 2 * ttf.readUInt16BE(loca + 2 * g));
  const find = glyphFinder(ttf, table('cmap'));

  /** A glyph made of other glyphs. */
  const compound = (start: number, deep: number): Shape => {
    const out: (readonly Point[])[] = [];
    for (let p = start, flags = 32; flags & 32;) {
      flags = ttf.readUInt16BE(p);
      const part = ttf.readUInt16BE(p + 2);
      const wide = flags & 1;
      const dx = wide ? ttf.readInt16BE(p + 4) : ttf.readInt8(p + 4);
      const dy = wide ? ttf.readInt16BE(p + 6) : ttf.readInt8(p + 5);
      p += wide ? 8 : 6;
      if (flags & 8) p += 2;
      else if (flags & 64) p += 4;
      else if (flags & 128) p += 8;
      for (const c of shape(part, deep + 1)) out.push(c.map(([x, y]) => [x + dx, y + dy]));
    }
    return out;
  };
  const shape = (g: number, deep = 0): Shape => {
    const start = place(g);
    if (start === place(g + 1) || deep > 4) return [];
    const count = ttf.readInt16BE(start);
    if (count < 0) return compound(start + 10, deep);
    const ends = Array.from({ length: count }, (_, i) => ttf.readUInt16BE(start + 10 + 2 * i));
    let p = start + 10 + 2 * count;
    p += 2 + ttf.readUInt16BE(p); // skips the hinting

    const total = at(ends, count - 1) + 1;
    const flags: number[] = [];
    while (flags.length < total) {
      const f = ttf.readUInt8(p++);
      flags.push(f);
      if (f & 8) for (let again = ttf.readUInt8(p++); again > 0; again--) flags.push(f);
    }
    /** Positions are stored as steps from the last one, short ones in one byte. */
    const axis = (short: number, same: number) => {
      let v = 0;
      return flags.map((f) => {
        if (f & short) v += f & same ? ttf.readUInt8(p++) : -ttf.readUInt8(p++);
        else if (!(f & same)) {
          v += ttf.readInt16BE(p);
          p += 2;
        }
        return v;
      });
    };
    const xs = axis(2, 16);
    const ys = axis(4, 32);
    const corners = flags.map((f, i) => ({ x: at(xs, i), y: at(ys, i), on: (f & 1) === 1 }));
    return ends
      .map((end, k) => straighten(corners.slice(k ? at(ends, k - 1) + 1 : 0, end + 1)))
      .filter((c) => c.length > 2);
  };
  return (character) => {
    const g = find(must(character.codePointAt(0), 'a character'));
    const s = g ? shape(g) : [];
    return s.length ? s : null;
  };
}

/** Left, bottom, right and top. */
export function bounds(shape: Shape): readonly [x0: number, y0: number, x1: number, y1: number] {
  const points = shape.flat();
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** How much of each cell of a w x h grid over the glyph is ink, 0-255, top row first. */
export function coverage(shape: Shape, w: number, h: number, fine = 8): Uint8Array {
  const [x0, y0, x1, y1] = bounds(shape);
  const ink = new Float32Array(w * h);
  const [W, H] = [w * fine, h * fine];
  for (let j = 0; j < H; j++) {
    const y = y1 - ((j + 0.5) / H) * (y1 - y0);
    const crossings: { x: number; turn: 1 | -1 }[] = [];
    for (const c of shape)
      for (const [i, [ax, ay]] of c.entries()) {
        const [bx, by] = at(c, (i + 1) % c.length);
        if (ay <= y !== by <= y)
          crossings.push({ x: ax + ((y - ay) / (by - ay)) * (bx - ax), turn: by > ay ? 1 : -1 });
      }
    crossings.sort((a, b) => a.x - b.x);
    const cell = (x: number) => Math.ceil(((x - x0) / (x1 - x0)) * W - 0.5);
    const row = Math.trunc(j / fine) * w;
    let inside = 0;
    for (const [i, { x, turn }] of crossings.entries()) {
      const next = crossings[i + 1];
      inside += turn;
      if (!inside || !next) continue;
      for (let k = Math.max(0, cell(x)); k < Math.min(W, cell(next.x)); k++) {
        const to = row + Math.trunc(k / fine);
        ink[to] = (ink[to] ?? 0) + 1;
      }
    }
  }
  return Uint8Array.from(ink, (n) => Math.round((n / fine / fine) * 255));
}

/** Letters from a TrueType font. */
export function menuFont(ttf: Buffer): Letter[] {
  const glyph = outlines(ttf);
  const [, , , cap] = bounds(must(glyph('E'), 'the letter E'));
  return Array.from(LETTERS).flatMap((c) => {
    const s = glyph(c);
    if (!s) return [];
    const [x0, y0, x1, y1] = bounds(s);
    const size = { top: y1 / cap, w: (x1 - x0) / cap, h: (y1 - y0) / cap };
    return [{ c, ...size, px: coverage(s, 16, 16) }];
  });
}

interface GlyphBox {
  c: string;
  /** How far the top of the box is above the baseline. */
  rise: number;
  x: number;
  y: number;
  w: number;
  h: number;
}
/** The tables in a TextMesh Pro font: characters, and where each glyph is in the picture. */
function glyphBoxes(b: Buffer): GlyphBox[] {
  const isCharacter = (i: number) => {
    if (i + 16 > b.length || b.readUInt32LE(i) !== 1 || b.readFloatLE(i + 12) !== 1) return false;
    const code = b.readUInt32LE(i + 4);
    return code >= 32 && code < 0x3000;
  };
  // the longest stretch that looks like a table of characters is one
  let from = 0;
  let count = 0;
  for (let i = 0; i + 16 <= b.length; i += 4) {
    let n = 0;
    while (isCharacter(i + 16 * n)) n++;
    if (n > count) [from, count] = [i, n];
  }
  const characters = new Map<number, string>();
  for (let i = from; i < from + 16 * count; i += 16)
    characters.set(b.readUInt32LE(i + 8), String.fromCodePoint(b.readUInt32LE(i + 4)));

  const boxAt = (i: number): GlyphBox | null => {
    if (i + 44 > b.length || b.readFloatLE(i + 40) !== 1) return null;
    const c = characters.get(b.readUInt32LE(i));
    if (c === undefined) return null;
    const [x, y] = [b.readInt32LE(i + 24), b.readInt32LE(i + 28)];
    const [w, h] = [b.readInt32LE(i + 32), b.readInt32LE(i + 36)];
    return { c, rise: b.readFloatLE(i + 16), x, y, w, h };
  };
  const boxesFrom = (start: number, most: number) => {
    const out: GlyphBox[] = [];
    for (let i = start; out.length < most; i += 52) {
      const box = boxAt(i);
      if (!box) break;
      out.push(box);
    }
    return out;
  };
  // the other table comes before it; 20 boxes in a row can't be a coincidence
  const enough = Math.min(20, count);
  if (!count) return [];
  for (let start = 0; start < from; start += 4)
    if (boxesFrom(start, enough).length === enough) return boxesFrom(start, count);
  return [];
}

/** Letters from a TextMesh Pro font: its tables, and one picture with all glyphs. */
export function goalFont(tables: Buffer, atlas: Texture): Letter[] {
  const boxes = glyphBoxes(tables);
  const cap = boxes.find((g) => g.c === 'E')?.rise;
  if (!cap) return [];
  return boxes.flatMap(({ c, rise, x: left, y: low, w: wide, h: tall }) => {
    if (!/[\p{L}\p{N}%.+-]/u.test(c)) return [];
    const up = atlas.h - low - tall;
    const inked = (x: number, y: number) =>
      byteAt(atlas.d, ((up + y) * atlas.w + left + x) * atlas.each + atlas.each - 1) > 127;
    let [l, r, t, m] = [wide, -1, tall, -1];
    for (let y = 0; y < tall; y++)
      for (let x = 0; x < wide; x++)
        if (inked(x, y)) {
          l = Math.min(l, x);
          r = Math.max(r, x);
          t = Math.min(t, y);
          m = y;
        }
    if (r < 0) return [];
    const [w, h] = [r - l + 1, m - t + 1];
    const px = new Uint8Array(256);
    for (let j = 0; j < 16; j++)
      for (let i = 0; i < 16; i++) {
        const [X0, X1] = [l + (i * w) / 16, l + ((i + 1) * w) / 16];
        const [Y0, Y1] = [t + (j * h) / 16, t + ((j + 1) * h) / 16];
        let ink = 0;
        for (let y = Math.floor(Y0); y < Y1; y++)
          for (let x = Math.floor(X0); x < X1; x++)
            if (inked(x, y))
              ink +=
                (Math.min(X1, x + 1) - Math.max(X0, x)) * (Math.min(Y1, y + 1) - Math.max(Y0, y));
        px[j * 16 + i] = Math.round((255 * ink) / ((w * h) / 256));
      }
    return [{ c, top: (rise - t) / cap, w: w / cap, h: h / cap, px }];
  });
}
