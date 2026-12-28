// What the app needs from the operating system. windows.ts and x11.ts each have their own version of it.
import type { Pixels } from '../core/picture.ts';

/** The game's window: where it is on the screen and how big. */
export interface GameWindow {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
export interface Platform {
  /** The game's window when it is the one being used; otherwise null. */
  findGame: (match: RegExp) => GameWindow | null;
  /** Part of the game's window; null if it can't be read. */
  grab: (game: GameWindow, x: number, y: number, w: number, h: number) => Pixels | null;
  /** Gets our own window ready to be shown above the game. */
  prepareOverlay: (id: number) => void;
}

export async function loadPlatform(): Promise<Platform> {
  switch (process.platform) {
    case 'win32':
      return import('./windows.ts');
    case 'linux':
      return import('./x11.ts');
    default:
      throw new Error(`Megabonk doesn't run on ${process.platform}`);
  }
}
