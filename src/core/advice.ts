// What the app tells you. The watcher makes it, main.ts places it on the screen and the page in ui/ draws it.

/** Green, yellow, red or grey. */
export type Tone = 'good' | 'mid' | 'bad' | 'none';

/** What a badge says about one offer. */
export interface Verdict {
  /** The headline, like "Take". */
  t: string;
  c: Tone;
  /** What it gives you. */
  s: string;
  /** A note, or empty. */
  n: string;
  /** The big green one. */
  best: boolean;
  /** The offer's name; null when it couldn't be read. */
  name: string | null;
}
export interface Badge extends Verdict {
  /** Middle of the badge, in pixels from the top of the game. */
  y: number;
  /** An icon as 32x32 RGBA in base64. */
  pic?: string;
}
/** What to do while you play. */
export interface Focus {
  t: string;
  s: string;
  /** What the build needs next, or empty. */
  n: string;
  c: Tone;
}

/** Badges beside the offers. Positions are in pixels from the top left of the game, which is w wide. */
export interface Badges {
  kind: 'badges';
  w: number;
  x: number;
  x2: number;
  /** A line above the badges, or empty. */
  head: string;
  headY: number;
  /** Room above the first and below the last badge, for a game 2560 wide. */
  pad: number;
  cards: Badge[];
}
/** The panel under the game's goal. */
export interface FocusPanel {
  kind: 'focus';
  w: number;
  x: number;
  y: number;
  focus: Focus;
}
/** One row in the meta-progression panel (buy, close quest, or unlock next). */
export interface ProgressItem {
  title: string;
  detail: string;
  tone: Tone;
}
/** Buy next, close quests, and unlock next, shown in the menus between runs. */
export interface ProgressSummary {
  silver: number;
  buy: ProgressItem[];
  quests: ProgressItem[];
  unlocks: ProgressItem[];
}
/** The panel shown in the menus between runs. */
export interface ProgressPanel {
  kind: 'progress';
  w: number;
  x: number;
  y: number;
  progress: ProgressSummary;
}
export type Advice = Badges | FocusPanel | ProgressPanel;

/** How the run is going, shown in the overlay and cycled with a hotkey. */
export type ModeTag = 'fine' | 'hurt' | 'slow';

/** The page draws in units of 1/2560 of the game's width: u is their size in pixels. top is where the window starts. */
export type Drawing =
  | (Badges & { u: number; top: number; mode: ModeTag; auto: boolean; key: string })
  | (FocusPanel & { u: number; mode: ModeTag; auto: boolean; key: string })
  | (ProgressPanel & { u: number; mode: ModeTag; auto: boolean; key: string });

/** Messages from the app to the page, by channel. */
export interface PageMessages {
  /** null: show nothing. */
  advice: Drawing | null;
  /** The game's own font in base64. */
  font: string;
}
export interface OverlayApi {
  onAdvice: (listener: (advice: PageMessages['advice']) => void) => void;
  onFont: (listener: (font: PageMessages['font']) => void) => void;
}
