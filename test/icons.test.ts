// From level 10, "LVL 15" wraps over the icon. Draws that over every weapon and tome and checks they are still recognised.
import assert from 'node:assert/strict';

import { matchIcon } from '../src/core/icons.ts';
import type { Icon } from '../src/core/icons.ts';
import { image } from '../src/core/picture.ts';
import type { Picture } from '../src/core/picture.ts';
import type { Letter } from '../src/core/text.ts';
import { byteAt, must, sum } from '../src/core/util.ts';
import { game } from './real.ts';

/** A slot with the icon a little off its place. */
function slot(icon: Icon, letters: readonly Letter[], s: number, ox: number, oy: number): Picture {
  const side = Math.round(80 * s);
  const { d } = image(side, side, Buffer.alloc(side * side * 3));
  const set = (px: number, py: number, colour: readonly number[]) => {
    const [x, y] = [Math.round(px), Math.round(py)];
    if (x >= 0 && y >= 0 && x < side && y < side) d.set(colour, 3 * (y * side + x));
  };
  for (let i = 0; i < side * side; i++) d.set([33, 38, 36], 3 * i);

  const size = 54 * s;
  const [left, top] = [side / 2 + ox * s - size / 2, side / 2 + oy * s - size / 2];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const q = 4 * (Math.trunc((y * 32) / size) * 32 + Math.trunc((x * 32) / size));
      if (byteAt(icon.px, q + 3) > 127) set(left + x, top + y, [...icon.px.subarray(q, q + 3)]);
    }

  const cap = 14.5 * s;
  const gap = 2 * s;
  const lines = [
    { text: 'LVL', base: 52 },
    { text: '15', base: 74 },
  ];
  for (const { text, base } of lines)
    for (const shadow of [1.5 * s, 0]) {
      const glyphs = Array.from(text, (c) =>
        must(
          letters.find((g) => g.c === c),
          `the letter ${c}`,
        ),
      );
      let at = side / 2 - sum(glyphs.map((g) => g.w * cap + gap)) / 2;
      for (const g of glyphs) {
        const [w, h] = [g.w * cap, g.h * cap];
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const ink = Math.trunc((y * 16) / h) * 16 + Math.trunc((x * 16) / w);
            if (byteAt(g.px, ink) <= 127) continue;
            const light = shadow ? 0 : 240 - (y / h) * 40;
            set(at + x + shadow, base * s - g.top * cap + y + shadow, [light, light, light]);
          }
        at += w + gap;
      }
    }
  return { w: side, h: side, d, s };
}

for (const s of [0.96, 1.28])
  game(`icons under a two-line level, scale ${s}`, ({ icons, fonts }) => {
    const unread: string[] = [];
    let n = 0;
    for (const icon of [...icons.w, ...icons.t])
      for (const [ox, oy] of [
        [0, 0],
        [1, -0.6],
        [-0.7, 0.8],
      ] as const) {
        const im = slot(icon, fonts.alagard, s, ox, oy);
        const middle = im.w / 2;
        const find = (covered: boolean) =>
          matchIcon(im, middle, middle - s, 54 * s, icon.k, covered);
        let m = find(true);
        if (!m.sure) m = find(false);
        n++;
        if (m.sure) assert.equal(m.n, icon.n);
        else unread.push(icon.n);
      }
    assert.ok(unread.length <= n * 0.02, `${unread.length} of ${n} unread: ${unread.join()}`);
  });
