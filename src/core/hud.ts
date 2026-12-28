// Reads the screen while you play.
import { readLevel } from './panels.ts';
import { colourAt } from './picture.ts';
import type { Picture } from './picture.ts';
import type { Hud } from './reading.ts';
import { readLine, region, rows, wholeNumber } from './text.ts';
import type { FontName } from './text.ts';

const CLOCK = new Set('0123456789:');
const GOLD = new Set('0123456789,');

/** An area with one line of text, and the height of its capital letters. In layout units. */
interface Field {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  cap: number;
  font?: FontName;
  only?: ReadonlySet<string>;
}
function textIn(im: Picture, { x0, y0, x1, y1, cap, font = 'alagard', only }: Field): string {
  const { s } = im;
  const R = region(im, x0 * s, y0 * s, x1 * s, y1 * s, true);
  const [row] = rows(R, cap * 0.5 * s);
  if (!row) return '';
  const { text, cost } = readLine(R, row, font, cap * s, only);
  return cost < 0.55 ? text : '';
}

/** "1:40" -> 100 */
function seconds(text: string): number | null {
  const m = /^(\d{1,2}):(\d\d)(?:\D|$)/.exec(text);
  return m ? 60 * Number(m[1]) + Number(m[2]) : null;
}
/** The number at the end, without the coin in front of it. */
const amount = (text: string) =>
  wholeNumber(/(?:\d{1,3}(?:[,.]\d{3})*|\d+)$/.exec(text)?.[0] ?? '');

/** Health from 0 to 1, or null when no health bar is in sight. The bar moves down when there is a shield bar above it. */
function readHealth(side: Picture): number | null {
  const red = (x: number, y: number) => {
    const [r, g, b] = colourAt(side, Math.round(x * side.s), Math.round(y * side.s));
    return r > 150 && g < 60 && b < 60;
  };
  for (let y = 98, n = 0; y < 200; y++) {
    n = red(22, y) && red(24, y) ? n + 1 : 0;
    if (n < 20) continue; // the bar is about 30 high
    let end = 19;
    // near its top, above most of the numbers, which cover part of it
    for (let x = 19; x <= 278; x++) if (red(x, y - 13)) end = x;
    return Math.round(((end - 18) / 260) * 100) / 100;
  }
  return null;
}

/** The game's own goal sits in a black box under the tomes. */
function readGoal(side: Picture): Pick<Hud, 'goal' | 'below'> {
  const { s } = side;
  let start = -1;
  for (let y = Math.round(190 * s); y < 470 * s; y++) {
    const dark = Math.max(...colourAt(side, Math.round(27 * s), y)) < 8;
    if (dark && start < 0) start = y;
    if (dark || start < 0) continue;
    if (y - start > 38 * s) {
      const box = { x0: 66, y0: start / s + 4, x1: 356, y1: y / s - 4 };
      const goal = textIn(side, { ...box, cap: 17, font: 'pixter' });
      return { goal: goal || '?', below: y / s + 12 };
    }
    start = -1;
  }
  return { goal: '', below: 330 };
}

/** Null when this isn't a run. top: the strip along the top, side: the left edge. Both start in the corner, so the same coordinates work. */
export function readHud(top: Picture, side: Picture): Hud | null {
  const time = seconds(textIn(top, { x0: 56, y0: 42, x1: 170, y1: 82, cap: 17.5, only: CLOCK }));
  if (time === null) return null;
  const left = textIn(top, { x0: 900, y0: 40, x1: 1100, y1: 92, cap: 24, only: CLOCK });
  const gold = textIn(top, { x0: 415, y0: 45, x1: 545, y1: 82, cap: 17, only: GOLD });
  const price = textIn(top, { x0: 1640, y0: 42, x1: 1722, y1: 82, cap: 17, only: GOLD });
  return {
    time,
    left: seconds(left),
    gold: amount(gold),
    price: amount(price),
    level: readLevel(top),
    hp: readHealth(side),
    ...readGoal(side),
  };
}
