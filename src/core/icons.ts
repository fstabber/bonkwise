// Recognises weapons, tomes and items by their icons.
import type { ItemName, TomeName, UnratedItem, WeaponName } from './data.ts';
import type { Picture } from './picture.ts';
import { byteAt } from './util.ts';

/** w: weapon, t: tome, i: item */
export interface Names {
  w: WeaponName;
  t: TomeName;
  i: ItemName | UnratedItem;
}
export type Kind = keyof Names;
/** px: 32x32 RGBA. */
export interface Icon<K extends Kind = Kind> {
  readonly k: K;
  readonly n: Names[K];
  readonly px: Uint8Array;
}
export type Icons = { [K in Kind]: readonly Icon<K>[] };
const icons: Icons = { w: [], t: [], i: [] };
export const learnIcons = (all: Icons) => Object.assign(icons, all);
export const iconOf = (n: ItemName) => icons.i.find((icon) => icon.n === n);

/** Where a slot is, in pixels: its middle and the side of the icon in it. */
interface Slot {
  x: number;
  y: number;
  size: number;
  /** The level has two digits, so "LVL" wraps over the middle; its white letters and black shadow are skipped. */
  covered: boolean;
}

/** How alike the icon and the slot are, from -1 to 1. Skips the bottom, where "LVL 2" covers the icon. step: 2 looks at every other pixel. */
function likeness(im: Picture, px: Uint8Array, { x, y, size, covered }: Slot, step: 1 | 2): number {
  const { d, w, h } = im;
  const scale = size / 32;
  const x0 = x - size / 2;
  const y0 = y - size / 2;
  let n = 0;
  let [a, b, ab, aa, bb] = [0, 0, 0, 0, 0];
  for (let j = 1; j < 22; j += step)
    for (let i = 0; i < 32; i += step) {
      const q = 4 * (j * 32 + i);
      if (byteAt(px, q + 3) < 200) continue; // transparent
      const X = Math.round(x0 + (i + 0.5) * scale - 0.5);
      const Y = Math.round(y0 + (j + 0.5) * scale - 0.5);
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const p = 3 * (Y * w + X);
      const [r, g, l] = [byteAt(d, p), byteAt(d, p + 1), byteAt(d, p + 2)];
      if (covered && j > 9) {
        const light = Math.max(r, g, l);
        const least = Math.min(r, g, l);
        if (light < 14 || (least > 170 && light - least < 24)) continue;
      }
      n += 3;
      const [ir, ig, il] = [byteAt(px, q), byteAt(px, q + 1), byteAt(px, q + 2)];
      a += ir + ig + il;
      b += r + g + l;
      ab += ir * r + ig * g + il * l;
      aa += ir * ir + ig * ig + il * il;
      bb += r * r + g * g + l * l;
    }
  if (n < 180 / step / step) return -1;
  const [ma, mb] = [a / n, b / n];
  const [va, vb] = [aa / n - ma * ma, bb / n - mb * mb];
  return va < 1 || vb < 1 ? -1 : (ab / n - ma * mb) / Math.sqrt(va * vb);
}

export interface Match<N> {
  /** The most alike icon; null when there are no icons. */
  n: N | null;
  /** How alike, from -1 to 1. */
  s: number;
  /** Alike enough to trust. */
  sure: boolean;
}
/** Best icon for a slot centred on (x, y); size is the icon's side in pixels. */
export function matchIcon<K extends Kind>(
  im: Picture,
  x: number,
  y: number,
  size: number,
  kind: K,
  covered = false,
): Match<Names[K]> {
  const at = (dx: number, dy: number, f = 1): Slot => ({
    x: x + dx * im.s,
    y: y + dy * im.s,
    size: size * f,
    covered,
  });
  // a quick look at all icons first
  const quick = (icons[kind] as readonly Icon<K>[]).map((icon) => {
    const found = { icon, s: -1, dx: 0, dy: 0 };
    for (const dy of [-2, 0, 2])
      for (const dx of [-2, 0, 2]) {
        const s = likeness(im, icon.px, at(dx, dy), 2);
        if (s > found.s) Object.assign(found, { s, dx, dy });
      }
    return found;
  });
  quick.sort((a, b) => b.s - a.s);

  let n: Names[K] | null = null;
  let best = -1;
  for (const { icon, s: seen, dx, dy } of quick.slice(0, 5)) {
    if (seen <= -1) continue;
    for (const f of [0.95, 1, 1.05])
      for (const ex of [-0.75, 0, 0.75])
        for (const ey of [-0.75, 0, 0.75]) {
          const s = likeness(im, icon.px, at(dx + ex, dy + ey, f), 1);
          if (s <= best) continue;
          best = s;
          n = icon.n;
        }
  }
  // from level 10 the text wraps and covers the icon, so a clear lead counts too
  const second = quick.find((q) => q.icon.n !== n)?.s ?? 0;
  return { n, s: best, sure: best > 0.75 || (best > 0.45 && best - second > 0.15) };
}
