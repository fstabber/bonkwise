// Reads Megabonk's quests, unlockables and shop items from the player's own copy of the game.
import fs from 'node:fs';
import path from 'node:path';

import { SCRIPT, readBundle, readObjects, readStringTables } from './unity.ts';
import type { UnityObject } from './unity.ts';

export type UnlockKind = 'weapon' | 'tome' | 'item' | 'character';

export interface QuestDef {
  readonly id: string;
  readonly description: string;
  readonly statName: string;
  readonly target: number;
}

export interface UnlockDef {
  readonly kind: UnlockKind;
  readonly assetName: string;
  readonly name: string;
  readonly purchaseKeys: readonly string[];
  readonly questId: string | null;
  /** Characters also require owning their starting weapon before they can be bought. */
  readonly requiresWeapon?: string;
}

export interface ShopDef {
  readonly shopKey: string;
  readonly name: string;
  readonly maxLevel: number;
  readonly basePrice: number;
  readonly priceMultiplier: number;
  /** Quest required for each level (index 0 = level 1, etc.). Empty means unlocked from the start. */
  readonly questIds: readonly string[];
}

export interface Catalog {
  readonly quests: ReadonlyMap<string, QuestDef>;
  readonly unlocks: readonly UnlockDef[];
  readonly shop: readonly ShopDef[];
}

const SHOP_KEY_BY_ASSET: Readonly<Record<string, { key: string; name: string; extra?: string }>> = {
  Weapons: { key: 'Weapons', name: 'Weapon Slot', extra: 'a_weaponSlots2' },
  Tomes: { key: 'Tomes', name: 'Tome Slot', extra: 'a_tomeSlots2' },
  Refresh: { key: 'Refresh', name: 'Refresh' },
  Skip: { key: 'Skip', name: 'Skip' },
  Banish: { key: 'Banish', name: 'Banish' },
  SilverMultiplier: { key: 'Silver', name: 'Silver Gain' },
  Toggler: { key: 'Toggler', name: 'Toggler' },
  Boombox: { key: 'Boombox', name: 'Boombox' },
};

/** Asset names that differ from the IDs stored in progression.json's purchases array. */
const PURCHASE_ALIASES: Readonly<Record<string, readonly string[]>> = {
  Clank: ['cl4nk'],
  Knight: ['siroofie'],
  Chadwell: ['sirchadwell'],
  WeaponWirelessDagger: ['bluetoothdagger', 'wirelessdagger'],
  WeaponCorruptedSword: ['corruptsword', 'corruptedsword'],
  WeaponLightningBolt: ['lightningstaff', 'lightningbolt'],
  WeaponFireStaff: ['firestaff'],
  WeaponFlameWalker: ['flamewalker'],
  WeaponFrostWalker: ['frostwalker'],
  WeaponSniper: ['sniper', 'sniperrifle'],
  TomeAgility: ['movement', 'movementtome', 'agility'],
  TomeBlood: ['blood', 'bloodtome'],
  TomeHealth: ['health', 'hp'],
  TomeXP: ['xp'],
  TomeProjectileSpeed: ['projectilespeed'],
  'Boss Buster': ['bossbuster'],
  'Cursed Doll': ['curseddoll'],
  Borgar: ['borgor', 'borgar'],
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

function stripRichText(text: string): string {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function readUnityString(b: Buffer, off: number): { value: string; next: number } | null {
  if (off + 4 > b.length) return null;
  const len = b.readUInt32LE(off);
  if (len > 160 || off + 4 + len > b.length) return null;
  return {
    value: b.toString('utf8', off + 4, off + 4 + len),
    next: off + 4 + ((len + 3) & ~3),
  };
}

/** Finds all LocalizedString (GUID + entryId) references inside a MonoBehaviour buffer. */
function findLocalizedRefs(b: Buffer, start: number): { off: number; entryId: bigint }[] {
  const out: { off: number; entryId: bigint }[] = [];
  const guidPrefix = Buffer.from('GUID:', 'ascii');
  let pos = start;
  while (pos < b.length) {
    const idx = b.indexOf(guidPrefix, pos);
    if (idx < 4) break;
    const len = b.readUInt32LE(idx - 4);
    if (len === 37 && idx + 48 <= b.length) {
      const entryOff = idx + ((len + 3) & ~3);
      if (entryOff + 8 <= b.length) {
        out.push({ off: idx - 4, entryId: b.readBigInt64LE(entryOff) });
      }
      pos = entryOff + 8;
    } else {
      pos = idx + 5;
    }
  }
  return out;
}

/** Finds the English localization bundle inside Megabonk_Data/StreamingAssets/aa. */
function findEnglishBundle(dataFolder: string): string | null {
  const aa = path.join(dataFolder, 'StreamingAssets', 'aa');
  try {
    for (const sub of fs.readdirSync(aa)) {
      const dir = path.join(aa, sub);
      if (!fs.statSync(dir).isDirectory()) continue;
      for (const file of fs.readdirSync(dir)) {
        if (file.startsWith('localization-string-tables-english(en)') && file.endsWith('.bundle'))
          return path.join(dir, file);
      }
    }
  } catch {
    // stand-in test game or missing StreamingAssets
  }
  return null;
}

/** Loads English strings (entryId -> text) from the localization bundle, or an empty map if absent. */
function loadEnglishStrings(dataFolder: string): Map<bigint, string> {
  const bundle = findEnglishBundle(dataFolder);
  if (!bundle) return new Map();
  try {
    const nodes = readBundle(bundle);
    const merged = new Map<bigint, string>();
    for (const node of nodes) {
      for (const [id, text] of readStringTables(node.data)) merged.set(id, text);
    }
    return merged;
  } catch {
    return new Map();
  }
}

/** Parses one a_* achievement/quest object. */
function parseQuest(o: UnityObject, strings: ReadonlyMap<bigint, string>): QuestDef | null {
  const b = o.read();
  const needle = Buffer.from(o.name, 'utf8');
  let idx = b.indexOf(needle, o.body);
  while (idx >= 4 && b.readUInt32LE(idx - 4) !== needle.length) {
    idx = b.indexOf(needle, idx + 1);
  }
  if (idx < 4) return null;

  const afterName = idx + ((needle.length + 3) & ~3);
  const stat = readUnityString(b, afterName);
  const statName = stat?.value ?? '';
  const target = stat && stat.next + 4 <= b.length ? b.readInt32LE(stat.next) : 0;

  // LocalizedString references before internalName are title (optional) and description
  const refs = findLocalizedRefs(b, o.body);
  const before = refs.filter((r) => r.off < idx);
  const after = refs.filter((r) => r.off > afterName);

  // Pick the best description text (usually the last ref before internalName)
  const rawDesc =
    before.map((r) => strings.get(r.entryId) ?? '').findLast((s) => s.length > 0) ?? '';

  // Resolve {key} substitutions located right before each LocalizedString after statName
  const subs = new Map<string, string>();
  if (target > 0) subs.set('value', target.toLocaleString('en-US'));
  for (const ref of after) {
    const text = strings.get(ref.entryId);
    if (!text) continue;
    // Key string sits immediately before ref.off (4-byte aligned Unity string)
    for (let back = 8; back <= 40 && ref.off - back >= afterName; back += 4) {
      const candidate = readUnityString(b, ref.off - back);
      if (candidate && candidate.next === ref.off && /^[a-z0-9_]+$/i.test(candidate.value)) {
        subs.set(candidate.value, stripRichText(text));
        break;
      }
    }
  }

  let description = stripRichText(rawDesc);
  for (const [k, v] of subs) {
    description = description.replaceAll(`{${k}}`, v);
  }
  description = description
    .replace(/\{[^}]+\}/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return { id: o.name, description, statName, target: Math.max(0, target) };
}

/** Finds the first referenced object name matching a PathID map inside a MonoBehaviour. */
function findRef(b: Buffer, start: number, byPathId: ReadonlyMap<number, string>): string | null {
  for (let off = start; off + 12 <= b.length; off += 4) {
    if (b.readInt32LE(off) !== 0) continue;
    const hit = byPathId.get(Number(b.readBigInt64LE(off + 4)));
    if (hit) return hit;
  }
  return null;
}

/** Pretty fallback display name from an asset name like "WeaponSluttyRocket" -> "Slutty Rocket". */
function prettifyAssetName(assetName: string, kind: UnlockKind): string {
  const base = assetName.replace(/^(Weapon|Tome)/, '');
  const spaced = base.replace(/([a-z])([A-Z])/g, '$1 $2').trim();
  return kind === 'tome' && !spaced.endsWith('Tome') ? `${spaced} Tome` : spaced;
}

/** Extracts the English display name of an unlockable from its first LocalizedString, with fallback. */
function localizedName(
  b: Buffer,
  start: number,
  assetName: string,
  kind: UnlockKind,
  strings: ReadonlyMap<bigint, string>,
): string {
  const refs = findLocalizedRefs(b, start);
  const first = refs[0] ? strings.get(refs[0].entryId) : undefined;
  const cleaned = first ? stripRichText(first) : '';
  return cleaned && cleaned.length <= 40 ? cleaned : prettifyAssetName(assetName, kind);
}

/** Loads Megabonk's quest, unlock and shop catalog from Megabonk_Data, or null if unavailable. */
export function loadCatalog(dataFolder: string): Catalog | null {
  const assetsFile = path.join(dataFolder, 'sharedassets1.assets');
  if (!fs.existsSync(assetsFile)) return null;

  const scripts = readObjects(assetsFile).filter((o) => o.type === SCRIPT);
  const strings = loadEnglishStrings(dataFolder);

  const achByPathId = new Map<number, string>();
  const quests = new Map<string, QuestDef>();
  for (const o of scripts) {
    if (!o.name.startsWith('a_')) continue;
    achByPathId.set(o.pathId, o.name);
    const q = parseQuest(o, strings);
    if (q) quests.set(q.id, q);
  }
  if (quests.size === 0) return null;

  // Identify scriptPathIds dynamically from known anchor objects so game updates don't break this.
  const sidOf = (name: string) => scripts.find((o) => o.name === name)?.scriptPathId;
  const weaponSid = sidOf('WeaponAxe');
  const tomeSid = sidOf('TomeDamage');
  const itemSid = sidOf('ForbiddenJuice');
  const charSid = sidOf('Calcium');
  const shopSid = sidOf('Refresh');

  const weaponByPathId = new Map<number, string>();
  for (const o of scripts) {
    if (o.scriptPathId === weaponSid) weaponByPathId.set(o.pathId, o.name);
  }

  const unlocks: UnlockDef[] = [];
  const shop: ShopDef[] = [];

  for (const o of scripts) {
    const sid = o.scriptPathId;
    if (sid === shopSid) {
      const meta = SHOP_KEY_BY_ASSET[o.name];
      if (!meta) continue;
      const b = o.read();
      if (b.length < o.body + 44) continue;
      const questId = findRef(b, o.body, achByPathId);
      const questIds = [
        ...(questId ? [questId] : []),
        ...(meta.extra && quests.has(meta.extra) ? [meta.extra] : []),
      ];
      shop.push({
        shopKey: meta.key,
        name: meta.name,
        maxLevel: b.readInt32LE(b.length - 44),
        basePrice: b.readInt32LE(b.length - 16),
        priceMultiplier: b.readFloatLE(b.length - 12),
        questIds,
      });
      continue;
    }

    let kind: UnlockKind | null = null;
    if (sid === weaponSid) kind = 'weapon';
    else if (sid === tomeSid) kind = 'tome';
    else if (sid === itemSid) kind = 'item';
    else if (sid === charSid) kind = 'character';
    if (!kind) continue;

    const b = o.read();
    const questId = findRef(b, o.body, achByPathId);
    const requiresWeapon = kind === 'character' ? findRef(b, o.body, weaponByPathId) : null;
    const name = localizedName(b, o.body, o.name, kind, strings);
    const stripped = o.name.replace(/^(Weapon|Tome)/, '');
    const aliases = PURCHASE_ALIASES[o.name] ?? [];
    const purchaseKeys = [...new Set([norm(o.name), norm(stripped), norm(name), ...aliases])];
    unlocks.push(
      requiresWeapon
        ? { kind, assetName: o.name, name, purchaseKeys, questId, requiresWeapon }
        : { kind, assetName: o.name, name, purchaseKeys, questId },
    );
  }

  return { quests, unlocks, shop };
}
