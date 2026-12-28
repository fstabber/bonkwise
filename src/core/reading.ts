// What the reader saw on the screen. Anything it couldn't make out is null.
import type {
  ItemName,
  Rarity,
  Stat,
  StatChanges,
  TomeName,
  UnratedItem,
  WeaponName,
  WeaponStat,
} from './data.ts';

/** "Crit Damage: 32% -> 52%" */
export interface StatReading<K extends Stat | WeaponStat> {
  k: K;
  from: number | null;
  to: number | null;
}
interface UpgradeCard {
  rarity: Rarity | 'New';
  lvl: number | null;
}
export interface WeaponCard extends UpgradeCard {
  k: 'w';
  n: WeaponName;
  stats: StatReading<WeaponStat>[];
}
export interface TomeCard extends UpgradeCard {
  k: 't';
  n: TomeName;
  stats: StatReading<Stat>[];
}
export interface ItemCard {
  k: 'i';
  n: ItemName | UnratedItem;
  rarity: Rarity | 'New';
  /** Only in a shop. */
  price: number | null;
  afford: boolean | null;
}
export interface ShrineCard {
  k: 's';
  n: Stat;
  rarity: Rarity | null;
  amt: number | null;
}
export type Card = WeaponCard | TomeCard | ItemCard | ShrineCard;

/** A slot with something in it has a name or null; empty slots are left out. */
export interface Slot<N> {
  n: N | null;
  l: number;
}
export interface Inventory {
  weapons: Slot<WeaponName>[];
  tomes: Slot<TomeName>[];
  items: { n: ItemName | UnratedItem; c: number }[];
  slotsW: number;
  slotsT: number;
}

export type Button = 'refresh' | 'banish' | 'skip';
/** How often each button can still be used. */
export type Buttons = Partial<Record<Button, number>>;

/** The panels around the offers. */
export interface Surroundings {
  inv: Inventory | null;
  stats: StatChanges | null;
  gold: number | null;
  level: number | null;
}
export interface OfferReading extends Surroundings {
  screen: 'level' | 'item' | 'shop' | 'shrine';
  offers: (Card | null)[];
  buttons: Buttons;
}
export interface MicrowaveReading extends Surroundings {
  screen: 'microwave';
  items: (ItemName | UnratedItem | null)[];
  price: number | null;
}
/** Where things are, in pixels. */
export interface Places {
  /** Middle of every offer. */
  ys: number[];
  /** Right edge of the panel. */
  right: number;
}
export type Reading = (OfferReading | MicrowaveReading) & Places;

/** The screen while you play. */
export interface Hud {
  /** Seconds since the start of the stage, and left in it. */
  time: number;
  left: number | null;
  gold: number | null;
  /** What the next chest costs. */
  price: number | null;
  level: number | null;
  /** Health from 0 to 1. */
  hp: number | null;
  /** The game's own goal; empty when it isn't in sight. */
  goal: string;
  /** Where there is room under the goal, in layout units. */
  below: number;
}
