// What the player chose. Kept in settings.json.
import fs from 'node:fs';

import { isMode } from './core/engine.ts';
import type { Mode } from './core/engine.ts';
import { isRecord } from './core/util.ts';

export type Switch = 'on' | 'off';
export const isSwitch = (value: unknown): value is Switch => value === 'on' || value === 'off';

export interface Settings {
  readonly mode: Mode;
  /** The panel with what to focus on. */
  readonly focus: Switch;
  /** Megabonk's folder; empty to look for it in Steam's. */
  readonly game: string;
}
const DEFAULTS: Settings = { mode: 'fine', focus: 'on', game: '' };

/** The saved settings. Whatever is missing or wrong gets its default. */
export function loadSettings(file: string): Settings {
  let saved: unknown;
  try {
    saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    // the first start
  }
  if (!isRecord(saved)) return DEFAULTS;
  const { mode, focus, game } = saved;
  return {
    mode: isMode(mode) ? mode : DEFAULTS.mode,
    focus: isSwitch(focus) ? focus : DEFAULTS.focus,
    game: typeof game === 'string' ? game : DEFAULTS.game,
  };
}
export const saveSettings = (file: string, settings: Settings) =>
  fs.writeFileSync(file, JSON.stringify(settings));
