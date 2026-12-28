import assert from 'node:assert/strict';

import { read } from '../src/core/reader.ts';
import { load } from './picture.ts';
import { real } from './real.ts';

real('no offer screen, no reading', () => {
  const im = load('shop');
  im.d.fill(120);
  assert.equal(read(im), null);
});
