// Reads text from a picture by comparing it with the letters from the game's own fonts.
import type { Picture, Rgb } from './picture.ts';
import { byteAt, must } from './util.ts';

/** A letter to compare with. Sizes are in capital heights; px is the ink on a 16x16 grid, 0-255. */
export interface Letter {
  readonly c: string;
  /** How far the top is above the baseline. */
  readonly top: number;
  readonly w: number;
  readonly h: number;
  readonly px: Uint8Array;
}
/** alagard: the font of the menus. pixter: the font of the goal and the shrines. */
export type FontName = 'alagard' | 'pixter';
export type Fonts = Record<FontName, readonly Letter[]>;
const fonts: Fonts = { alagard: [], pixter: [] };
export const learnFonts = (letters: Fonts) => Object.assign(fonts, letters);

/** Stands for a letter that couldn't be recognised. */
const UNREADABLE = '\u25a1';

/** A part of a picture as brightness. bg: the background's, hi: the text's. */
export interface Region {
  im: Picture;
  x0: number;
  y0: number;
  w: number;
  h: number;
  v: Uint8Array;
  bg: number;
  hi: number;
}
/** white = true keeps only white text (for text drawn over icons or the game world). */
export function region(
  im: Picture,
  left: number,
  top: number,
  right: number,
  bottom: number,
  white = false,
): Region {
  const x0 = Math.max(0, Math.round(left));
  const y0 = Math.max(0, Math.round(top));
  const w = Math.max(0, Math.min(im.w, Math.round(right)) - x0);
  const h = Math.max(0, Math.min(im.h, Math.round(bottom)) - y0);
  const v = new Uint8Array(w * h);
  const histogram = new Uint32Array(256);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = 3 * ((y + y0) * im.w + x + x0);
      const r = byteAt(im.d, i);
      const g = byteAt(im.d, i + 1);
      const b = byteAt(im.d, i + 2);
      let light = Math.max(r, g, b);
      if (white) {
        const least = Math.min(r, g, b);
        light = light - least > 24 ? 0 : least;
      }
      v[y * w + x] = light;
      histogram[light] = (histogram[light] ?? 0) + 1;
    }
  if (white) return { im, x0, y0, w, h, v, bg: 130, hi: 250 };

  // half of a card is background, and at least 1% of it is text
  let bg = 0;
  for (let n = 0; bg < 255; bg++) {
    n += histogram[bg] ?? 0;
    if (n >= w * h * 0.5) break;
  }
  let hi = 255;
  for (let n = 0; hi > 0; hi--) {
    n += histogram[hi] ?? 0;
    if (n >= w * h * 0.01) break;
  }
  return { im, x0, y0, w, h, v, bg, hi };
}

/** Wipes loose pieces lower than minH from a white-only region: bits of the icon behind the text. */
export function tidy(R: Region, minH: number): Region {
  const { v, w, h, bg } = R;
  const seen = new Uint8Array(w * h);
  for (let i = 0; i < v.length; i++) {
    if (seen[i] || byteAt(v, i) <= bg) continue;
    const piece = [i];
    seen[i] = 1;
    let top = h;
    let bottom = 0;
    for (const at of piece) {
      // the list grows while it is walked
      const x = at % w;
      const y = Math.trunc(at / w);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      for (let b = Math.max(0, y - 1); b <= y + 1 && b < h; b++)
        for (let a = Math.max(0, x - 1); a <= x + 1 && a < w; a++) {
          const j = b * w + a;
          if (seen[j] || byteAt(v, j) <= bg) continue;
          seen[j] = 1;
          piece.push(j);
        }
    }
    if (bottom - top + 1 < minH) for (const j of piece) v[j] = 0;
  }
  return R;
}

/** Wipes white-only rows down to the last stripe wider than any letter: a white part of the icon right above the text. */
export function unstripe(R: Region, wide: number): Region {
  for (let y = R.h - 1; y >= 0; y--)
    for (let x = 0, n = 0; x < R.w; x++) {
      n = byteAt(R.v, y * R.w + x) > R.bg ? n + 1 : 0;
      if (n <= wide) continue;
      R.v.fill(0, 0, (y + 1) * R.w);
      return R;
    }
  return R;
}

/** From the first pixel to the one after the last. */
export type Span = readonly [from: number, to: number];

/** Rows of text inside a region. */
export function rows(R: Region, minH: number): Span[] {
  const out: Span[] = [];
  if (R.hi - R.bg < 30) return out;
  const threshold = R.bg + (R.hi - R.bg) * 0.5;
  let start = -1;
  for (let y = 0; y <= R.h; y++) {
    const ink = y < R.h && R.v.subarray(y * R.w, (y + 1) * R.w).some((light) => light > threshold);
    if (ink && start < 0) start = y;
    if (ink || start < 0) continue;
    if (y - start >= minH) out.push([start, y]);
    start = -1;
  }
  return out;
}
/** The highest row of text: the others are bits of something else. */
export function mainRow(R: Region, minH: number): Span | undefined {
  return rows(R, minH).reduce<Span | undefined>(
    (a, b) => (a && a[1] - a[0] >= b[1] - b[0] ? a : b),
    undefined,
  );
}

export const DIGITS: ReadonlySet<string> = new Set('0123456789%.x+-');
/** Drawn in one piece, unlike 7, % and L. */
const WHOLE: ReadonlySet<string> = new Set('012345689.x+-');

export interface Glyph {
  c: string;
  /** Left and right, top and bottom in the region. */
  a: number;
  b: number;
  t: number;
  m: number;
  rgb: Rgb;
}
export interface Line {
  text: string;
  glyphs: Glyph[];
  /** 0 is a perfect match; above 0.5 it is a guess. */
  cost: number;
  /** Height of a capital letter that fitted best. */
  cap: number;
}

/** The ink in one row of text: everything about it that doesn't depend on the size of the letters. */
class Ink {
  readonly R: Region;
  readonly y1: number;
  /** Connected stretches of columns with ink. */
  readonly runs: Span[] = [];
  private readonly column: Uint16Array;
  private readonly y0: number;
  private readonly amp: number;
  private readonly heights = new Map<number, Span | null>();
  private readonly samples = new Map<number, Float32Array>();

  constructor(R: Region, y0: number, y1: number) {
    this.R = R;
    this.y0 = y0;
    this.y1 = y1;
    this.amp = Math.max(1, R.hi - R.bg);
    this.column = new Uint16Array(R.w);
    let start = -1;
    for (let x = 0; x <= R.w; x++) {
      let n = 0;
      if (x < R.w) for (let y = y0; y < y1; y++) if (this.dark(x, y)) n++;
      if (n) {
        this.column[x] = n;
        if (start < 0) start = x;
      } else if (start >= 0) {
        this.runs.push([start, x]);
        start = -1;
      }
    }
  }
  private dark(x: number, y: number) {
    return byteAt(this.R.v, y * this.R.w + x) > this.R.bg + this.amp * 0.5;
  }
  has(x: number) {
    return this.inkAt(x) > 0;
  }
  /** Inked pixels in a column. */
  inkAt(x: number) {
    return this.column[x] ?? NaN;
  }
  /** Top and bottom of the ink between two columns. */
  height(a: number, b: number): Span | null {
    const key = a * 8192 + b;
    const old = this.heights.get(key);
    if (old !== undefined) return old;
    let top = -1;
    let bottom = -1;
    for (let y = this.y0; y < this.y1; y++)
      for (let x = a; x < b; x++)
        if (this.dark(x, y)) {
          if (top < 0) top = y;
          bottom = y;
          break;
        }
    const found: Span | null = top < 0 ? null : [top, bottom + 1];
    this.heights.set(key, found);
    return found;
  }
  /** Area average of the ink on a 16x16 grid, like a letter's. */
  sample(a: number, b: number, [top, bottom]: Span): Float32Array {
    const key = a * 8192 + b;
    const old = this.samples.get(key);
    if (old) return old;
    const { v, w, bg } = this.R;
    const { amp } = this;
    const out = new Float32Array(256);
    const sx = (b - a) / 16;
    const sy = (bottom - top) / 16;
    for (let j = 0; j < 16; j++)
      for (let i = 0; i < 16; i++) {
        const X0 = a + i * sx;
        const X1 = X0 + sx;
        const Y0 = top + j * sy;
        const Y1 = Y0 + sy;
        let s = 0;
        let n = 0;
        for (let y = Math.floor(Y0); y < Y1; y++) {
          const tall = Math.min(Y1, y + 1) - Math.max(Y0, y);
          for (let x = Math.floor(X0); x < X1; x++) {
            const area = tall * (Math.min(X1, x + 1) - Math.max(X0, x));
            const light = ((byteAt(v, y * w + x) - bg) / amp) * 1.25 - 0.12;
            s += area * Math.min(1, Math.max(0, light));
            n += area;
          }
        }
        out[j * 16 + i] = (255 * s) / n;
      }
    this.samples.set(key, out);
    return out;
  }
  /** Average colour of the bright parts. */
  colour(a: number, b: number, [top, bottom]: Span): Rgb {
    const { im, v, w, x0, y0, bg } = this.R;
    const threshold = bg + this.amp * 0.62;
    let red = 0;
    let green = 0;
    let blue = 0;
    let n = 0;
    for (let y = top; y < bottom; y++)
      for (let x = a; x < b; x++) {
        if (!(byteAt(v, y * w + x) > threshold)) continue;
        const i = 3 * ((y + y0) * im.w + x + x0);
        red += byteAt(im.d, i);
        green += byteAt(im.d, i + 1);
        blue += byteAt(im.d, i + 2);
        n++;
      }
    return n ? [red / n, green / n, blue / n] : [0, 0, 0];
  }
}

/** How different two 16x16 grids are, 0-1. */
function distance(a: Float32Array, b: Uint8Array) {
  let d = 0;
  for (let k = 0; k < 256; k++) d += Math.abs((a[k] ?? NaN) - (b[k] ?? NaN));
  return d / 65280;
}

interface Piece {
  c: string;
  a: number;
  b: number;
  span: Span;
}
interface Step {
  cost: number;
  from: number;
  piece: Piece | null;
}

/** Cuts the row into letters in the cheapest way, for one size of letters and one baseline. */
function solve(
  ink: Ink,
  letters: readonly Letter[],
  cap: number,
  base: number,
  only: ReadonlySet<string> | undefined,
): { pieces: Piece[]; cost: number } | null {
  const { runs } = ink;
  const cuts = new Set<number>();
  for (const [a, b] of runs) {
    cuts.add(a);
    // letters that touch are cut where there is little ink
    if (b - a > cap * 0.8)
      for (let x = a + 2; x < b - 1; x++) {
        const [before, here, after] = [ink.inkAt(x - 1), ink.inkAt(x), ink.inkAt(x + 1)];
        if (here > cap * 0.4) continue;
        if ((here <= before && here <= after) || (before <= cap * 0.4 && after > here * 2))
          cuts.add(x);
      }
    cuts.add(b);
  }
  const places = Array.from(cuts).toSorted((a, b) => a - b);
  const starts = new Set(runs.map((r) => r[0]));
  const ends = new Set(runs.map((r) => r[1]));

  /** The letter that looks most like the ink between two places. */
  const recognise = (a: number, b: number, span: Span): { c: string | null; d: number } | null => {
    const w = (b - a) / cap;
    const h = (span[1] - span[0]) / cap;
    const top = (base - span[0]) / cap;
    let split = false;
    if (only) {
      let x = a;
      while (x < b && ink.has(x)) x++;
      split = x < b;
      const first = split ? ink.height(a, x) : null;
      if (first && base - first[0] < cap * 0.4) return null; // a decimal point never joins its neighbour
    }
    let c: string | null = null;
    let d = 9;
    for (const g of letters) {
      if (split && WHOLE.has(g.c)) continue; // otherwise ".1" can pass for a 3
      const size = Math.abs(g.w - w) * 0.8 + Math.abs(g.h - h) * 0.8 + Math.abs(g.top - top) * 0.8;
      if (size > 0.42 || size >= d) continue;
      const total = distance(ink.sample(a, b, span), g.px) + size;
      if (total >= d) continue;
      d = total;
      c = g.c;
    }
    return { c, d };
  };

  const best: (Step | undefined)[] = [{ cost: 0, from: -1, piece: null }];
  const offer = (at: number, step: Step) => {
    const old = best[at];
    if (!old || step.cost < old.cost) best[at] = step;
  };
  for (const [i, a] of places.entries()) {
    const here = best[i];
    if (!here) continue;
    const next = places[i + 1];
    if (next !== undefined && ends.has(a) && starts.has(next))
      offer(i + 1, { cost: here.cost, from: i, piece: null });
    if (!ink.has(a)) continue;
    for (let j = i + 1; j < places.length; j++) {
      const b = must(places[j], 'a cut');
      if (b - a > cap * 1.75) break;
      if (!ink.has(b - 1)) continue;
      const span = ink.height(a, b);
      const found = span && recognise(a, b, span);
      if (!found) continue;
      const w = (b - a) / cap;
      const cut = (starts.has(a) ? 0 : 0.05) + (ends.has(b) ? 0 : 0.05);
      if (found.c === null && cut) continue;
      const own = found.c === null ? 0.75 * Math.max(0.5, w) : found.d * Math.max(0.45, w);
      const piece = { c: found.c ?? UNREADABLE, a, b, span };
      offer(j, { cost: here.cost + own + cut + 0.02, from: i, piece });
    }
  }
  const last = best[places.length - 1];
  if (!last) return null;
  const pieces: Piece[] = [];
  for (let step: Step | undefined = last; step; step = best[step.from])
    if (step.piece) pieces.unshift(step.piece);
  return { pieces, cost: last.cost };
}

/** Puts a space wherever the gap between two letters is wide enough. */
export const joinGlyphs = (glyphs: readonly Pick<Glyph, 'a' | 'b' | 'c'>[], cap: number) =>
  glyphs.map((g, i) => (isAfterSpace(glyphs, i, cap) ? ' ' : '') + g.c).join('');
export function isAfterSpace(glyphs: readonly Pick<Glyph, 'a' | 'b'>[], i: number, cap: number) {
  const [before, here] = [glyphs[i - 1], glyphs[i]];
  return before !== undefined && here !== undefined && here.a - before.b > cap * 0.33;
}

/** Most letters stand on the baseline, so it is where most of them end. */
function baseline(ink: Ink, cap: number) {
  const ends = new Map<number, number>();
  for (const [a, b] of ink.runs) {
    const span = ink.height(a, b);
    if (span && span[1] - span[0] > cap * 0.45) ends.set(span[1], (ends.get(span[1]) ?? 0) + 1);
  }
  const [most] = Array.from(ends).toSorted(([y, n], [z, m]) => m - n || y - z);
  return most ? most[0] : ink.y1;
}

function readAt(
  ink: Ink,
  letters: readonly Letter[],
  cap: number,
  only: ReadonlySet<string> | undefined,
): Line {
  let best: ReturnType<typeof solve> = null;
  if (ink.runs.length) {
    const base = baseline(ink, cap);
    for (const y of [base, base - 1, base + 1]) {
      const found = solve(ink, letters, cap, y, only);
      if (found && (!best || found.cost < best.cost)) best = found;
    }
  }
  if (!best) return { text: '', glyphs: [], cost: 9, cap };
  const glyphs = best.pieces.map(({ c, a, b, span }): Glyph => ({
    c,
    a,
    b,
    t: span[0],
    m: span[1],
    rgb: ink.colour(a, b, span),
  }));
  const width = glyphs.reduce((n, g) => n + Math.max(0.45, (g.b - g.a) / cap), 0);
  return { text: joinGlyphs(glyphs, cap), glyphs, cost: best.cost / width, cap };
}

/** Reads one line of text. cap = rough height of a capital letter in pixels; nearby sizes are tried and the best fit wins. */
export function readLine(
  R: Region,
  [y0, y1]: Span,
  font: FontName,
  cap: number,
  only?: ReadonlySet<string>,
): Line {
  const ink = new Ink(R, y0, y1);
  const letters = fonts[font].filter((g) => !only || only.has(g.c));
  let best = readAt(ink, letters, cap, only);
  for (const f of [1.08, 1.16, 0.93, 1.24, 0.86]) {
    if (best.cost < 0.11) break;
    const line = readAt(ink, letters, cap * f, only);
    if (line.cost < best.cost) best = line;
  }
  return best;
}

/** "32%" -> .32, "1.4x" -> 1.4, "175" -> 175 */
export function parseNumber(text: string): number | null {
  const m = /^\+?(-?\d+(?:\.\d+)?)(%|x)?$/.exec(text.replace(/\s/g, ''));
  return m ? Number((Number(m[1]) / (m[2] === '%' ? 100 : 1)).toFixed(5)) : null;
}
/** The digits in a text as one number: "1,250" -> 1250. Null without digits. */
export const wholeNumber = (text: string): number | null => {
  const digits = text.replace(/\D/g, '');
  return digits ? Number(digits) : null;
};
/** Reads part of a line again, now that it is known to be a number. */
export function readNumber(
  R: Region,
  [y0, y1]: Span,
  glyphs: readonly Glyph[],
  font: FontName,
  cap: number,
): number | null {
  const [first, last] = [glyphs[0], glyphs.at(-1)];
  if (!first || !last) return null;
  const part = region(R.im, R.x0 + first.a - 2, R.y0 + y0 - 1, R.x0 + last.b + 2, R.y0 + y1 + 1);
  part.bg = R.bg;
  part.hi = Math.max(part.hi, R.bg + 60);
  return parseNumber(readLine(part, [0, part.h], font, cap, DIGITS).text);
}
