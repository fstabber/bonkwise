// One screenshot in, badges out.
import { createHash } from 'node:crypto';

import type { Badges } from './advice.ts';
import { advise, microwave } from './advisor.ts';
import type { Run } from './advisor.ts';
import type { ItemName } from './data.ts';
import type { Mode } from './engine.ts';
import { iconOf } from './icons.ts';
import { HEADER } from './picture.ts';
import type { Picture, Pixels } from './picture.ts';
import { read } from './reader.ts';
import { byteAt } from './util.ts';

/** Changes whenever the text on the cards does. */
export function fingerprint(im: Picture): string {
  const { s, w, d } = im;
  const hash = createHash('md5');
  const x0 = Math.round(826 * s);
  const x1 = Math.round(1320 * s);
  for (let y = Math.round(250 * s); y < 810 * s && y < im.h; y += 3)
    hash.update(d.subarray(3 * (y * w + x0), 3 * (y * w + x1)));
  return hash.digest('hex');
}

/** Top edge of the offer panel's header inside the thin strip x 1300, y 60-420 (layout units), or -1. */
export function headerTop(strip: Pixels, s: number): number {
  const [r, g, b] = HEADER;
  let run = 0;
  let longest = 0;
  let top = -1;
  for (let y = 0; y < strip.h; y++) {
    const i = 3 * y * strip.w;
    const green =
      Math.abs(byteAt(strip.d, i) - r) < 7 &&
      Math.abs(byteAt(strip.d, i + 1) - g) < 7 &&
      Math.abs(byteAt(strip.d, i + 2) - b) < 7;
    run = green ? run + 1 : 0;
    if (run > longest) {
      longest = run;
      top = y - run + 1;
    }
  }
  return longest > 40 * s ? top : -1;
}

/** An item's icon as 32x32 RGBA in base64. */
const picture = (n: ItemName) => {
  const icon = iconOf(n);
  return icon ? { pic: Buffer.from(icon.px).toString('base64') } : {};
};

export interface Look {
  /** Every offer could be read, so there is no need to look again. */
  all: boolean;
  /** null: nothing could be read. */
  badges: Badges | null;
}
/** Reads the offers and rates them. Null when no offer screen is open. */
export function look(im: Picture, run: Run, mode: Mode): Look | null {
  const r = read(im);
  if (!r) return null;
  const { s } = im;
  const names = r.screen === 'microwave' ? r.items : r.offers;
  const good = names.filter((x) => x !== null).length;
  if (!good) return { all: false, badges: null };
  const place = {
    kind: 'badges',
    w: im.w,
    x: Math.round(r.right + 10 * s),
    x2: Math.round(Math.max(r.right + 160 * s, 1584 * s)),
  } as const;
  const headY = Math.round(200 * s);

  if (r.screen === 'microwave') {
    // no cards to stand beside: badges with the item's picture instead
    const { cards, head } = microwave(run, r, mode);
    const rows = [400, 610, 770];
    const badges = cards.map(({ icon, ...c }, i) => ({
      ...c,
      y: Math.round((rows[i] ?? 0) * s),
      ...(icon ? picture(icon) : {}),
    }));
    return {
      all: good === names.length,
      badges: { ...place, head, headY, pad: 170, cards: badges },
    };
  }

  const { cards, head } = advise(run, r, mode);
  const badges = cards.map((c, i) => ({ ...c, y: Math.round(r.ys[i] ?? 0) }));
  const above = r.screen === 'shrine' ? Math.round((badges[0]?.y ?? 0) - 130 * s) : headY;
  return {
    all: good === names.length && (good === 3 || r.screen === 'item'),
    badges: { ...place, head, headY: above, pad: 110, cards: badges },
  };
}
