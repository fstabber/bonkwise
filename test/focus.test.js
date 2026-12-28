'use strict';
const test = require('node:test'), assert = require('node:assert');
const { real } = require('./real.js'), { load, resize } = require('./picture.js'), { readHud } = require('../src/core/reader.js'), { focus } = require('../src/core/focus.js'), E = require('../src/core/engine.js');

for (const width of [1920, 2560, 3840]) real(`the screen while playing at ${width} pixels wide`, () => {
  const im = resize(load('playing'), width), { below, ...hud } = readHud(im, im);
  assert.deepStrictEqual(hud, { time: 605, left: 434, gold: 724, price: 569, level: 29, hp: 1, goal: 'Find the Boss Portal' });
  assert.ok(Math.abs(below - 380) < 4, 'the panel goes under the goal, not at ' + below);
});
for (const width of [1920, 2560, 3840]) real(`half health and no shield bar at ${width} pixels wide`, () => {
  const im = resize(load('playing-no-shield'), width), { below, ...hud } = readHud(im, im);
  assert.ok(Math.abs(hud.hp - 96 / 196) < .015, `health is 96/196, not ${hud.hp}`); delete hud.hp;
  assert.deepStrictEqual(hud, { time: 100, left: 499, gold: 99, price: 72, level: 6, goal: 'Find the Boss Portal' });
});
real('no focus panel outside a run', () => { const im = load('level-start'); im.d.fill(200); assert.strictEqual(readHud(im, im), null); });
test('what to do first', () => {
  const S = E.newRun('CL4NK'), usual = { time: 300, left: 420, gold: 100, price: 300, level: 10, hp: .9, goal: 'Find the Boss Portal' }, say = (change, was) => focus({ ...usual, ...change }, S, was).t;
  assert.strictEqual(say({}), 'Charge shrines');
  assert.strictEqual(say({ gold: 260 }), 'Break pots');
  assert.strictEqual(say({ gold: 300 }), 'Open a chest');
  assert.strictEqual(say({ left: 130 }), 'Go to the boss portal');
  assert.strictEqual(say({ left: 50, gold: 900 }), 'Find the portal now', 'time beats gold');
  assert.strictEqual(say({ left: 50, hp: .2 }), 'Get safe', 'staying alive beats everything');
  assert.strictEqual(say({ hp: null }), 'Charge shrines', 'an unseen health bar is not an empty one');
  assert.deepStrictEqual([say({ hp: .4 }, 'Get safe'), say({ hp: .4 })], ['Get safe', 'Charge shrines'], 'no jumping back and forth');
  assert.strictEqual(say({ goal: 'Defeat the Boss' }), 'Fight the boss');
  assert.strictEqual(say({ goal: 'Enter the Portal', left: 40 }), 'Enter the portal');
  assert.match(focus(usual, S).n, /^Open weapon slot: /); assert.strictEqual(focus(usual, null).n, '');
});
real('the open map hides the goal, and with it the focus panel', () => { const im = resize(load('playing-map'), 2560), hud = readHud(im, im); assert.deepStrictEqual([hud.time, hud.goal], [757, '']); });
