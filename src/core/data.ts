// What the game's upgrades do. Numbers come from the game; the ones marked as estimates are judgement calls.
// The names are types too: a misspelt weapon, item or stat anywhere in the app is a compile error.

export type Tier = 'S' | 'A' | 'B' | 'C';

/** How much stronger an upgrade is than a common one. */
export const RARITIES = { Common: 1, Uncommon: 1.2, Rare: 1.4, Epic: 1.6, Legendary: 2 } as const;
export type Rarity = keyof typeof RARITIES;

/** Weapon stats, as the game words them. */
export const WEAPON_STATS = {
  dmg: 'Damage',
  proj: 'Projectile Count',
  bounce: 'Projectile Bounces',
  cc: 'Crit Chance',
  cd: 'Crit Damage',
  size: 'Size',
  ps: 'Projectile Speed',
  dur: 'Duration',
  kb: 'Knockback',
} as const;
export type WeaponStat = keyof typeof WEAPON_STATS;

interface StatInfo {
  /** The game's words for it. */
  readonly label: string;
  /** What a common shrine gives. */
  readonly step: number;
}
/** Character stats. */
export const STATS = {
  jump: { label: 'Extra Jumps', step: 1 },
  move: { label: 'Movement Speed', step: 0.15 },
  proj: { label: 'Projectile Count', step: 1 },
  dmg: { label: 'Damage', step: 0.08 },
  as: { label: 'Attack Speed', step: 0.075 },
  cc: { label: 'Crit Chance', step: 0.07 },
  cd: { label: 'Crit Damage', step: 0.1 },
  bounce: { label: 'Projectile Bounces', step: 1 },
  hp: { label: 'Max HP', step: 25 },
  shield: { label: 'Shield', step: 25 },
  regen: { label: 'HP Regen', step: 40 },
  armor: { label: 'Armor', step: 0.12 },
  eva: { label: 'Evasion', step: 0.1 },
  ls: { label: 'Lifesteal', step: 0.1 },
  size: { label: 'Size', step: 0.08 },
  dur: { label: 'Duration', step: 0.15 },
  ps: { label: 'Projectile Speed', step: 0.15 },
  kb: { label: 'Knockback', step: 0.2 },
  elite: { label: 'Damage to Elites', step: 0.1 },
  xp: { label: 'XP Gain', step: 0.07 },
  luck: { label: 'Luck', step: 0.07 },
  gold: { label: 'Gold Gain', step: 0.12 },
  silver: { label: 'Silver Gain', step: 0.12 },
  pickup: { label: 'Pickup Range', step: 0.2 },
  pdrop: { label: 'Powerup Drop Chance', step: 0.05 },
  pmul: { label: 'Powerup Multiplier', step: 0.1 },
  espawn: { label: 'Elite Spawn Increase', step: 0.1 },
  thorns: { label: 'Thorns', step: 15 },
  diff: { label: 'Difficulty', step: 0.035 },
  jh: { label: 'Jump Height', step: 1 },
  over: { label: 'Overheal', step: 10 },
} as const satisfies Record<string, StatInfo>;
export type Stat = keyof typeof STATS;

export type Stats = Record<Stat, number>;
export type StatChanges = Partial<Stats>;
export type WeaponChanges = Partial<Record<WeaponStat, number>>;
/** Every weapon has damage; the other stats only exist on weapons that use them. */
export type WeaponStats = WeaponChanges & { dmg: number };

/** A character without any upgrades. */
export const BASE_STATS: Readonly<Stats> = {
  hp: 100,
  regen: 10,
  over: 0,
  shield: 0,
  armor: 0,
  eva: 0.01,
  ls: 0,
  thorns: 0,
  dmg: 1,
  cc: 0.01,
  cd: 2,
  as: 1,
  proj: 0,
  bounce: 0,
  size: 1,
  ps: 1,
  dur: 1,
  elite: 1,
  kb: 1,
  move: 1,
  jump: 0,
  jh: 7,
  luck: 0,
  diff: 0,
  pickup: 5,
  xp: 1,
  gold: 1,
  silver: 1,
  espawn: 1,
  pmul: 1,
  pdrop: 1,
};

interface WeaponInfo {
  readonly tier: Tier;
  /** How much its damage grows with Size and Duration (exponents, estimates). */
  readonly size: number;
  readonly duration: number;
  readonly base: Readonly<WeaponStats>;
  /** What a common upgrade adds. An upgrade has one or two of these. */
  readonly upgrade: Readonly<WeaponChanges>;
  readonly effect: string;
}
// prettier-ignore
const WEAPON_TABLE = {
  Revolver: { tier: 'A', size: 0, duration: 0, base: { dmg: 5, proj: 6, bounce: 0, cc: 0.05, cd: 0, ps: 2 }, upgrade: { dmg: 2.5, proj: 1, bounce: 1, cc: 0.1, cd: 0.2, ps: 0.4 }, effect: 'Fires a burst of six bullets' },
  Firestaff: { tier: 'C', size: 1, duration: 0, base: { dmg: 10, proj: 1, size: 1, ps: 0.5 }, upgrade: { dmg: 2.5, proj: 1, size: 0.16, ps: 0.1 }, effect: 'Fireballs that explode and hit groups' },
  Aura: { tier: 'S', size: 1.2, duration: 0, base: { dmg: 6, size: 1 }, upgrade: { dmg: 1.4, size: 0.14 }, effect: 'Constant damage around you' },
  'Lightning Staff': { tier: 'A', size: 0.5, duration: 0, base: { dmg: 7, proj: 1, bounce: 0, size: 1 }, upgrade: { dmg: 2, proj: 1, bounce: 1, size: 0.2 }, effect: 'Strikes nearby enemies, chains with bounces' },
  Bow: { tier: 'A', size: 0.3, duration: 0, base: { dmg: 9, proj: 1, cc: 0, cd: 0, size: 1, ps: 1.5 }, upgrade: { dmg: 1.8, proj: 1, cc: 0.08, cd: 0.18, size: 0.2, ps: 0.3 }, effect: 'Arrows that pierce through lines' },
  Bone: { tier: 'B', size: 0, duration: 0, base: { dmg: 11, proj: 1, bounce: 1, ps: 0.4, kb: 1.3 }, upgrade: { dmg: 2.5, proj: 1, bounce: 1, ps: 0.2, kb: 0.3 }, effect: 'Bounces between enemies' },
  Flamewalker: { tier: 'S', size: 0.8, duration: 0.6, base: { dmg: 5, proj: 1, size: 1, dur: 1.5 }, upgrade: { dmg: 2, proj: 1, size: 0.15, dur: 0.18 }, effect: 'Leaves a burning trail as you run' },
  Sword: { tier: 'C', size: 0.8, duration: 0, base: { dmg: 11, proj: 1, size: 1, kb: 2 }, upgrade: { dmg: 2, proj: 1, size: 0.2, kb: 0.5 }, effect: 'Melee slash through several enemies' },
  Chunkers: { tier: 'C', size: 0.7, duration: 0, base: { dmg: 12, proj: 2, size: 1, ps: 1.5, kb: 2.5 }, upgrade: { dmg: 3, proj: 1, size: 0.2, ps: 0.4, kb: 0.6 }, effect: 'Rocks that orbit you' },
  Aegis: { tier: 'S', size: 0.8, duration: 0, base: { dmg: 10, proj: 2, size: 1, kb: 3 }, upgrade: { dmg: 2, proj: 1, size: 0.15, kb: 0.8 }, effect: 'Blocks attacks and sends shockwaves' },
  Bananarang: { tier: 'A', size: 0.6, duration: 0, base: { dmg: 9, proj: 1, size: 1, ps: 1 }, upgrade: { dmg: 2, proj: 1, size: 0.14, ps: 0.1 }, effect: 'Flies out and comes back' },
  Axe: { tier: 'A', size: 0.8, duration: 0.4, base: { dmg: 6, proj: 2, size: 1, dur: 0.8 }, upgrade: { dmg: 1.5, proj: 1, size: 0.1, dur: 0.08 }, effect: 'Spinning axes that linger' },
  'Space Noodle': { tier: 'B', size: 0.5, duration: 0.4, base: { dmg: 10, size: 1, dur: 4 }, upgrade: { dmg: 2, size: 0.2, dur: 0.2 }, effect: 'Links to an enemy and hurts what is between' },
  'Sniper Rifle': { tier: 'A', size: 0.3, duration: 0, base: { dmg: 22, proj: 1, cc: 0.05, size: 1 }, upgrade: { dmg: 4, proj: 1, size: 0.13 }, effect: 'Long piercing shots, great on bosses' },
  'Slutty Rocket': { tier: 'C', size: 0, duration: 0, base: { dmg: 11, proj: 1, cc: 0.05, ps: 1 }, upgrade: { dmg: 2, proj: 1, cc: 0.08, ps: 0.2 }, effect: 'Homing rockets' },
  Shotgun: { tier: 'C', size: 0.3, duration: 0, base: { dmg: 9, proj: 1, cc: 0.05, size: 1, kb: 2.5 }, upgrade: { dmg: 3, proj: 1, cc: 0.07, size: 0.15, kb: 0.15 }, effect: 'Close-range burst' },
  Mines: { tier: 'C', size: 0.8, duration: 0.3, base: { dmg: 10, proj: 1, size: 1, dur: 4 }, upgrade: { dmg: 3, proj: 1, size: 0.15, dur: 0.4 }, effect: 'Drops mines behind you' },
  'Wireless Dagger': { tier: 'B', size: 0, duration: 0, base: { dmg: 9, proj: 1, bounce: 1, ps: 0.8 }, upgrade: { dmg: 2, proj: 1, bounce: 1, ps: 0.1 }, effect: 'Homing daggers that bounce' },
  Frostwalker: { tier: 'B', size: 1, duration: 0.6, base: { dmg: 9, size: 1, dur: 1.6 }, upgrade: { dmg: 2, size: 0.1, dur: 0.12 }, effect: 'Freezes and hurts nearby enemies' },
  Tornado: { tier: 'C', size: 0.8, duration: 0.4, base: { dmg: 8, proj: 1, size: 1, dur: 1.2, ps: 20, kb: 3 }, upgrade: { dmg: 2, proj: 1, size: 0.14, dur: 0.12, ps: 0.2, kb: 0.2 }, effect: 'Tornadoes that push enemies away' },
  Dexecutioner: { tier: 'S', size: 0.7, duration: 0, base: { dmg: 9, proj: 1, cc: 0, size: 1 }, upgrade: { dmg: 2, proj: 1, cc: 0.05, size: 0.2 }, effect: 'Piercing blade that can execute' },
  'Blood Magic': { tier: 'S', size: 0.7, duration: 0, base: { dmg: 9, proj: 1, size: 1 }, upgrade: { dmg: 1.5, proj: 1, size: 0.15 }, effect: 'Kills can raise your Max HP' },
  'Black Hole': { tier: 'B', size: 1, duration: 0.6, base: { dmg: 4, proj: 1, size: 1, dur: 2 }, upgrade: { dmg: 1.3, proj: 1, size: 0.13, dur: 0.12 }, effect: 'Pulls enemies together' },
  'Poison Flask': { tier: 'C', size: 1, duration: 0.6, base: { dmg: 1, proj: 1, size: 1, dur: 3, ps: 12 }, upgrade: { dmg: 0.5, proj: 1, size: 0.15, dur: 1, ps: 2 }, effect: 'Leaves poison pools' },
  Katana: { tier: 'S', size: 0.6, duration: 0, base: { dmg: 11, proj: 1, cc: 0, cd: 0, size: 1 }, upgrade: { dmg: 2.2, proj: 1, cc: 0.08, cd: 0.2, size: 0.2 }, effect: 'Fast slashes at the closest enemy' },
  "Dragon's Breath": { tier: 'C', size: 0.8, duration: 0.5, base: { dmg: 16, size: 1, dur: 1.5 }, upgrade: { dmg: 3, size: 0.15, dur: 0.2 }, effect: 'A rotating flame' },
  Dice: { tier: 'S', size: 0.3, duration: 0, base: { dmg: 3.5, proj: 1, cc: 0.17, cd: 0, size: 1, ps: 0.6 }, upgrade: { dmg: 2, proj: 1, cc: 0.1, cd: 0.2, size: 0.15, ps: 0.2 }, effect: 'Sixes permanently add Crit Chance' },
  'Hero Sword': { tier: 'B', size: 0.8, duration: 0, base: { dmg: 11, proj: 1, size: 1, ps: 30 }, upgrade: { dmg: 2, proj: 1, size: 0.15, ps: 4 }, effect: 'Slash plus a ranged wave' },
  'Corrupted Sword': { tier: 'A', size: 0.8, duration: 0, base: { dmg: 12, proj: 1, size: 1, ps: 30 }, upgrade: { dmg: 2, proj: 1, size: 0.15, ps: 4 }, effect: 'Stronger the lower your HP' },
  Scythe: { tier: 'A', size: 0.8, duration: 0, base: { dmg: 10, size: 1 }, upgrade: { dmg: 2, size: 0.2 }, effect: 'Full-circle sweep' },
} as const satisfies Record<string, WeaponInfo>;
export type WeaponName = keyof typeof WEAPON_TABLE;
export const WEAPONS: Readonly<Record<WeaponName, WeaponInfo>> = WEAPON_TABLE;

/** What a fresh weapon of each tier is worth. */
export const TIER_WEIGHT: Readonly<Record<Tier, number>> = { S: 1.25, A: 1.1, B: 0.95, C: 0.85 };

interface TomeInfo {
  /** The stat it raises; null for Chaos Tome, which picks one at random. */
  readonly stat: Stat | null;
  /** What a common upgrade adds. */
  readonly step: number;
  readonly tier: Tier;
}
// prettier-ignore
const TOME_TABLE = {
  'Quantity Tome': { stat: 'proj', step: 1, tier: 'A' },
  'Damage Tome': { stat: 'dmg', step: 0.08, tier: 'A' },
  'Cooldown Tome': { stat: 'as', step: 0.075, tier: 'A' },
  'Precision Tome': { stat: 'cc', step: 0.07, tier: 'A' },
  'XP Tome': { stat: 'xp', step: 0.07, tier: 'S' },
  'Luck Tome': { stat: 'luck', step: 0.07, tier: 'S' },
  'Agility Tome': { stat: 'move', step: 0.15, tier: 'A' },
  'Size Tome': { stat: 'size', step: 0.1, tier: 'B' },
  'HP Tome': { stat: 'hp', step: 25, tier: 'B' },
  'Shield Tome': { stat: 'shield', step: 25, tier: 'B' },
  'Armor Tome': { stat: 'armor', step: 0.12, tier: 'B' },
  'Bloody Tome': { stat: 'ls', step: 0.1, tier: 'B' },
  'Duration Tome': { stat: 'dur', step: 0.15, tier: 'B' },
  'Attraction Tome': { stat: 'pickup', step: 0.75, tier: 'B' },
  'Regen Tome': { stat: 'regen', step: 40, tier: 'B' },
  'Evasion Tome': { stat: 'eva', step: 0.1, tier: 'C' },
  'Thorns Tome': { stat: 'thorns', step: 15, tier: 'B' },
  'Golden Tome': { stat: 'gold', step: 0.12, tier: 'C' },
  'Silver Tome': { stat: 'silver', step: 0.12, tier: 'C' },
  'Knockback Tome': { stat: 'kb', step: 0.2, tier: 'C' },
  'Projectile Speed Tome': { stat: 'ps', step: 0.15, tier: 'C' },
  'Cursed Tome': { stat: 'diff', step: 0.035, tier: 'S' },
  'Chaos Tome': { stat: null, step: 0, tier: 'C' },
} as const satisfies Record<string, TomeInfo>;
export type TomeName = keyof typeof TOME_TABLE;
export const TOMES: Readonly<Record<TomeName, TomeInfo>> = TOME_TABLE;

/** Items whose worth depends on the rest of the build; engine.ts has a rule for each. */
export type Special = 'fork' | 'tonic' | 'lamp' | 'ring' | 'skates' | 'leech' | 'blade' | 'gas';

export interface ItemInfo {
  readonly effect: string;
  /** Stat changes, calculated like any other upgrade. */
  readonly stats?: Readonly<StatChanges>;
  // The rest are estimates.
  /** Average extra damage per hit, as a share of the hit. */
  readonly hit?: number;
  /** Extra damage overall. */
  readonly damage?: number;
  /** Points for staying alive, and for gold, XP and luck. */
  readonly survival?: number;
  readonly economy?: number;
  readonly special?: Special;
}
// prettier-ignore
const ITEM_TABLE = {
  'Giant Fork': { effect: 'Crits can become 4x Megacrits. +15% Crit Chance', stats: { cc: 0.15 }, special: 'fork' },
  'Big Bonk': { effect: '2% chance to deal 20x damage', hit: 0.23 },
  'Moldy Cheese': { effect: '40% chance to poison', hit: 0.15 },
  'Spicy Meatball': { effect: '25% chance to explode for 65% damage', hit: 0.16 },
  'Power Gloves': { effect: '8% chance to create a giant blast', hit: 0.12, survival: 2 },
  'Lightning Orb': { effect: '25% chance to call stunning lightning', hit: 0.25, survival: 3 },
  Dragonfire: { effect: '15% chance to summon dragon fire', hit: 0.15 },
  'Ice Cube': { effect: 'Chance to deal ice damage and freeze', hit: 0.1, survival: 4 },
  'Unstable Transfusion': { effect: '35% chance to apply Bloodmark', hit: 0.12 },
  'Moldy Gloves': { effect: 'Creates a toxic cloud on hit', hit: 0.08 },
  "Joe's Dagger": { effect: '1% execute chance, executes add damage', hit: 0.25 },
  'Thunder Mitts': { effect: 'Calls lightning every 10 seconds', hit: 0.05 },
  'Soul Harvester': { effect: 'Kills summon two homing souls', damage: 0.25 },
  'Cursed Doll': { effect: 'Curses an enemy for 30% of its Max HP per second', damage: 0.12 },
  'Slutty Cannon': { effect: 'Chance to fire a rocket on kill', damage: 0.1 },
  Ghost: { effect: 'Summons a ghost when you use objects', damage: 0.05 },
  'Bob (Dead)': { effect: 'Summons Bob as you move', damage: 0.06 },
  "Grandma's Secret Tonic": { effect: 'Crits have a 50% chance to explode for 50% damage', special: 'tonic' },
  'Overpowered Lamp': { effect: 'Extra roll for every on-hit effect', special: 'lamp' },
  Backpack: { effect: '+1 Projectile Count', stats: { proj: 1 } },
  Battery: { effect: '+8% Attack Speed', stats: { as: 0.08 } },
  'Forbidden Juice': { effect: '+10% Crit Chance', stats: { cc: 0.1 } },
  'Gym Sauce': { effect: '+10% Damage', stats: { dmg: 0.1 } },
  Beer: { effect: '+20% Damage, -5% Max HP', stats: { dmg: 0.2, hp: -4 } },
  'Demonic Soul': { effect: 'Damage per kill, up to +100%', damage: 0.3 },
  'Idle Juice': { effect: 'Up to double damage while standing still', damage: 0.06 },
  Scarf: { effect: '+33% damage while in the air', damage: 0.1 },
  'Tactical Glasses': { effect: '+20% damage to enemies above 90% HP', damage: 0.08 },
  'Brass Knuckles': { effect: '+20% damage to nearby enemies', damage: 0.08 },
  'Boss Buster': { effect: '+15% damage to elites and bosses', damage: 0.05 },
  'Beefy Ring': { effect: '+20% damage per 100 Max HP', stats: { hp: 10 }, special: 'ring' },
  'Gamer Goggles': { effect: 'More damage the lower your HP', damage: 0.1 },
  'Turbo Skates': { effect: 'Turns Movement Speed into Attack Speed', special: 'skates' },
  'Credit Card (Red)': { effect: 'Permanent damage for each chest', damage: 0.1 },
  'Credit Card (Green)': { effect: 'Permanent Luck for each chest', stats: { luck: 0.08 } },
  Clover: { effect: '+10% Luck', stats: { luck: 0.1 } },
  Feathers: { effect: '+1 extra jump, jump farther', stats: { jump: 1 }, survival: 2 },
  'Turbo Socks': { effect: '+15% Movement Speed', stats: { move: 0.15 } },
  "Coward's Cloak": { effect: 'Speed when hit, +5% Movement Speed', stats: { move: 0.05 }, survival: 3 },
  Oats: { effect: '+25 Max HP', stats: { hp: 25 } },
  Medkit: { effect: '+45 HP Regen', stats: { regen: 45 } },
  'Slippery Ring': { effect: '+15% Evasion', stats: { eva: 0.15 } },
  'Holy Book': { effect: '+100 Max HP, +50 HP Regen, healing deals damage', stats: { hp: 100, regen: 50 }, damage: 0.05 },
  'Spiky Shield': { effect: '+10% Armor, Thorns scale with Armor', stats: { armor: 0.1 } },
  'Demonic Blood': { effect: '+9 Max HP, some Armor and Thorns', stats: { hp: 9, armor: 0.02 } },
  Chonkplate: { effect: '+20% Lifesteal and more Overheal', stats: { ls: 0.2 }, survival: 4 },
  'Leeching Crystal': { effect: '+50% Max HP, -50% HP Regen', special: 'leech' },
  Mirror: { effect: 'Reflects damage, brief invulnerability', survival: 9 },
  'Za Warudo': { effect: 'Saves you once from a killing blow', survival: 26 },
  'Speed Boi': { effect: 'Below 50% HP: slows time, doubles damage', damage: 0.1, survival: 9 },
  'Demonic Blade': { effect: 'Crits can heal you', special: 'blade' },
  Borgar: { effect: 'Kills can drop healing burgers', survival: 5 },
  'Slurp Gloves': { effect: 'Heals 7.5% on hit every 9 seconds', survival: 6 },
  'Gas Mask': { effect: 'Armor and Lifesteal per poisoned enemy', special: 'gas' },
  'Phantom Shroud': { effect: 'Dodging gives speed and a 2x hit', survival: 2 },
  Campfire: { effect: 'Heals while standing still', survival: 1 },
  'Ice Crystal': { effect: 'Chance to freeze, executes low-HP enemies', damage: 0.06, survival: 4 },
  Kevin: { effect: 'Punches you to trigger effects', survival: -3 },
  'Energy Core': { effect: 'Shorter cooldowns', damage: 0.1 },
  'Eagle Claw': { effect: 'High damage to airborne enemies', damage: 0.05 },
  'Bloody Cleaver': { effect: 'Lifesteal triggers Bloodmark', damage: 0.06 },
  'Electric Plug': { effect: 'Shock when you get hurt', survival: 1 },
  Cactus: { effect: 'Shoots thorns when you get hurt', survival: 1 },
  'Toxic Barrel': { effect: 'Poison cloud when you get hurt', survival: 2 },
  "Quin's Mask": { effect: 'Thorns damage may explode', survival: 1 },
  'Time Bracelet': { effect: '+8% XP Gain', stats: { xp: 0.08 } },
  'Echo Shard': { effect: 'Kills can drop bonus XP', economy: 9 },
  'Sucky Magnet': { effect: 'Regularly pulls all XP to you', economy: 16 },
  'Shattered Knowledge': { effect: 'XP crystals pass through enemies', economy: 3 },
  Key: { effect: 'Chance to open chests for free', economy: 8 },
  'Golden Glove': { effect: '+15% Gold from enemies', stats: { gold: 0.15 } },
  'Golden Sneakers': { effect: 'Gold while you move', economy: 5 },
  'Golden Shield': { effect: 'Gold when you get hurt', economy: 2 },
  Wrench: { effect: 'Shrines charge faster and pay more', economy: 7 },
  Beacon: { effect: 'Healing zones at shrines, +2 shrines later', economy: 5 },
  Anvil: { effect: 'Extra stat on every weapon upgrade', economy: 20 },
  'Pot (Stainless Steel)': { effect: '+10 weapon level cap', economy: 4 },
  Skuleg: { effect: '+7% Difficulty', stats: { diff: 0.07 } },
  'Cursed Grabbies': { effect: '+10% Difficulty, 0.8x Max HP, curses on hit', stats: { diff: 0.1, hp: -15 }, hit: 0.08 },
  'Golden Ring': { effect: 'No reliable effect known', economy: 0 },
} as const satisfies Record<string, ItemInfo>;
export type ItemName = keyof typeof ITEM_TABLE;
export const ITEMS: Readonly<Record<ItemName, ItemInfo>> = ITEM_TABLE;

/** Items and tomes the app can recognise but has no rating for yet. */
export const UNRATED = [
  'Balance Tome',
  'Gamba Tome',
  'Hoarder Tome',
  "Bob's Light",
  'Old Mask',
  'Pumpkin',
  'Snek',
  "Wizard's Hat",
] as const;
export type Unrated = (typeof UNRATED)[number];

interface CharacterInfo {
  readonly weapon: WeaponName;
  /** Where the character differs from BASE_STATS. */
  readonly stats: Readonly<StatChanges>;
  readonly perLevel: Readonly<StatChanges>;
  readonly passive: string;
}
// prettier-ignore
const CHARACTER_TABLE = {
  CL4NK: { weapon: 'Revolver', stats: { hp: 40, shield: 50, move: 1.07, jh: 9, pickup: 8 }, perLevel: { cc: 0.01, hp: 1 }, passive: '+1% Crit Chance per level' },
  Fox: { weapon: 'Firestaff', stats: { luck: 0.15, eva: 0.06, jh: 8, pickup: 9 }, perLevel: { luck: 0.015 }, passive: '+1.5% Luck per level' },
  'Sir Oofie': { weapon: 'Sword', stats: { hp: 150, armor: 0.17 }, perLevel: { armor: 0.01 }, passive: '+1% Armor per level' },
  Megachad: { weapon: 'Aura', stats: { hp: 120, jh: 8 }, perLevel: {}, passive: 'Flexing blocks damage (not counted here)' },
  Monke: { weapon: 'Bananarang', stats: { hp: 135, dmg: 1.2, jh: 9 }, perLevel: { hp: 2 }, passive: '+2 HP per level, climbs walls' },
  Calcium: { weapon: 'Bone', stats: { move: 1.2, jh: 9, pickup: 8 }, perLevel: { dmg: 0.0075 }, passive: 'Damage per level and from speed' },
  Ogre: { weapon: 'Axe', stats: { hp: 140, armor: 0.06, move: 0.9, luck: -0.01 }, perLevel: { dmg: 0.015 }, passive: '+1.5% Damage per level' },
  Noelle: { weapon: 'Frostwalker', stats: { move: 1.1, eva: 0.06 }, perLevel: { size: 0.0075 }, passive: '+0.75% Size per level' },
  Bandit: { weapon: 'Dexecutioner', stats: { move: 1.1, eva: 0.1 }, perLevel: { as: 0.01 }, passive: '+1% Attack Speed per level' },
  Ninja: { weapon: 'Katana', stats: { move: 1.2, eva: 0.06, jh: 9, pickup: 8 }, perLevel: { eva: 0.005 }, passive: '+0.5% Evasion per level' },
  Robinette: { weapon: 'Bow', stats: { move: 1.1 }, perLevel: { gold: 0.01 }, passive: '+1% Gold Gain per level' },
  Bush: { weapon: 'Sniper Rifle', stats: { eva: 0.1, pickup: 11 }, perLevel: { cd: 0.01 }, passive: '+1% Crit Damage per level' },
  Athena: { weapon: 'Aegis', stats: { hp: 125, armor: 0.17, thorns: 5 }, perLevel: { thorns: 2 }, passive: '+2 Thorns per level' },
  Amog: { weapon: 'Poison Flask', stats: { hp: 130, armor: 0.12, size: 1.2, dur: 1.2, pickup: 10 }, perLevel: {}, passive: 'Stronger poison (not counted here)' },
  Birdo: { weapon: 'Tornado', stats: { move: 1.1, jump: 1 }, perLevel: {}, passive: 'Airborne damage (not counted here)' },
  Vlad: { weapon: 'Blood Magic', stats: { ls: 0.05 }, perLevel: { ls: 0.01 }, passive: '+1% Lifesteal per level' },
  Spaceman: { weapon: 'Black Hole', stats: { xp: 1.05 }, perLevel: { xp: 0.015 }, passive: '+1.5% XP per level' },
  'Tony McZoom': { weapon: 'Wireless Dagger', stats: {}, perLevel: {}, passive: 'Charges electricity while moving (not counted here)' },
  Dicehead: { weapon: 'Dice', stats: {}, perLevel: {}, passive: 'Random stats per level (not counted here)' },
  'Sir Chadwell': { weapon: 'Corrupted Sword', stats: {}, perLevel: { diff: 0.01 }, passive: '+1% Difficulty per level' },
  Roberto: { weapon: 'Scythe', stats: {}, perLevel: {}, passive: 'Free chests over time (not counted here)' },
} as const satisfies Record<string, CharacterInfo>;
export type CharacterName = keyof typeof CHARACTER_TABLE;
export const CHARACTERS: Readonly<Record<CharacterName, CharacterInfo>> = CHARACTER_TABLE;

/** Weapons and tomes that are unlocked from the start; others are added once they have been seen. */
export const KNOWN_FROM_START: readonly (WeaponName | TomeName)[] = [
  'Sword',
  'Flamewalker',
  'Lightning Staff',
  'Firestaff',
  'Chunkers',
  'Bone',
  'Bow',
  'Revolver',
  'Aura',
  'Aegis',
  'Agility Tome',
  'Cooldown Tome',
  'Damage Tome',
  'Evasion Tome',
  'Golden Tome',
  'HP Tome',
  'Knockback Tome',
  'Precision Tome',
  'Projectile Speed Tome',
  'Regen Tome',
  'Shield Tome',
  'Silver Tome',
  'Size Tome',
  'Quantity Tome',
];

export const isWeapon = (name: unknown): name is WeaponName =>
  typeof name === 'string' && Object.hasOwn(WEAPONS, name);
export const isTome = (name: unknown): name is TomeName =>
  typeof name === 'string' && Object.hasOwn(TOMES, name);
export const isItem = (name: unknown): name is ItemName =>
  typeof name === 'string' && Object.hasOwn(ITEMS, name);
export const isCharacter = (name: unknown): name is CharacterName =>
  typeof name === 'string' && Object.hasOwn(CHARACTERS, name);
