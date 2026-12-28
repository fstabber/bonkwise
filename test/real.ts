// Tests on the real game: pictures of it in test/fixtures, and its icons and letters from your own copy.
// Neither may be in this repository, so without them these tests are skipped. fake.test.ts covers the same steps with a stand-in.
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { findGame, loadGame } from '../src/core/assets.ts';
import type { Game } from '../src/core/assets.ts';
import { learn } from '../src/core/reader.ts';

const folder = findGame();
const loaded = folder ? loadGame(folder) : null;
if (loaded) learn(loaded);
const pictures = fs.existsSync(path.join(import.meta.dirname, 'fixtures', 'shop.png'));

/** A test that needs the game. */
export const game = (name: string, run: (game: Game) => void) =>
  test(name, { skip: loaded ? false : 'needs Megabonk' }, () => {
    if (loaded) run(loaded);
  });
/** A test that needs the game and pictures of it. */
export const real = (name: string, run: () => void) =>
  test(name, { skip: loaded && pictures ? false : 'needs Megabonk and pictures of it' }, run);
