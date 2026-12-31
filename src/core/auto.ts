// Infers whether the run is Doing fine, I keep dying, or Enemies won't die from recent HUD readings.
import type { Mode } from './engine.ts';
import type { Hud } from './reading.ts';

interface Sample {
  /** Stage clock in seconds. */
  readonly t: number;
  readonly hp: number | null;
}

/** Tracks recent health and level-up pace during a run. */
export class AutoMode {
  private samples: Sample[] = [];
  private lastTime = -1;
  private lastLevel: number | null = null;
  private lastLevelAt = 0;
  private lastHurtAt = -Infinity;
  private current: Mode = 'fine';

  get mode(): Mode {
    return this.current;
  }

  reset() {
    this.samples = [];
    this.lastTime = -1;
    this.lastLevel = null;
    this.lastLevelAt = 0;
    this.lastHurtAt = -Infinity;
    this.current = 'fine';
  }

  /** Updates the detected mode from one HUD reading and returns it. */
  update(hud: Hud): Mode {
    const { time, hp, level } = hud;
    // Stage clock jumped backwards or level dropped: a new run (or new stage) started.
    if (
      (this.lastTime >= 0 && time + 10 < this.lastTime) ||
      (this.lastLevel !== null && level !== null && level < this.lastLevel)
    ) {
      this.reset();
    }
    this.lastTime = time;

    if (level !== null) {
      if (this.lastLevel === null || level > this.lastLevel) {
        this.lastLevel = level;
        this.lastLevelAt = time;
      }
    }

    this.samples.push({ t: time, hp });
    // Keep a 30-second rolling window.
    while (this.samples.length > 1 && time - (this.samples[0]?.t ?? time) > 30) {
      this.samples.shift();
    }

    // 1. Dying check: low HP right now, or a sharp recent HP drop, or repeated dips.
    const recentHp = this.samples
      .filter((s) => s.hp !== null && time - s.t <= 12)
      .map((s) => s.hp ?? 1);
    const recentPeak = recentHp.length ? Math.max(...recentHp) : 1;
    const sharpDrop = hp !== null && recentPeak - hp >= 0.25 && hp < 0.7;
    const lowNow = hp !== null && hp < 0.5;
    const lowCount = this.samples.filter((s) => s.hp !== null && s.hp < 0.65).length;

    if (lowNow || sharpDrop || lowCount >= 6) {
      this.lastHurtAt = time;
      this.current = 'hurt';
      return this.current;
    }

    // Hysteresis: stay in "hurt" until health recovers for at least 18 seconds.
    if (this.current === 'hurt') {
      if (hp !== null && hp >= 0.75 && time - this.lastHurtAt >= 18) this.current = 'fine';
      else return this.current;
    }

    // 2. Slow-killing check: healthy, past the opening 2 minutes, and XP/level pace has stalled.
    const drySpell = this.lastLevel !== null ? time - this.lastLevelAt : 0;
    const lowPace = this.lastLevel !== null && time >= 180 && this.lastLevel / (time / 60) < 2.2;
    if (time >= 120 && (drySpell >= 45 || lowPace)) {
      this.current = 'slow';
      return this.current;
    }

    if (this.current === 'slow' && drySpell < 20 && !lowPace) {
      this.current = 'fine';
    }

    return this.current;
  }
}
