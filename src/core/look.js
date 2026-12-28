'use strict';
// One screenshot in, badges out.
const crypto = require('crypto');
const R = require('./reader.js'), A = require('./advisor.js');

/** Changes whenever the text on the cards does. */
function fingerprint(im) {
  const h = crypto.createHash('md5'), s = im.s;
  for (let y = Math.round(250 * s); y < 810 * s && y < im.h; y += 3) h.update(im.d.subarray(3 * (y * im.w + Math.round(826 * s)), 3 * (y * im.w + Math.round(1320 * s))));
  return h.digest('hex');
}
/** Top edge of the offer panel's header inside the thin strip x 1300, y 60-420 (layout units), or -1. */
function headerTop(strip, s) {
  let n = 0, best = 0, top = -1;
  for (let y = 0; y < strip.h; y++) { const i = 3 * y * strip.w; if (Math.abs(strip.d[i] - 42) < 7 && Math.abs(strip.d[i + 1] - 73) < 7 && Math.abs(strip.d[i + 2] - 61) < 7) { if (++n > best) { best = n; top = y - n + 1; } } else n = 0; }
  return best > 40 * s ? top : -1;
}
/** An item's icon as 32x32 RGBA in base64. */
const picture = n => { const i = R.ICONS.find(x => x.k === 'i' && x.n === n); return i && Buffer.from(i.px).toString('base64'); };
/** Reads the offers and rates them. Positions are in pixels from the top left of the game. Null when no offer screen is open. */
function look(im, run, mode) {
  const r = R.read(im); if (!r) return null;
  const good = r.offers.filter(o => o && o.n).length; if (!good) return { good, all: false };
  const all = good === r.offers.length && (good === 3 || r.screen === 'item'), s = im.s;
  if (r.screen === 'microwave') { // no cards to stand beside: badges with the item's picture instead
    const m = A.microwave(run, r, mode), cards = m.cards.map((c, i) => ({ ...c, y: Math.round([400, 610, 770][i] * s), pic: c.icon && picture(c.icon) }));
    return { good, all: good === r.offers.length, out: { w: im.w, x: Math.round(r.right + 10 * s), x2: Math.round(Math.max(r.right + 160 * s, 1584 * s)), head: m.head, headY: Math.round(200 * s), pad: 170, cards } };
  }
  const a = A.advise(run, r, mode);
  const cards = a.cards.map((c, i) => ({ ...c, y: Math.round(r.offers[i] ? r.offers[i].y : r.ys[i]) }));
  return { good, all, out: { w: im.w, x: Math.round(r.right + 10 * s), x2: Math.round(Math.max(r.right + 160 * s, 1584 * s)), head: a.head, headY: Math.round(r.screen === 'shrine' ? cards[0].y - 130 * s : 200 * s), cards } };
}
module.exports = { look, fingerprint, headerTop };
