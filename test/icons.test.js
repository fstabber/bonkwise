'use strict';
// From level 10, "LVL 15" wraps over the icon. Draws that over every weapon and tome and checks they are still recognised.
const test = require('node:test'), assert = require('node:assert');
const { image, matchIcon, ICONS } = require('../src/core/reader.js'), FONT = require('../src/core/data.json').fonts.alagard;
const glyph = c => ({ top: FONT[c][0], w: FONT[c][1], h: FONT[c][2], px: Buffer.from(FONT[c][3], 'base64') });

function slot(icon, s, ox, oy) {
  const W = Math.round(80 * s), im = image(W, W, Buffer.alloc(W * W * 3)), z = 54 * s, cap = 14.5 * s; im.s = s;
  const set = (x, y, r, g, b) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < W) im.d.set([r, g, b], 3 * (y * W + x)); };
  for (let i = 0; i < W * W; i++) im.d.set([33, 38, 36], 3 * i);
  for (let y = 0; y < z; y++) for (let x = 0; x < z; x++) { const q = 4 * ((y * 32 / z | 0) * 32 + (x * 32 / z | 0)); if (icon.px[q + 3] > 127) set(W / 2 + ox * s - z / 2 + x, W / 2 + oy * s - z / 2 + y, icon.px[q], icon.px[q + 1], icon.px[q + 2]); }
  for (const [text, base] of [['LVL', 52], ['15', 74]]) for (const shadow of [1.5 * s, 0]) {
    let cx = W / 2 - [...text].reduce((a, c) => a + glyph(c).w * cap + 2 * s, 0) / 2;
    for (const c of text) { const g = glyph(c), w = g.w * cap, h = g.h * cap; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g.px[(y * 16 / h | 0) * 16 + (x * 16 / w | 0)] > 127) { const v = shadow ? 0 : 240 - y / h * 40; set(cx + x + shadow, base * s - g.top * cap + y + shadow, v, v, v); } cx += w + 2 * s; }
  }
  return im;
}
for (const s of [.96, 1.28]) test(`icons under a two-line level, scale ${s}`, () => {
  let n = 0; const unread = [];
  for (const icon of ICONS.filter(i => i.k === 'w' || i.k === 't')) for (const [ox, oy] of [[0, 0], [1, -.6], [-.7, .8]]) {
    const im = slot(icon, s, ox, oy), at = im.w / 2, find = covered => matchIcon(im, at, at - s, 54 * s, [icon.k], false, covered); let m = find(true); if (!m.sure) m = find(false);
    n++; if (!m.sure) unread.push(icon.n); else assert.strictEqual(m.n, icon.n);
  }
  assert.ok(unread.length <= n * .02, `${unread.length} of ${n} unread: ${unread}`);
});
