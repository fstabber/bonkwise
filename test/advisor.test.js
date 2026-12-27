'use strict';
const test = require('node:test'), assert = require('node:assert');
const { create, advise } = require('../src/core/advisor.js');

const slots = a => a.map(([n, l]) => ({ n, l }));
const inv = (weapons, tomes = []) => ({ weapons: slots(weapons), tomes: slots(tomes), items: [], slotsW: 2, slotsT: 2 });
const card = (k, n, st = [], more = {}) => ({ k, n, rarity: 'Common', stats: st.map(([s, from, to]) => ({ k: s, from, to })), ...more });
const see = (run, build, offers, more = {}) => advise(run, { screen: 'level', inv: build, stats: { g: { dmg: 1.4, cc: .23, proj: 2 } }, gold: 50, refresh: 0, offers, ...more }, 'fine');
const build = run => run.S.weapons.map(w => `${w.n} ${w.l}`).join();

test('upgrades you take are remembered', () => {
  const run = create(), a = see(run, inv([['Revolver', 2]]), [card('w', 'Revolver', [['cd', .32, .52], ['cc', .05, .15]]), card('t', 'Quantity Tome', [['proj', 2, 3]]), card('w', 'Aura')]);
  assert.strictEqual(a.cards.filter(c => c.best).length, 1); assert.strictEqual(run.S.weapons[0].st.cd, .32);
  see(run, inv([['Revolver', 3]]), [card('t', 'Damage Tome', [['dmg', 1.4, 1.48]]), null, null]); assert.strictEqual(run.S.weapons[0].st.cd, .52);
  see(run, inv([['Revolver', 5]]), [card('t', 'Damage Tome'), null, null]); assert.ok(run.S.weapons[0].st.dmg > 5, 'missed levels are estimated');
});
test('a new run starts fresh, and the character follows the first weapon', () => {
  const run = create(); see(run, inv([['Revolver', 5], ['Aura', 2]]), [card('t', 'Luck Tome'), null, null]);
  see(run, inv([['Revolver', 1]]), [card('t', 'Luck Tome'), null, null]); assert.strictEqual(build(run), 'Revolver 1');
  see(run, inv([['Bow', 1]]), [card('t', 'Luck Tome'), null, null]); assert.strictEqual(run.S.char, 'Robinette');
});
test('an owned weapon is never called new, even when its slot cannot be read', () => {
  const run = create(), agility = card('t', 'Agility Tome', [['move', .63, .78]], { lvl: 4 });
  const a = see(run, inv([[null, 15], ['Aegis', 3]]), [agility, card('w', 'Revolver', [['ps', 2.9, 3.3]], { lvl: 15 }), card('w', 'Aegis', [['proj', 2, 3]], { lvl: 3 })]);
  assert.strictEqual(build(run), 'Revolver 15,Aegis 3'); assert.strictEqual(run.S.char, 'CL4NK'); assert.ok(!a.cards.some(c => c.s === 'New weapon'));
  see(run, inv([[null, 16], ['Aegis', 3]]), [agility, null, null]); assert.strictEqual(build(run), 'Revolver 16,Aegis 3', 'remembered from last time');
  see(run, inv([['Aegis', 3]]), [card('w', 'Revolver', [['ps', 2.9, 3.3]], { lvl: 15 }), null, null]); assert.strictEqual(build(run), 'Aegis 3,Revolver 15', 'added from the card');
});
test('a misread digit does not become a huge upgrade', () => {
  for (const st of [['size', 1.15, 1.33], ['size', 1.15, 3.33], ['size', 3.15, 1.33], ['size', 1.15, null], ['size', null, 1.33]]) {
    const run = create(); see(run, inv([['Revolver', 1], ['Aegis', 5]]), [card('w', 'Aegis', [st], { rarity: 'Uncommon', lvl: 5 }), null, null]);
    assert.deepStrictEqual([run.S.weapons[1].st.size, run.last.Aegis.size], [1.15, .18], String(st));
  }
});
test('headlines and unreadable cards', () => {
  const one = inv([['Revolver', 1]]), weak = [card('t', 'Silver Tome', [['silver', 1, 1.12]]), card('t', 'Knockback Tome', [['kb', 1, 1.2]]), card('t', 'Golden Tome', [['gold', 1, 1.12]])];
  assert.strictEqual(see(create(), one, weak, { refresh: 2 }).head, 'Refresh first');
  const a = see(create(), one, [weak[0], null, card('i', 'Pumpkin', [], { unknown: true })], { refresh: 2 }); assert.deepStrictEqual([a.head, a.cards[1].t, a.cards[2].s], ['', '?', 'Not in my data yet']);
  const pricey = n => card('i', n, [], { price: 175, afford: false }); const s = see(create(), one, [pricey('Big Bonk'), pricey('Giant Fork'), pricey('Key')], { screen: 'shop', gold: 20 }); assert.deepStrictEqual([s.head, s.cards[1].n], ['Leave for now', '155 more gold']);
});
