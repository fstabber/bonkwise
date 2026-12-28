// Reads the offers themselves: cards, shrine rewards and the microwave's items.
import type { ItemName, Stat, Unrated, WeaponStat } from './data.ts';
import { matchIcon } from './icons.ts';
import {
  CORNER_NAMES,
  RARITY_NAMES,
  STAT_NAMES,
  TOME_OF_STAT,
  UPGRADES,
  WEAPON_STAT_NAMES,
  closest,
} from './names.ts';
import { colourAt, isNear } from './picture.ts';
import type { Bar, Picture, Rgb } from './picture.ts';
import type { Card, OfferReading, ShrineCard, StatReading } from './reading.ts';
import {
  isAfterSpace,
  joinGlyphs,
  readLine,
  readNumber,
  region,
  rows,
  wholeNumber,
} from './text.ts';
import type { Glyph, Line, Region, Span } from './text.ts';

type CardScreen = Exclude<OfferReading['screen'], 'shrine'>;

const NUMBERS = new Set('0123456789');
const PRICES = new Set('0123456789,');
const LEVELS = new Set('LVNEW0123456789');

type Tint = 'green' | 'tan' | 'grey';
function tint({ rgb: [r, g, b] }: Glyph): Tint {
  if (g > r * 1.6 && g > b * 1.4) return 'green';
  return b < r * 0.8 ? 'tan' : 'grey';
}
/** What comes after the coin in front of a price. */
const afterCoin = (line: Line) =>
  wholeNumber(
    joinGlyphs(line.glyphs.slice(line.glyphs.map(tint).lastIndexOf('tan') + 1), Infinity),
  );

/** Splits "Crit Damage: 32% -> 52%" by colour. */
function statLine(line: Line, cap: number) {
  const { glyphs } = line;
  const tints = glyphs.map(tint);
  // a number has one colour, even if a thin 1 looks paler
  for (let i = 0, j; i < glyphs.length; i = j) {
    j = i + 1;
    while (j < glyphs.length && !isAfterSpace(glyphs, j, cap)) j++;
    if (tints.slice(i, j).filter((t) => t === 'green').length * 2 >= j - i)
      tints.fill('green', i, j);
  }
  const label: Glyph[] = [];
  const from: Glyph[] = [];
  const to: Glyph[] = [];
  for (const [i, g] of glyphs.entries()) {
    if (tints[i] === 'green') to.push(g);
    else if (tints[i] === 'tan' && !from.length) label.push(g);
    else from.push(g);
  }
  // the colon and other thin bits aren't part of the number
  const start = from.findIndex((g) => g.c !== ':' && (g.b - g.a >= cap * 0.3 || g.c === '1'));
  const number = start < 0 ? [] : from.slice(start);
  // the arrow comes after a space
  const arrow = number.findIndex((_, i) => isAfterSpace(number, i, line.cap));
  return {
    label: joinGlyphs(label, cap).replace(/[^A-Za-z ]+$/, ''),
    from: arrow > 0 ? number.slice(0, arrow) : number,
    to,
  };
}

function readStatLines<K extends Stat | WeaponStat>(
  im: Picture,
  cy: number,
  lines: readonly Span[],
  names: ReadonlyMap<string, K>,
): StatReading<K>[] {
  const { s } = im;
  const R = region(im, 826 * s, (cy - 62) * s, 1330 * s, (cy + 60) * s);
  return lines.flatMap((row) => {
    const line = readLine(R, row, 'alagard', 16.5 * s);
    const { label, from, to } = statLine(line, 16.5 * s);
    const stat = to.length ? closest(label, names, 0.6) : null;
    if (!stat) return [];
    const number = (glyphs: Glyph[]) => readNumber(R, row, glyphs, 'alagard', line.cap);
    return [{ k: stat.v, from: number(from), to: number(to) }];
  });
}

/** The text in the top right corner of a card: "LVL 2" -> 2 */
function readLevel(R: Region, row: Span): number | null {
  const line = readLine(R, row, 'alagard', 17.5 * R.im.s, LEVELS);
  if (!line.text.startsWith('L')) return null;
  const { glyphs, cap } = line;
  const digits = glyphs.findIndex((g, i) => {
    const before = glyphs[i - 1];
    return before !== undefined && g.a - before.b > cap * 0.3;
  });
  return digits > 0 ? readNumber(R, row, glyphs.slice(digits), 'alagard', cap) : null;
}

/** The small word above a name, like "Rare". */
function readWord<V>(R: Region, cap: number, names: ReadonlyMap<string, V>): V | null {
  const [row] = rows(R, 8 * R.im.s);
  const text = row ? readLine(R, row, 'alagard', cap).text : '';
  return closest(text, names, 0.55)?.v ?? null;
}

/** cy: the middle of the card in layout units. */
function readCard(im: Picture, cy: number, screen: CardScreen): Card | null {
  const { s } = im;
  const R = region(im, 826 * s, (cy - 62) * s, 1218 * s, (cy + 60) * s);
  const [title, ...lines] = rows(R, 9 * s);
  if (!title) return null;
  const hit = closest(readLine(R, title, 'alagard', 20.5 * s).text, UPGRADES, 0.6);
  if (!hit) return null;

  const corner = region(im, 640 * s, (cy - 80) * s, 850 * s, (cy - 54) * s);
  const rarity = readWord(corner, 16.5 * s, CORNER_NAMES) ?? 'Common';

  const right = region(im, 1190 * s, (cy - 74) * s, 1318 * s, (cy - 38) * s);
  const [rightRow] = rows(right, 9 * s);
  const { v: upgrade } = hit;
  if (upgrade.k === 'i') {
    const priced = screen === 'shop' && rightRow;
    return {
      ...upgrade,
      rarity,
      price: priced ? afterCoin(readLine(right, priced, 'alagard', 17.5 * s, NUMBERS)) : null,
      afford: priced ? R.hi > 205 : null, // what you can't afford is drawn darker
    };
  }
  const lvl = screen === 'level' && rightRow ? readLevel(right, rightRow) : null;
  const printed = screen === 'level' ? lines : [];
  if (upgrade.k === 'w')
    return { ...upgrade, rarity, lvl, stats: readStatLines(im, cy, printed, WEAPON_STAT_NAMES) };
  const stats = readStatLines(im, cy, printed, STAT_NAMES);
  // one misread letter turns HP Tome into XP Tome, so a name that isn't quite right gives way to the printed stat
  const byStat = hit.s < 1 && stats[0] ? TOME_OF_STAT.get(stats[0].k) : undefined;
  return { ...upgrade, n: byStat ?? upgrade.n, rarity, lvl, stats };
}

/** Where the middle of three cards usually is, in layout units. */
const THREE_CARDS = { level: [367, 544, 721], shop: [392, 569, 746], item: null } as const;
/** Middle of every card in layout units. Three cards have fixed places; fewer cards, or an item offer's text line, move them. */
function cardRows(im: Picture, screen: CardScreen): readonly number[] {
  const { s } = im;
  const x = Math.round(1315 * s);
  const usual = THREE_CARDS[screen];
  const out: number[] = [];
  let top = -1;
  let panel = 0; // rows of plain panel in a row
  for (let y = Math.round(245 * s); y < 850 * s; y++) {
    const colour = colourAt(im, x, y);
    const [hi, lo] = [Math.max(...colour), Math.min(...colour)];
    if (hi - lo < 5 && lo > 16 && hi < 34) {
      panel++;
      if (panel > 8 * s && top >= 0) {
        if (y - panel - top > 120 * s) out.push(top / s + 89);
        top = -1;
      }
    } else {
      if (top < 0 && panel > 8 * s) top = y;
      panel = 0;
    }
  }
  return usual && out.every((c) => usual.some((u) => Math.abs(u - c) < 7)) ? usual : out;
}

export interface Offers {
  offers: (Card | null)[];
  /** Middle of every offer in pixels. */
  ys: number[];
}
export function readCards(im: Picture, screen: CardScreen): Offers {
  const middles = cardRows(im, screen);
  return {
    offers: middles.map((cy) => readCard(im, cy, screen)),
    ys: middles.map((cy) => cy * im.s),
  };
}

export function readShrine(im: Picture, header: Bar): Offers {
  const { s } = im;
  const out: Offers = { offers: [], ys: [] };
  for (const dy of [230, 360.5, 491]) {
    const y = header.top + dy * s;
    const R = region(im, 688 * s, y - 20 * s, 1240 * s, y + 22 * s);
    const found = rows(R, 9 * s);
    const [first, last] = [found[0], found.at(-1)];
    if (!first || !last) continue;
    const row: Span = [first[0], last[1]];
    const { glyphs } = readLine(R, row, 'pixter', 20.5 * s);
    const amount = glyphs.filter((g) => tint(g) === 'green');
    const label = glyphs.filter((g) => tint(g) === 'tan');
    if (!amount.length || !label.length) continue;
    const stat = closest(joinGlyphs(label, 20 * s), STAT_NAMES, 0.6);

    const above = region(im, 690 * s, y - 54 * s, 860 * s, y - 30 * s);
    const card = (n: Stat): ShrineCard => ({
      k: 's',
      n,
      amt: readNumber(R, row, amount, 'pixter', 20.5 * s),
      rarity: readWord(above, 15.5 * s, RARITY_NAMES),
    });
    out.offers.push(stat && card(stat.v));
    out.ys.push(y);
  }
  return out;
}

const BOX: Rgb = [13, 13, 13];
/** The microwave's items: the dark box in the middle of the panel, up to seven in a row and centred when there are fewer. Its height depends on the number of rows. */
export function readMicrowave(im: Picture): {
  items: (ItemName | Unrated | null)[];
  price: number | null;
} {
  const { s } = im;
  const none = { items: [], price: null };
  const inBox = (x: number, y: number) => isNear(im, x, y, BOX, 3);
  const mid = 1000 * s;
  const wide = (y: number) => {
    for (let x = mid - 40 * s; x < mid + 40 * s; x += 2) if (!inBox(x, y)) return false;
    return true;
  };
  let top = Math.round(280 * s);
  while (top < 800 * s && !(wide(top) && wide(top + 6 * s))) top++;
  if (top >= 800 * s) return none;

  const y = top + 3 * s; // above the marker around the chosen item
  let left = mid;
  while (left > 620 * s && inBox(left - 1, y)) left--;
  let right = mid;
  while (right < 1380 * s && inBox(right + 1, y)) right++;
  let bottom = y;
  while (bottom < 850 * s && inBox(left + 4 * s, bottom + 1)) bottom++;

  // a short row stands in the middle, so see where its frames begin and end
  const firstRow = top + 60 * s;
  let a = left + 4 * s;
  let b = right - 4 * s;
  while (a < b && inBox(a, firstRow)) a++;
  while (b > a && inBox(b, firstRow)) b--;
  if (b - a < 60 * s) return none;

  const columns = Math.min(7, Math.round((b - a - 76 * s) / (88.6 * s)) + 1);
  const first = (a + b) / 2 - (88.6 * s * (columns - 1)) / 2;
  const items: (ItemName | Unrated | null)[] = [];
  for (let r = 0; top + (60 + 88.5 * r + 38) * s < bottom; r++)
    for (let c = 0; c < columns; c++) {
      const m = matchIcon(im, first + 88.6 * c * s, top + (60 + 88.5 * r) * s, 68 * s, 'i');
      if (r && m.s < 0.3) continue; // the last row may be shorter
      items.push(m.sure ? m.n : null);
    }

  const R = region(im, 900 * s, bottom + 20 * s, 1100 * s, bottom + 58 * s);
  const [row] = rows(R, 9 * s);
  return { items, price: row ? afterCoin(readLine(R, row, 'alagard', 17.5 * s, PRICES)) : null };
}
