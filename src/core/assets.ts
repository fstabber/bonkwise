// Gets the icons and letters from the player's own copy of Megabonk, so none of the game's art has to come with this app.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type { ItemName, TomeName, UnratedItem, WeaponName } from './data.ts';
import { goalFont, menuFont } from './font.ts';
import type { Icon, Icons, Kind, Names } from './icons.ts';
import type { Fonts } from './text.ts';
import { FONT, SCRIPT, TEXTURE, readObjects, readTexture } from './unity.ts';
import type { Texture } from './unity.ts';
import { entriesOf, sum } from './util.ts';

/** Names of the pictures in the game's files, and what the game calls the same thing on the screen. */
export const PICTURES = {
  w: {
    Aegis: 'Aegis',
    Aura: 'Aura',
    Axe: 'Axe',
    Bananarang: 'Bananarang',
    BlackHole: 'Black Hole',
    BloodMagic: 'Blood Magic',
    'Bluetooth Knife': 'Wireless Dagger',
    Bone: 'Bone',
    Bow: 'Bow',
    Chunkers: 'Chunkers',
    CorruptedSword: 'Corrupted Sword',
    Dexecutioner: 'Dexecutioner',
    Dice: 'Dice',
    DragonsBreath: "Dragon's Breath",
    Firestaff: 'Firestaff',
    Firewalker: 'Flamewalker',
    Frostwalker: 'Frostwalker',
    HeroSword: 'Hero Sword',
    Katana: 'Katana',
    LightningStaff: 'Lightning Staff',
    Mine: 'Mines',
    'Poison Flask': 'Poison Flask',
    Revolver: 'Revolver',
    Scythe: 'Scythe',
    Shotgun: 'Shotgun',
    SluttyRocket: 'Slutty Rocket',
    Sniper: 'Sniper Rifle',
    'Space Noodle': 'Space Noodle',
    Sword: 'Sword',
    Tornado: 'Tornado',
  } satisfies Record<string, WeaponName>,
  t: {
    ArmorTome: 'Armor Tome',
    AttractionTome: 'Attraction Tome',
    BloodTOme: 'Bloody Tome',
    ChaosTome: 'Chaos Tome',
    CooldownTome: 'Cooldown Tome',
    CursedTome: 'Cursed Tome',
    DamageTome: 'Damage Tome',
    DurationTome: 'Duration Tome',
    EvasionTome: 'Evasion Tome',
    GoldenTome: 'Golden Tome',
    HealthTome: 'Health Tome',
    KnockbackTome: 'Knockback Tome',
    LuckTome: 'Luck Tome',
    PrecisionTome: 'Precision Tome',
    ProjectileSpeedTOme: 'Projectile Speed Tome',
    QuantityTome: 'Quantity Tome',
    RegenerationTome: 'Regen Tome',
    Retaliation: 'Thorns Tome',
    ShieldTome: 'Shield Tome',
    SilverTome: 'Silver Tome',
    SizeTome: 'Size Tome',
    SpeedTome: 'Agility Tome',
    XpTome: 'XP Tome',
  } satisfies Record<string, TomeName>,
  i: {
    'Bloody Cleaver': 'Bloody Cleaver',
    Chonkplate: 'Chonkplate',
    GamerLens: 'Gamer Goggles',
    Gasmask: 'Gas Mask',
    GrandmasSecretTonic: "Grandma's Secret Tonic",
    IdleJuice: 'Idle Juice',
    ItemAnvil: 'Anvil',
    ItemBackpack: 'Backpack',
    ItemBattery: 'Battery',
    ItemBeefyRing: 'Beefy Ring',
    ItemBeer: 'Beer',
    ItemBobDead: 'Bob (Dead)',
    ItemBobsLantern: "Bob's Light",
    ItemBonker: 'Big Bonk',
    ItemBorgor: 'Borgar',
    ItemBossBuster: 'Boss Buster',
    ItemBrassKnuckle: 'Brass Knuckles',
    ItemCactus: 'Cactus',
    ItemCampfire: 'Campfire',
    ItemCreditCardGreen: 'Credit Card (Green)',
    ItemCreditCardRed: 'Credit Card (Red)',
    ItemCursedDoll: 'Cursed Doll',
    ItemDemonBlade: 'Demonic Blade',
    ItemDemonBlood: 'Demonic Blood',
    ItemDemonSoul: 'Demonic Soul',
    ItemDragonfire: 'Dragonfire',
    ItemEagleClaw: 'Eagle Claw',
    ItemEchoShard: 'Echo Shard',
    ItemElectricPlug: 'Electric Plug',
    ItemEnergyCore: 'Energy Core',
    ItemFeathers: 'Feathers',
    ItemFork: 'Giant Fork',
    ItemGhost: 'Ghost',
    ItemGlovesBloody: 'Slurp Gloves',
    ItemGlovesCursed: 'Cursed Grabbies',
    ItemGlovesLightning: 'Thunder Mitts',
    ItemGlovesPoison: 'Moldy Gloves',
    ItemGlovesPower: 'Power Gloves',
    ItemGoldenGlove: 'Golden Glove',
    ItemGoldenRing: 'Golden Ring',
    ItemGoldenShield: 'Golden Shield',
    ItemGoldenSneakers: 'Golden Sneakers',
    ItemGymSauce: 'Gym Sauce',
    ItemHolyBook: 'Holy Book',
    ItemIceCrystal: 'Ice Crystal',
    ItemIceCube: 'Ice Cube',
    ItemKey: 'Key',
    ItemLeechingCrystal: 'Leeching Crystal',
    ItemLightningOrb: 'Lightning Orb',
    ItemMedkit: 'Medkit',
    ItemMirror: 'Mirror',
    ItemMoldyCheese: 'Moldy Cheese',
    ItemOats: 'Oats',
    ItemOldMask: 'Old Mask',
    ItemOverpoweredLamp: 'Overpowered Lamp',
    ItemPhantomShroud: 'Phantom Shroud',
    ItemPot: 'Pot (Stainless Steel)',
    ItemPumpkin: 'Pumpkin',
    ItemQuinsMask: "Quin's Mask",
    ItemRollerblades: 'Turbo Skates',
    ItemScarf: 'Scarf',
    ItemShadowJuice: 'Forbidden Juice',
    ItemShatteredWisdom: 'Shattered Knowledge',
    ItemSkuleg: 'Skuleg',
    ItemSlipperyRing: 'Slippery Ring',
    ItemSluttyCannon: 'Slutty Cannon',
    ItemSnek: 'Snek',
    ItemSoulHarvester: 'Soul Harvester',
    ItemSpeedyCloak: "Coward's Cloak",
    ItemSpicyMeatball: 'Spicy Meatball',
    ItemSpikyShieldf: 'Spiky Shield',
    ItemSuckyHoof: 'Sucky Magnet',
    ItemTacticalGoggles: 'Tactical Glasses',
    ItemTimeBracelet: 'Time Bracelet',
    ItemTurboSocks: 'Turbo Socks',
    ItemWizardsHat: "Wizard's Hat",
    ItemWrench: 'Wrench',
    ItemZaWarudo: 'Za Warudo',
    Itembeacon: 'Beacon',
    JoesDagger: "Joe's Dagger",
    Kevin: 'Kevin',
    'Speed boi': 'Speed Boi',
    ToxicBarrel: 'Toxic Barrel',
    'Unstable Transfusion': 'Unstable Transfusion',
    itemClover: 'Clover',
  } satisfies Record<string, ItemName | UnratedItem>,
} as const;
const PICTURE_COUNT = sum(Object.values(PICTURES).map((names) => Object.keys(names).length));

/** The font of the menus, and the one of the goal and the shrines. */
const MENU_FONT = 'alagard';
const GOAL_FONT = 'Pixter Granular Bold SDF';

// ---------- where the game is ----------
function isData(folder: string) {
  try {
    return fs.readdirSync(folder).includes('sharedassets1.assets');
  } catch {
    return false;
  }
}
/** Accepts the game's folder or the data folder in it. */
const dataFolder = (folder: string) =>
  [path.join(folder, 'Megabonk_Data'), folder].find(isData) ?? null;

function steamFolders(): string[] {
  const home = os.homedir();
  if (process.platform !== 'win32')
    return [
      '.local/share/Steam',
      '.steam/steam',
      '.steam/root',
      '.var/app/com.valvesoftware.Steam/.local/share/Steam',
      'snap/steam/common/.local/share/Steam',
    ].map((folder) => path.join(home, folder));
  const programs = process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)';
  const usual = path.join(programs, 'Steam');
  try {
    const query = ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'];
    const answer = execFileSync('reg', query, {
      encoding: 'utf8',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const found = /REG_SZ\s+(.+?)\s*$/m.exec(answer)?.[1];
    if (found) return [path.normalize(found), usual];
  } catch {
    // Steam isn't in the registry
  }
  return [usual];
}
/** Folders with games: Steam's own, and the ones added on other drives. */
function steamLibraries(steam: string): string[] {
  try {
    const list = fs.readFileSync(path.join(steam, 'steamapps', 'libraryfolders.vdf'), 'utf8');
    const added = [...list.matchAll(/"path"\s+"([^"]+)"/g)].map((m) => m[1] ?? '');
    return [steam, ...added.map((folder) => folder.replaceAll('\\\\', '\\'))];
  } catch {
    return [steam]; // no Steam here
  }
}
/** The game's data folder, or null. Looks at the given folder first, then in every Steam library. */
export function findGame(given?: string): string | null {
  const own = given ? dataFolder(given) : null;
  if (own) return own;
  for (const steam of steamFolders())
    for (const library of steamLibraries(steam)) {
      const found = dataFolder(path.join(library, 'steamapps', 'common', 'Megabonk'));
      if (found) return found;
    }
  return null;
}

// ---------- what is in its files ----------
/** The TrueType file inside one of Unity's font objects. */
function findTrueType(b: Buffer, start: number): Buffer | null {
  for (let i = start; i + 8 < b.length; i += 4) {
    const length = b.readUInt32LE(i);
    const fits = length > 1000 && i + 4 + length <= b.length;
    if (fits && b.readUInt32BE(i + 4) === 0x10000) return b.subarray(i + 4, i + 4 + length);
  }
  return null;
}

export interface Game {
  icons: Icons;
  fonts: Fonts;
  /** The menu's font file, for the overlay itself. */
  ttf: Buffer;
}
/** Everything the reader needs from the data folder. Throws when something is missing. */
export function loadGame(folder: string): Game {
  const wanted = new Set(Object.values(PICTURES).flatMap((names) => Object.keys(names)));
  const pixels = new Map<string, Buffer>();
  let ttf: Buffer | null = null;
  let tables: Buffer | null = null;
  let atlas: Texture | null = null;
  const files = fs.readdirSync(folder).filter((f) => /^sharedassets\d+\.assets$/.test(f));
  for (const file of files.toSorted())
    for (const o of readObjects(path.join(folder, file))) {
      if (o.type === TEXTURE && wanted.has(o.name) && !pixels.has(o.name)) {
        const p = readTexture(o, folder);
        if (p?.w === 32 && p.h === 32 && p.each === 4) pixels.set(o.name, p.d);
      } else if (o.type === TEXTURE && o.name === `${GOAL_FONT} Atlas`) {
        atlas = readTexture(o, folder);
      } else if (o.type === SCRIPT && o.name === GOAL_FONT) {
        tables = o.read();
      } else if (o.type === FONT && o.name === MENU_FONT) {
        ttf ??= findTrueType(o.read(), o.body);
      }
    }
  if (!ttf || !tables || !atlas || pixels.size < PICTURE_COUNT * 0.8)
    throw new Error(
      `This version of Megabonk keeps its icons or letters somewhere else (${pixels.size} of ${PICTURE_COUNT} icons found)`,
    );

  const iconsOf = <K extends Kind>(k: K, names: Partial<Record<string, Names[K]>>): Icon<K>[] =>
    entriesOf(names).flatMap(([file, n]) => {
      const px = pixels.get(file);
      return px ? [{ k, n, px }] : [];
    });
  return {
    icons: {
      w: iconsOf('w', PICTURES.w),
      t: iconsOf('t', PICTURES.t),
      i: iconsOf('i', PICTURES.i),
    },
    fonts: { alagard: menuFont(ttf), pixter: goalFont(tables, atlas) },
    ttf,
  };
}
