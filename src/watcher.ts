// Runs in its own process. Watches the game's window and tells main.ts what to show.
// Pictures of the game stay in memory. Only the current run is saved, as text.
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import type { FocusPanel, ProgressPanel, ProgressSummary } from './core/advice.ts';
import { create } from './core/advisor.ts';
import type { Run } from './core/advisor.ts';
import { findGame, loadGame } from './core/assets.ts';
import type { Game } from './core/assets.ts';
import { AutoMode } from './core/auto.ts';
import { loadCatalog } from './core/catalog.ts';
import type { Catalog } from './core/catalog.ts';
import type { Mode } from './core/engine.ts';
import { focus } from './core/focus.ts';
import { readHud } from './core/hud.ts';
import { fingerprint, headerTop, look } from './core/look.ts';
import { image } from './core/picture.ts';
import type { Picture } from './core/picture.ts';
import { buildProgress } from './core/progress.ts';
import { learn } from './core/reader.ts';
import { findLiveFile, findSaveDir, loadLiveSave, loadSave, saveStamp } from './core/save.ts';
import { parseRun } from './core/saved.ts';
import { must } from './core/util.ts';
import type { FromWatcher, PlacedAdvice, ToWatcher } from './messages.ts';
import { loadPlatform } from './platform/platform.ts';
import type { GameWindow, Platform } from './platform/platform.ts';
import { isModeSetting } from './settings.ts';
import type { ModeSetting } from './settings.ts';

const port = process.parentPort;
const tell = (message: FromWatcher) => port.postMessage(message);
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

// Linux: window class (Proton uses the Steam app number). Windows: program name.
const { BONKWISE_GAME } = process.env;
const GAME = BONKWISE_GAME ? new RegExp(BONKWISE_GAME, 'i') : /^(?:megabonk|steam_app_3405340)/i;

interface Options {
  saveFile: string;
  /** Our own window. */
  overlay: number;
  mode: ModeSetting;
  focus: boolean;
  progress: boolean;
}

class Watcher {
  private readonly platform: Platform;
  private readonly saveFile: string;
  private readonly configDir: string;
  private readonly run: Run;
  private readonly auto = new AutoMode();
  private modeSetting: ModeSetting;
  private lastDetected: Mode = 'fine';
  private focusOn: boolean;
  private progressOn: boolean;
  private catalog: Catalog | null = null;
  private saveDir: string | null = null;
  private lastSaveStamp = '';
  private cachedProgress: ProgressSummary | null = null;
  /** Rate the same offers again: the mode has changed. */
  private again = false;
  /** What is on the screen now, as text. */
  private shown = 'null';
  /** The last headline of the focus panel. */
  private headline = '';
  /** Where the offer panel was a moment ago, or -1. */
  private top = -1;
  /** The offers that have been rated already. */
  private print = '';
  private tries = 0;
  /** When the screen was last read while playing, and how often in a row that failed. */
  private lookedAt = 0;
  private missed = 0;

  constructor(
    platform: Platform,
    { saveFile, overlay, mode, focus: focusOn, progress: progressOn }: Options,
  ) {
    this.platform = platform;
    this.saveFile = saveFile;
    this.configDir = path.dirname(saveFile);
    this.modeSetting = mode;
    this.focusOn = focusOn;
    this.progressOn = progressOn;
    this.run = this.load();
    platform.prepareOverlay(overlay);
  }

  setCatalog(catalog: Catalog | null) {
    this.catalog = catalog;
    this.saveDir = catalog ? findSaveDir() : null;
  }

  private load(): Run {
    try {
      return parseRun(fs.readFileSync(this.saveFile, 'utf8'));
    } catch {
      return create(); // the first start
    }
  }
  private save() {
    try {
      fs.writeFileSync(this.saveFile, JSON.stringify(this.run));
    } catch {
      // the advice still works without it
    }
  }
  private show(advice: PlacedAdvice | null) {
    const text = JSON.stringify(advice);
    if (text === this.shown) return;
    this.shown = text;
    tell({ type: 'show', advice });
  }

  private activeMode(): Mode {
    return this.modeSetting === 'auto' ? this.auto.mode : this.modeSetting;
  }

  receive(message: ToWatcher) {
    switch (message.type) {
      case 'mode':
        this.modeSetting = message.mode;
        this.again = true;
        break;
      case 'focus':
        this.focusOn = message.focus === 'on';
        break;
      case 'progress':
        this.progressOn = message.progress === 'on';
        break;
    }
  }

  private grab(g: GameWindow, x: number, y: number, w: number, h: number): Picture | null {
    const p = this.platform.grab(g, x, y, w, h);
    return p && image(p.w, p.h, p.d);
  }

  /** What the HUD shows while you play: a focus panel, an open map (Tab), or null outside a run. */
  private playing(g: GameWindow): { kind: 'focus'; panel: FocusPanel } | { kind: 'map' } | null {
    const s = g.w / 2000;
    const top = this.platform.grab(g, 0, 0, g.w, Math.round(95 * s));
    const height = Math.min(g.h, Math.round(470 * s));
    const side = this.platform.grab(g, 0, 0, Math.round(360 * s), height);
    if (!top || !side) return null;
    const hud = readHud({ ...top, s }, { ...side, s });
    if (!hud) return null; // no stage clock: in a menu, not in a run
    if (!hud.goal) return { kind: 'map' }; // stage clock visible, goal covered (Tab map open)
    const detected = this.auto.update(hud);
    if (detected !== this.lastDetected) {
      this.lastDetected = detected;
      tell({ type: 'detected', mode: detected });
    }
    const { S } = this.run;
    // otherwise the build is from an earlier run
    const same = S && hud.time > 20 && hud.level !== null && hud.level + 1 >= S.lvl;
    const advice = focus(hud, same ? S : null, this.headline);
    this.headline = advice.t;
    const [x, y] = [Math.round(21 * s), Math.round(hud.below * s)];
    return { kind: 'focus', panel: { kind: 'focus', focus: advice, w: g.w, x, y } };
  }
  /** The menu progression panel, preferring live in-memory state when bonkwise-bridge is active. */
  private menuProgress(g: GameWindow): ProgressPanel | null {
    if (!this.progressOn || !this.catalog) return null;
    const live = findLiveFile(this.configDir);
    let stamp = '';
    if (live) {
      stamp = `live:${live.stamp}`;
    } else {
      this.saveDir ??= findSaveDir();
      if (!this.saveDir) return null;
      stamp = `save:${saveStamp(this.saveDir)}`;
    }
    if (stamp !== this.lastSaveStamp) {
      this.lastSaveStamp = stamp;
      const save = live ? loadLiveSave(live.file) : this.saveDir ? loadSave(this.saveDir) : null;
      this.cachedProgress = save ? buildProgress(this.catalog, save) : null;
    }
    const progress = this.cachedProgress;
    if (!progress) return null;
    if (!progress.buy.length && !progress.quests.length && !progress.unlocks.length) return null;
    const u = g.w / 2560;
    const x = g.w - Math.round(464 * u);
    const y = Math.round(92 * u); // below Megabonk's Silver counter
    return { kind: 'progress', progress, w: g.w, x, y };
  }

  private updateIdle(g: GameWindow, justClosed: boolean) {
    if (!justClosed && Date.now() - this.lookedAt <= 350) return;
    this.lookedAt = Date.now();
    const state = this.playing(g);
    if (state?.kind === 'focus') {
      this.missed = 0;
      if (this.focusOn) this.show({ ...state.panel, game: { x: g.x, y: g.y } });
      else this.show(null);
    } else if (state?.kind === 'map') {
      this.missed = 0;
      this.show(null); // hide immediately while Tab map is open
    } else {
      this.missed++;
      if (this.missed > 1 || justClosed) {
        const progress = this.menuProgress(g);
        this.show(progress ? { ...progress, game: { x: g.x, y: g.y } } : null);
      }
    }
  }

  /** Reads the offers and shows the badges. Returns how long to wait, in milliseconds. */
  private rate(g: GameWindow): number {
    const im = this.grab(g, 0, 0, g.w, g.h);
    if (!im) return 300;
    const print = fingerprint(im);
    if (print === this.print && !this.again) return 300;
    this.again = false;
    const seen = look(im, this.run, this.activeMode());
    if (seen && !seen.all && ++this.tries <= 3) return 120; // still changing, look again
    this.print = print;
    if (seen) this.tries = 0;
    if (seen?.badges) {
      this.show({ ...seen.badges, game: { x: g.x, y: g.y } });
      this.save();
    } else this.show(null);
    return 300;
  }

  /** One look at the game. Returns how long to wait, in milliseconds. */
  step(): number {
    const g = this.platform.findGame(GAME);
    const before = this.top;
    this.top = g ? this.findPanel(g) : -1;
    if (this.top < 0 || !g) {
      this.print = '';
      this.tries = 0;
      if (g && (this.focusOn || this.progressOn || this.modeSetting === 'auto'))
        this.updateIdle(g, before >= 0);
      else this.show(null);
      return g ? 250 : 700;
    }
    if (this.top !== before) {
      this.show(null);
      this.print = '';
      return 80; // the panel zooms open: wait until it stands still
    }
    return this.rate(g);
  }
  /** Top of the offer panel, or -1. Cheap, so it can be done all the time. */
  private findPanel(g: GameWindow): number {
    const s = g.w / 2000;
    const y = Math.round(60 * s);
    const height = Math.min(Math.round(360 * s), g.h - y);
    const strip = this.platform.grab(g, Math.round(1300 * s), y, 2, height);
    return strip ? headerTop(strip, s) : -1;
  }

  async watch(): Promise<never> {
    let warned = '';
    for (;;) {
      let wait = 2000;
      try {
        wait = this.step();
        warned = '';
      } catch (error) {
        this.show(null);
        this.top = -1;
        const message = messageOf(error);
        if (message !== warned) console.error('watcher:', message);
        warned = message;
      }
      // oxlint-disable-next-line eslint/no-await-in-loop -- waiting is the point
      await sleep(wait);
    }
  }
}

/** The icons and letters from the player's own copy; null when they can't be used. main.ts then asks for the folder and starts this again. */
function openGame(folder: string | undefined): { game: Game; data: string } | null {
  let problem: string | null = null;
  try {
    const data = findGame(folder);
    if (data) return { game: loadGame(data), data };
  } catch (error) {
    problem = messageOf(error);
  }
  tell({ type: 'missing', problem });
  return null;
}

const [saveFile, mode, overlay, focusSwitch, gameFolder, progressSwitch] = process.argv.slice(2);
const watcher = new Watcher(await loadPlatform(), {
  saveFile: must(saveFile, 'the file for the run'),
  overlay: Number(overlay),
  mode: isModeSetting(mode) ? mode : 'auto',
  focus: focusSwitch !== 'off',
  progress: progressSwitch !== 'off',
});
port.on('message', ({ data }: { data: ToWatcher }) => watcher.receive(data));
const opened = openGame(gameFolder);
if (opened) {
  learn(opened.game);
  try {
    watcher.setCatalog(loadCatalog(opened.data));
  } catch {
    // quest & unlock catalog is optional
  }
  tell({ type: 'font', font: opened.game.ttf.toString('base64') });
  await watcher.watch();
}
