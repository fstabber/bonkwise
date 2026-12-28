// Reads what is around the offers: your stats, weapons, tomes, items, gold, level and the buttons.
import type { Stat, StatChanges } from './data.ts';
import { matchIcon } from './icons.ts';
import type { Match, Names } from './icons.ts';
import { colourAt, headerAt } from './picture.ts';
import type { Picture } from './picture.ts';
import type { Button, Buttons, Inventory, Slot } from './reading.ts';
import {
  DIGITS,
  mainRow,
  parseNumber,
  readLine,
  region,
  rows,
  tidy,
  unstripe,
  wholeNumber,
} from './text.ts';

const NUMBERS = new Set('0123456789');
const COUNTS = new Set('LVx0123456789');
const LEVEL = new Set('LV0123456789');

/** The panel on the right, from top to bottom. A gap follows after every group. */
const STAT_GROUPS: readonly (readonly Stat[])[] = [
  ['hp', 'regen', 'over', 'shield', 'armor', 'eva', 'ls', 'thorns'],
  ['dmg', 'cc', 'cd', 'as', 'proj', 'bounce'],
  ['size', 'ps', 'dur', 'elite', 'kb', 'move'],
  ['jump', 'jh', 'luck', 'diff'],
  ['pickup', 'xp', 'gold', 'silver', 'espawn', 'pmul', 'pdrop'],
];
const STAT_ROWS: { k: Stat; y: number }[] = [];
{
  let y = 239.5;
  for (const group of STAT_GROUPS) {
    for (const [i, k] of group.entries()) {
      STAT_ROWS.push({ k, y });
      y += i === group.length - 1 ? 43.2 : 20.95;
    }
  }
}
export function readStats(im: Picture): StatChanges | null {
  const { s } = im;
  if (!headerAt(im, 1900, 140, 260)) return null;
  const out: StatChanges = {};
  for (const { k, y } of STAT_ROWS) {
    const R = region(im, 1864 * s, (y - 10.5) * s, 1964 * s, (y + 10.5) * s);
    const row = mainRow(R, 7 * s);
    if (!row) continue;
    const { text, cost } = readLine(R, row, 'alagard', 15 * s, DIGITS);
    const value = parseNumber(text);
    // here the game always prints 1.0x, never 1x
    if (value !== null && cost < 0.4 && !/^\d+x$/.test(text.trim())) out[k] = value;
  }
  return out;
}

/** What a slot looks like, before trying to recognise anything in it. */
function slotState(im: Picture, cx: number, cy: number): 'icon' | 'lock' | 'empty' {
  let lo = 255;
  let hi = 0;
  for (let y = cy - 22; y < cy + 10; y += 2)
    for (let x = cx - 22; x < cx + 22; x += 2) {
      const light = Math.max(...colourAt(im, Math.round(x * im.s), Math.round(y * im.s)));
      if (light > hi) hi = light;
      if (light < lo) lo = light;
    }
  if (hi > 85) return 'icon';
  return lo < 16 && hi - lo > 12 ? 'lock' : 'empty';
}

/** "LVL 12" or "x3" at the bottom of a slot. */
function slotText(im: Picture, cx: number, cy: number, item: boolean): string {
  const { s } = im;
  const R = region(im, (cx - 31) * s, (cy + 15) * s, (cx + 33) * s, (cy + 37) * s, true);
  const clean = tidy(item ? unstripe(R, 17 * s) : R, 6.5 * s);
  const row = mainRow(clean, 7 * s);
  return row ? readLine(clean, row, 'alagard', 14.5 * s, COUNTS).text : '';
}

const PITCH = 67.5; // from one slot to the next
const slotX = (i: number) => 81 + PITCH * i;

function readSlots<K extends 'w' | 't'>(im: Picture, kind: K, cy: number) {
  const { s } = im;
  const slots: Slot<Names[K]>[] = [];
  let unlocked = 0;
  for (let i = 0; i < 4; i++) {
    const cx = slotX(i);
    const state = slotState(im, cx, cy);
    if (state === 'lock') continue;
    unlocked++;
    if (state === 'empty') continue;
    const level = Number(/\d+$/.exec(slotText(im, cx, cy, false))?.[0] ?? 0);
    const icon = (covered: boolean): Match<Names[K]> =>
      matchIcon(im, cx * s, (cy - 1) * s, 54 * s, kind, covered);
    let m = icon(level > 9);
    if (!m.sure && level > 9) m = icon(false); // pale icons lose too much when white is skipped
    slots.push({ n: m.sure ? m.n : null, l: Math.max(1, level) });
  }
  return { slots, unlocked };
}

function readItems(im: Picture, y0: number): Inventory['items'] {
  const { s } = im;
  const items: Inventory['items'] = [];
  for (let r = 0; r < 5; r++)
    for (let i = 0; i < 7; i++) {
      const [cx, cy] = [slotX(i), y0 + PITCH * r];
      if (cy * s > im.h - 40 * s || slotState(im, cx, cy) !== 'icon') return items;
      const m = matchIcon(im, cx * s, (cy - 1) * s, 54 * s, 'i');
      if (!m.sure || m.n === null) return items;
      const count = Number(/x(\d+)$/.exec(slotText(im, cx, cy, true))?.[1] ?? 1);
      items.push({ n: m.n, c: Math.max(1, count) });
    }
  return items;
}

export function readInventory(im: Picture): Inventory | null {
  const header = headerAt(im, 500, 90, 520); // the panel starts higher with every extra row of items
  if (!header) return null;
  const y0 = header.mid / im.s;
  const weapons = readSlots(im, 'w', y0 + 142);
  const tomes = readSlots(im, 't', y0 + 288.5);
  return {
    weapons: weapons.slots,
    tomes: tomes.slots,
    items: readItems(im, y0 + 434.5),
    slotsW: weapons.unlocked,
    slotsT: tomes.unlocked,
  };
}

export function readGold(im: Picture): number | null {
  const { s } = im;
  const R = region(im, 415 * s, 45 * s, 540 * s, 82 * s, true);
  const [row] = rows(R, 8 * s);
  if (!row) return null;
  const { text, cost } = readLine(R, row, 'alagard', 17 * s, NUMBERS);
  return cost < 0.55 ? wholeNumber(text) : null;
}

/** Character level from the top right corner. */
export function readLevel(im: Picture): number | null {
  const { s } = im;
  const R = region(im, 1800 * s, 42 * s, 1990 * s, 90 * s, true);
  const [row] = rows(R, 20 * s);
  if (!row) return null;
  const { text, cost } = readLine(R, row, 'alagard', 29 * s, LEVEL);
  const digits = cost < 0.5 ? /^LVL (\d+)$/.exec(text)?.[1] : undefined;
  return digits === undefined ? null : Number(digits);
}

function buttonAt(im: Picture, x: number, y: number): Button | null {
  const [r, g, b] = colourAt(im, x, y);
  const strong = Math.max(r, g, b) - 15;
  if (strong > g * 1.5 && strong > b * 1.5) return 'banish';
  if (strong > r * 1.4 && strong > b * 1.3) return 'skip';
  return strong > r * 1.5 && b > g * 1.3 ? 'refresh' : null;
}
/** How often Banish, Skip and Refresh can still be used. A button that isn't there is left out. */
export function readButtons(im: Picture): Buttons {
  const { s } = im;
  const y = Math.round(918 * s);
  const out: Buttons = {};
  const usesAbove = (middle: number) => {
    const R = region(im, middle - 26 * s, 863 * s, middle + 26 * s, 886 * s, true);
    R.hi = 215;
    const found = rows(R, 1); // thin strokes may split a digit into rows
    const [first, last] = [found[0], found.at(-1)];
    if (!first || !last || last[1] - first[0] <= 9 * s) return 0;
    const { text, cost } = readLine(R, [first[0], last[1]], 'alagard', 15.5 * s, NUMBERS);
    return cost < 0.65 ? (wholeNumber(text) ?? 0) : 0;
  };
  let start = Math.round(630 * s);
  let was: Button | null = null;
  for (let x = start; x < 1375 * s; x++) {
    const now = buttonAt(im, x, y);
    if (now === was) continue;
    if (was && x - start > 60 * s) out[was] ??= usesAbove((start + x) / 2);
    start = x;
    was = now;
  }
  return out;
}
