import assert from 'node:assert/strict';

import { create } from '../src/core/advisor.ts';
import { look } from '../src/core/look.ts';
import type { Picture } from '../src/core/picture.ts';
import { read } from '../src/core/reader.ts';
import type { Reading } from '../src/core/reading.ts';
import { must } from '../src/core/util.ts';

/** The kind of reading a screen gives. */
type With<S, R = Reading> = R extends Reading
  ? [S & R['screen']] extends [never]
    ? never
    : R
  : never;

/** Reads a picture that has to show a certain screen. */
export function readAs<S extends Reading['screen']>(im: Picture, ...screens: S[]): With<S> {
  const r = must(read(im), 'an offer screen');
  const is = (x: Reading): x is With<S> => screens.some((s) => s === x.screen);
  if (!is(r)) assert.fail(`this is ${r.screen}, not ${screens.join(' or ')}`);
  return r;
}
/** The badges for a picture, on a new run. */
export function badgesFor(im: Picture) {
  const { all, badges } = must(look(im, create(), 'fine'), 'an offer screen');
  return { all, ...must(badges, 'badges') };
}
