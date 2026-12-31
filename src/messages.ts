// What main.ts and the watcher tell each other.
import type { Advice } from './core/advice.ts';
import type { Mode } from './core/engine.ts';
import type { ModeSetting, Switch } from './settings.ts';

/** Advice for the game's window, which starts at x, y on the screen. */
export type PlacedAdvice = Advice & { game: { x: number; y: number } };

export type FromWatcher =
  /** null: show nothing. */
  | { type: 'show'; advice: PlacedAdvice | null }
  /** The game's own font in base64. */
  | { type: 'font'; font: string }
  /** Live run state detected from the HUD when mode is "auto". */
  | { type: 'detected'; mode: Mode }
  /** The game's files can't be used. Without a problem, they weren't found. */
  | { type: 'missing'; problem: string | null };

export type ToWatcher =
  | { type: 'mode'; mode: ModeSetting }
  | { type: 'focus'; focus: Switch }
  | { type: 'progress'; progress: Switch };
