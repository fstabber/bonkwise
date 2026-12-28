// A stand-in for Megabonk without any of its art: asset files with made-up icons and a free font, and screens painted with them.
// node test/fake.ts <folder> writes the files and the screens there, for the live test.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PICTURES } from '../src/core/assets.ts';
import type { ItemName, TomeName, Unrated } from '../src/core/data.ts';
import { bounds, coverage, outlines } from '../src/core/font.ts';
import { image } from '../src/core/picture.ts';
import type { Picture, Rgb } from '../src/core/picture.ts';
import { FONT, SCRIPT, TEXTURE } from '../src/core/unity.ts';
import { byteAt, must } from '../src/core/util.ts';
import { png } from '../tools/png.ts';

const FONT_FILE = '@expo-google-fonts/pixelify-sans/500Medium/PixelifySans_500Medium.ttf';
const TTF = fs.readFileSync(fileURLToPath(import.meta.resolve(FONT_FILE)));
const find = outlines(TTF);
const glyph = (c: string) => must(find(c), `the letter ${c}`);
const CAP = bounds(glyph('E'))[3];

/** The picture's name in the game's files for every name on the screen. */
const FILES = new Map(
  Object.values(PICTURES).flatMap((names) =>
    Object.entries(names).map(([file, name]): [string, string] => [name, file]),
  ),
);

/** A 32x32 pattern that depends on the name only. */
function icon(name: string): Buffer {
  let n = 2166136261;
  for (const c of name) n = Math.imul(n ^ must(c.codePointAt(0), 'a character'), 16777619);
  const next = () => {
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    return (n >>> 0) / 2 ** 32;
  };
  for (let i = 0; i < 9; i++) next();
  const d = Buffer.alloc(32 * 32 * 4);
  for (let k = 0; k < 14; k++) {
    const [x0, y0] = [Math.trunc(next() * 26), Math.trunc(next() * 26)];
    const [w, h] = [4 + next() * 12, 4 + next() * 12];
    const colour = [next() * 255, next() * 255, next() * 255, 255];
    for (let y = y0; y < Math.min(32, y0 + h); y++)
      for (let x = x0; x < Math.min(32, x0 + w); x++) d.set(colour, 4 * (y * 32 + x));
  }
  return d;
}

// ---------- asset files ----------
const ints = (...values: number[]) => {
  const b = Buffer.alloc(4 * values.length);
  for (const [i, v] of values.entries()) b.writeInt32LE(v, 4 * i);
  return b;
};
const floats = (...values: number[]) => {
  const b = Buffer.alloc(4 * values.length);
  for (const [i, v] of values.entries()) b.writeFloatLE(v, 4 * i);
  return b;
};
/** Bytes needed to get to the next multiple. */
const gap = (length: number, multiple: number) => Buffer.alloc(-length & (multiple - 1));
/** A text with its length in front. */
const text = (s: string) =>
  Buffer.concat([ints(s.length), Buffer.from(s, 'latin1'), gap(s.length, 4)]);

interface FakeObject {
  type: number;
  body: Buffer;
}
function assetFile(objects: readonly FakeObject[]): Buffer {
  const types = [...new Set(objects.map((o) => o.type))];
  const table = [Buffer.from('2023.2.22f1\0'), ints(24), Buffer.alloc(1), ints(types.length)];
  for (const type of types) table.push(ints(type), Buffer.alloc(type === SCRIPT ? 35 : 19));
  table.push(ints(objects.length));
  let size = 48 + table.reduce((n, part) => n + part.length, 0);
  const bodies: Buffer[] = [];
  let at = 0;
  for (const [i, { type, body }] of objects.entries()) {
    const entry = Buffer.alloc(24);
    entry.writeBigInt64LE(BigInt(i + 1));
    entry.writeBigInt64LE(BigInt(at), 8);
    entry.writeUInt32LE(body.length, 16);
    entry.writeInt32LE(types.indexOf(type), 20);
    // the table is padded from its own start in the real files too, and that start is a multiple of 16
    const before = gap(size, 4);
    table.push(before, entry);
    size += before.length + entry.length;
    const after = gap(body.length, 16);
    bodies.push(body, after);
    at += body.length + after.length;
  }
  const rest = gap(size, 16);
  const head = Buffer.alloc(48);
  head.writeUInt32BE(22, 8);
  head.writeUInt32BE(size - 48, 20);
  head.writeBigUInt64BE(BigInt(size + rest.length + at), 24);
  head.writeBigUInt64BE(BigInt(size + rest.length), 32);
  return Buffer.concat([head, ...table, rest, ...bodies]);
}

/** How Unity stores pictures: the bottom row first. */
function upsideDown(pixels: Buffer, row: number): Buffer {
  const lines = Array.from({ length: pixels.length / row }, (_, y) =>
    pixels.subarray(y * row, (y + 1) * row),
  );
  return Buffer.concat(lines.toReversed());
}
/** position: where it is in the second file; without it the picture is inside. */
function texture(name: string, side: number, stored: Buffer, position?: number): FakeObject {
  const format = stored.length === side * side ? 1 : 4;
  const head = ints(0, side, side, stored.length, 0, format, 1, 0, 0, 0, 2, 1);
  const tail = Buffer.alloc(12);
  if (position === undefined) {
    const parts = [text(name), head, ints(stored.length), stored, tail, ints(0)];
    return { type: TEXTURE, body: Buffer.concat(parts) };
  }
  tail.writeBigUInt64LE(BigInt(position));
  tail.writeUInt32LE(stored.length, 8);
  const parts = [text(name), head, ints(0), tail, text('sharedassets1.assets.resS')];
  return { type: TEXTURE, body: Buffer.concat(parts) };
}

/** A TextMesh Pro font: one picture with all glyphs, and the tables that say where they are. */
function goalFont(): FakeObject[] {
  const name = 'Pixter Granular Bold SDF';
  const [side, cap] = [512, 40];
  const atlas = Buffer.alloc(side * side);
  const characters: Buffer[] = [];
  const boxes: Buffer[] = [];
  let [x, y] = [4, 4];
  const all = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789%.+-';
  for (const [i, c] of Array.from(all).entries()) {
    const shape = glyph(c);
    const [x0, y0, x1, y1] = bounds(shape);
    const w = Math.round(((x1 - x0) / CAP) * cap);
    const h = Math.max(1, Math.round(((y1 - y0) / CAP) * cap));
    if (x + w + 4 > side) {
      x = 4;
      y += 56;
    }
    const ink = coverage(shape, w, h);
    for (let j = 0; j < h; j++) atlas.set(ink.subarray(j * w, (j + 1) * w), (y + j) * side + x);
    const code = must(c.codePointAt(0), 'a character');
    characters.push(ints(1, code, i + 1), floats(1));
    boxes.push(ints(i + 1), floats(w, h, 0, (y1 / CAP) * cap, w + 4));
    boxes.push(ints(x, side - y - h, w, h), floats(1), ints(0, 0));
    x += w + 4;
  }
  const tables = [Buffer.alloc(28), text(name), ...boxes, ints(0, 0), ...characters, ints(0)];
  return [
    texture(`${name} Atlas`, side, upsideDown(atlas, side)),
    { type: SCRIPT, body: Buffer.concat(tables) },
  ];
}

/** Writes Megabonk_Data into the folder. */
export function writeGame(folder: string): string {
  const data = path.join(folder, 'Megabonk_Data');
  fs.mkdirSync(data, { recursive: true });
  const write = (name: string, content: Buffer) => fs.writeFileSync(path.join(data, name), content);
  const font = Buffer.concat([text('alagard'), ints(0, 0, 0), ints(TTF.length), TTF]);
  write('sharedassets0.assets', assetFile([{ type: FONT, body: font }]));

  const objects: FakeObject[] = [];
  const second: Buffer[] = [];
  let position = 0;
  for (const [i, file] of [...FILES.values()].entries()) {
    const stored = upsideDown(icon(file), 32 * 4);
    if (i % 2 === 0) objects.push(texture(file, 32, stored));
    else {
      objects.push(texture(file, 32, stored, position));
      second.push(stored);
      position += stored.length;
    }
  }
  write('sharedassets1.assets', assetFile([...objects, ...goalFont()]));
  write('sharedassets1.assets.resS', Buffer.concat(second));
  return data;
}

// ---------- screens ----------
const GREEN: Rgb = [42, 73, 61];
const PANEL: Rgb = [24, 24, 24];
const WHITE: Rgb = [226, 226, 222];
const TAN: Rgb = [222, 172, 84];
const UP: Rgb = [70, 226, 96];

/** Paints in layout units. */
class Canvas {
  readonly im: Picture;

  constructor(width: number) {
    const height = Math.round((width * 9) / 16);
    this.im = image(width, height, Buffer.alloc(width * height * 3));
    this.rect(0, 0, 2000, 1125, [58, 104, 72]);
  }
  private dot(x: number, y: number, colour: ArrayLike<number>, cover = 1) {
    const { w, h, d } = this.im;
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = 3 * (y * w + x);
    for (let k = 0; k < 3; k++)
      d[i + k] = Math.round(byteAt(d, i + k) * (1 - cover) + (colour[k] ?? 0) * cover);
  }
  rect(x: number, y: number, w: number, h: number, colour: Rgb) {
    const { s } = this.im;
    for (let j = Math.round(y * s); j < Math.round((y + h) * s); j++)
      for (let i = Math.round(x * s); i < Math.round((x + w) * s); i++) this.dot(i, j, colour);
  }
  /** Returns where the text ends. */
  write(words: string, x: number, base: number, cap: number, colour = WHITE): number {
    const { s } = this.im;
    let at = x;
    for (const c of words) {
      if (c === ' ') {
        at += cap * 0.5;
        continue;
      }
      const shape = glyph(c);
      const [x0, y0, x1, y1] = bounds(shape);
      const [w, h] = [((x1 - x0) / CAP) * cap, ((y1 - y0) / CAP) * cap];
      const [pw, ph] = [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))];
      const ink = coverage(shape, pw, ph);
      const [left, top] = [Math.round(at * s), Math.round((base - (y1 / CAP) * cap) * s)];
      for (let j = 0; j < ph; j++)
        for (let i = 0; i < pw; i++)
          this.dot(left + i, top + j, colour, byteAt(ink, j * pw + i) / 255);
      at += w + cap * 0.13;
    }
    return at;
  }
  picture(name: string, cx: number, cy: number, size: number) {
    const px = icon(must(FILES.get(name), `a picture of ${name}`));
    const side = Math.round(size * this.im.s);
    const [left, top] = [cx * this.im.s - side / 2, cy * this.im.s - side / 2].map(Math.round);
    for (let j = 0; j < side; j++)
      for (let i = 0; i < side; i++) {
        const q = 4 * (Math.trunc((j * 32) / side) * 32 + Math.trunc((i * 32) / side));
        if (px[q + 3]) this.dot((left ?? 0) + i, (top ?? 0) + j, px.subarray(q, q + 3));
      }
  }
  panel(title: string) {
    this.write('450', 420, 71, 17);
    this.rect(616, 100, 768, 65, GREEN);
    this.rect(616, 165, 768, 720, PANEL);
    this.write(title, 650, 143, 20);
  }
}

interface FakeCard {
  n: TomeName;
  /** The printed name, if it is to be misspelled. */
  title?: string;
  rarity: string;
  lvl: string;
  stat: string;
  from: string;
  to: string;
}
function level(width: number, cards: readonly FakeCard[]): Picture {
  const p = new Canvas(width);
  p.panel('UPGRADE OFFERS');
  for (const [i, { n, title = n, rarity, lvl, stat, from, to }] of cards.entries()) {
    const y = 367 + 177 * i;
    p.rect(660, y - 89, 680, 160, [14, 44, 34]);
    p.picture(n, 745, y + 4, 90);
    p.write(rarity, 700, y - 57, 16.5, TAN);
    p.write(title, 830, y - 27, 20.5);
    p.write(lvl, 1235, y - 45, 17.5, TAN);
    const label = p.write(`${stat}:`, 830, y + 8, 16.5, TAN);
    const arrow = p.write(from, label + 8, y + 8, 16.5);
    p.write(to, arrow + 40, y + 8, 16.5, UP);
  }
  return p.im;
}
export function microwave(
  width: number,
  names: readonly (ItemName | Unrated)[],
  price: string,
): Picture {
  const p = new Canvas(width);
  const wide = Math.min(7, names.length);
  const tall = Math.ceil(names.length / 7);
  p.panel('MICROWAVE');
  p.rect(672, 464, 656, 32 + 88.5 * tall, [13, 13, 13]);
  for (const [i, n] of names.entries()) {
    const x = 1000 + 88.6 * ((i % 7) - (wide - 1) / 2);
    const y = 524 + 88.5 * Math.trunc(i / 7);
    p.rect(x - 38, y - 38, 76, 76, [120, 114, 104]);
    p.rect(x - 35, y - 35, 70, 70, [30, 30, 32]);
    p.picture(n, x, y, 68);
  }
  p.write(price, 985, 464 + 32 + 88.5 * tall + 47, 17.5);
  return p.im;
}
function playing(width: number): Picture {
  const p = new Canvas(width);
  p.write('1:40', 60, 71, 17.5);
  p.write('8:19', 955, 79, 24);
  p.write('99', 420, 71, 17);
  p.write('72', 1660, 71, 17);
  p.write('LVL 6', 1850, 80, 29);
  p.rect(19, 100, 260, 30, [12, 10, 10]);
  p.rect(19, 100, 0.49 * 260, 30, [224, 0, 0]);
  p.rect(19, 288, 321, 48, [0, 0, 0]);
  p.write('Find the Boss Portal', 70, 321, 17);
  return p.im;
}

/** The screens the tests use, at one width. */
export const screens = (width: number) => ({
  'fake-level': level(width, [
    {
      n: 'Knockback Tome',
      rarity: 'Common',
      lvl: 'LVL 2',
      stat: 'Knockback',
      from: '1.2x',
      to: '1.3x',
    },
    {
      n: 'Quantity Tome',
      rarity: 'New',
      lvl: 'NEW',
      stat: 'Projectile Count',
      from: '0',
      to: '1',
    },
    {
      n: 'Silver Tome',
      rarity: 'Common',
      lvl: 'LVL 2',
      stat: 'Silver Gain',
      from: '1.1x',
      to: '1.2x',
    },
  ]),
  'fake-misread': level(width, [
    {
      n: 'HP Tome',
      title: 'NP Tome',
      rarity: 'New',
      lvl: 'NEW',
      stat: 'Max HP',
      from: '0',
      to: '25',
    },
  ]),
  'fake-microwave': microwave(width, ['Key', 'Moldy Cheese', 'Golden Shield'], '87'),
  'fake-playing': playing(width),
});

if (import.meta.main) {
  const out = path.resolve(must(process.argv[2], 'a folder to write to'));
  console.log(writeGame(out));
  for (const [name, im] of Object.entries(screens(1920)))
    fs.writeFileSync(path.join(out, `${name}.png`), png(im.w, im.h, 3, im.d));
}
