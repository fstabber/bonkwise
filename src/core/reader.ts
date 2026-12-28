// Reads Megabonk's offer screens from a screenshot.
import { readCards, readMicrowave, readShrine } from './cards.ts';
import { learnIcons } from './icons.ts';
import type { Icons } from './icons.ts';
import { closest } from './names.ts';
import { readButtons, readGold, readInventory, readLevel, readStats } from './panels.ts';
import { headerAt, isHeader } from './picture.ts';
import type { Bar, Picture } from './picture.ts';
import type { Places, Reading, Surroundings } from './reading.ts';
import { learnFonts, mainRow, readLine, region } from './text.ts';
import type { Fonts } from './text.ts';

/** Takes the game's icons and letters, from assets.ts. Nothing can be read before this. */
export function learn({ icons, fonts }: { icons: Icons; fonts: Fonts }): void {
  learnIcons(icons);
  learnFonts(fonts);
}

type Screen = Reading['screen'];
/** Titles of the panels. item: from a Moai, one to three cards. */
const TITLES: ReadonlyMap<string, Screen> = new Map([
  ['upgradeoffers', 'level'],
  ['shadyguyshop', 'shop'],
  ['chargeshrine', 'shrine'],
  ['itemoffers', 'item'],
  ['microwave', 'microwave'],
]);

/** Which offer screen is open. */
export function detect(im: Picture): { screen: Screen; header: Bar } | null {
  const { s } = im;
  const header = headerAt(im, 1300, 60, 420);
  if (!header) return null;
  let left = 1300 * s;
  while (left > 540 * s && isHeader(im, left, header.bottom - 3)) left--;
  const R = region(im, left + 14 * s, header.top + 3 * s, 1290 * s, header.bottom - 3 * s);
  const row = mainRow(R, 10 * s);
  if (!row) return null;
  let best: { v: Screen; s: number } | null = null;
  for (const cap of [19 * s, 21 * s]) {
    const found = closest(readLine(R, row, 'alagard', cap).text, TITLES, 0.55);
    if (found && found.s > (best?.s ?? 0)) best = found;
  }
  return best && { screen: best.v, header };
}

/** Right edge of the panel, in pixels. */
function panelRight(im: Picture, header: Bar): number {
  let right = 0;
  for (const f of [0.3, 0.4, 0.5, 0.6, 0.7]) {
    const y = header.top + (header.bottom - header.top) * f;
    let x = Math.round(1575 * im.s);
    while (x > 1300 * im.s && !isHeader(im, x, y)) x--;
    right = Math.max(right, x);
  }
  return right + 8 * im.s;
}

/** Everything on an offer screen; null when none is open. */
export function read(im: Picture): Reading | null {
  const found = detect(im);
  if (!found) return null;
  const { screen, header } = found;
  const around: Surroundings & Pick<Places, 'right'> = {
    stats: readStats(im),
    inv: readInventory(im),
    gold: readGold(im),
    level: readLevel(im),
    right: panelRight(im, header),
  };
  if (screen === 'shrine') return { ...around, screen, ...readShrine(im, header), buttons: {} };
  around.right = Math.max(1386 * im.s, around.right);
  if (screen === 'microwave') return { ...around, screen, ...readMicrowave(im), ys: [] };
  const buttons = screen === 'shop' ? {} : readButtons(im);
  return { ...around, screen, ...readCards(im, screen), buttons };
}
