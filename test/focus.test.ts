import assert from 'node:assert/strict';
import test from 'node:test';

import { newRun } from '../src/core/engine.ts';
import { focus } from '../src/core/focus.ts';
import { readHud } from '../src/core/hud.ts';
import type { Hud } from '../src/core/reading.ts';
import { must } from '../src/core/util.ts';
import { load, resize } from './picture.ts';
import { real } from './real.ts';

function hudOf(name: string, width: number) {
  const im = resize(load(name), width);
  return must(readHud(im, im), 'a run');
}

for (const width of [1920, 2560, 3840]) {
  real(`the screen while playing at ${width} pixels wide`, () => {
    const { below, ...hud } = hudOf('playing', width);
    const goal = 'Find the Boss Portal';
    const want = { time: 605, left: 434, gold: 724, price: 569, level: 29, hp: 1, goal };
    assert.deepEqual(hud, want);
    assert.ok(Math.abs(below - 380) < 4, `the panel goes under the goal, not at ${below}`);
  });
  real(`half health and no shield bar at ${width} pixels wide`, () => {
    const { below: _, hp, ...hud } = hudOf('playing-no-shield', width);
    assert.ok(Math.abs((hp ?? 0) - 96 / 196) < 0.015, `health is 96/196, not ${hp ?? 'unseen'}`);
    const goal = 'Find the Boss Portal';
    assert.deepEqual(hud, { time: 100, left: 499, gold: 99, price: 72, level: 6, goal });
  });
}
real('no focus panel outside a run', () => {
  const im = load('level-start');
  im.d.fill(200);
  assert.equal(readHud(im, im), null);
});
real('the open map hides the goal, and with it the focus panel', () => {
  const hud = hudOf('playing-map', 2560);
  assert.deepEqual([hud.time, hud.goal], [757, '']);
});

test('what to do first', () => {
  const S = newRun('CL4NK');
  const usual: Hud = {
    time: 300,
    left: 420,
    gold: 100,
    price: 300,
    level: 10,
    hp: 0.9,
    goal: 'Find the Boss Portal',
    below: 330,
  };
  const say = (change: Partial<Hud>, was?: string) => focus({ ...usual, ...change }, S, was).t;
  assert.equal(say({}), 'Charge shrines');
  assert.equal(say({ gold: 260 }), 'Break pots');
  assert.equal(say({ gold: 300 }), 'Open a chest');
  assert.equal(say({ left: 130 }), 'Go to the boss portal');
  assert.equal(say({ left: 50, gold: 900 }), 'Find the portal now', 'time beats gold');
  assert.equal(say({ left: 50, hp: 0.2 }), 'Get safe', 'staying alive beats everything');
  assert.equal(say({ hp: null }), 'Charge shrines', 'an unseen health bar is not an empty one');
  const jumpy = [say({ hp: 0.4 }, 'Get safe'), say({ hp: 0.4 })];
  assert.deepEqual(jumpy, ['Get safe', 'Charge shrines'], 'no jumping back and forth');
  assert.equal(say({ goal: 'Defeat the Boss' }), 'Fight the boss');
  assert.equal(say({ goal: 'Enter the Portal', left: 40 }), 'Enter the portal');
  assert.match(focus(usual, S).n, /^Open weapon slot: /);
  assert.equal(focus(usual, null).n, '');
});
