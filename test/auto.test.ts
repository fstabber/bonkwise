import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AutoMode } from '../src/core/auto.ts';
import type { Hud } from '../src/core/reading.ts';

const hud = (time: number, hp: number | null, level: number | null): Hud => ({
  time,
  left: 300,
  gold: 100,
  price: 120,
  level,
  hp,
  goal: 'Find the boss',
  below: 330,
});

describe('AutoMode', () => {
  it('switches to hurt on low HP or a sharp drop and recovers after staying healthy', () => {
    const auto = new AutoMode();
    assert.equal(auto.update(hud(30, 0.95, 3)), 'fine');
    assert.equal(auto.update(hud(35, 0.45, 3)), 'hurt');
    // Hysteresis keeps hurt while recovering for <18s
    assert.equal(auto.update(hud(45, 0.85, 4)), 'hurt');
    // Recovers once healthy for 18+ seconds
    assert.equal(auto.update(hud(54, 0.85, 4)), 'fine');
  });

  it('switches to slow when healthy but leveling stalls past 2 minutes', () => {
    const auto = new AutoMode();
    assert.equal(auto.update(hud(90, 0.95, 8)), 'fine');
    assert.equal(auto.update(hud(136, 0.95, 8)), 'slow');
    // Recovers after leveling up again
    assert.equal(auto.update(hud(140, 0.95, 9)), 'fine');
  });

  it('resets when a new run starts', () => {
    const auto = new AutoMode();
    assert.equal(auto.update(hud(60, 0.3, 5)), 'hurt');
    assert.equal(auto.update(hud(5, 1.0, 1)), 'fine');
  });
});
