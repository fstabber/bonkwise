// What the player chose. Kept in settings.json.
import fs from 'node:fs';

import { MODES, isMode } from './core/engine.ts';
import type { Mode } from './core/engine.ts';
import { isRecord } from './core/util.ts';

export const MODE_SETTINGS = ['auto', ...MODES] as const;
export type ModeSetting = (typeof MODE_SETTINGS)[number];
export const isModeSetting = (value: unknown): value is ModeSetting =>
  value === 'auto' || isMode(value);

export type Switch = 'on' | 'off';
export const isSwitch = (value: unknown): value is Switch => value === 'on' || value === 'off';

export interface Settings {
  readonly mode: ModeSetting;
  /** The panel with what to focus on. */
  readonly focus: Switch;
  /** The menu panel with what to buy, close quests, and what to unlock next. */
  readonly progress: Switch;
  /** Megabonk's folder; empty to look for it in Steam's. */
  readonly game: string;
}
const DEFAULTS: Settings = { mode: 'auto', focus: 'on', progress: 'on', game: '' };

/** The saved settings. Whatever is missing or wrong gets its default. */
export function loadSettings(file: string): Settings {
  let saved: unknown;
  try {
    saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    // the first start
  }
  if (!isRecord(saved)) return DEFAULTS;
  const { mode, focus, progress, game } = saved;
  return {
    mode: isModeSetting(mode) ? mode : DEFAULTS.mode,
    focus: isSwitch(focus) ? focus : DEFAULTS.focus,
    progress: isSwitch(progress) ? progress : DEFAULTS.progress,
    game: typeof game === 'string' ? game : DEFAULTS.game,
  };
}
export type { Mode };
export const saveSettings = (file: string, settings: Settings) =>
  fs.writeFileSync(file, JSON.stringify(settings));
