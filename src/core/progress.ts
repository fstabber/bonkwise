// Turns Megabonk's catalog and the player's local save into Buy / Close Quests / Unlock Next advice.
import type { ProgressItem, ProgressSummary, Tone } from './advice.ts';
import type { Catalog, QuestDef, ShopDef, UnlockDef } from './catalog.ts';
import { ITEMS, TOMES, WEAPONS, isItem, isTome, isWeapon } from './data.ts';
import type { Tier } from './data.ts';
import type { SaveData } from './save.ts';

const TIER_SCORE: Readonly<Record<Tier, number>> = { S: 86, A: 78, B: 60, C: 44 };

const fmt = (n: number) => Math.floor(n).toLocaleString('en-US');

/** Exact Silver prices per level for shop upgrades whose curve doesn't match a simple power. */
const SHOP_PRICES: Readonly<Record<string, readonly number[]>> = {
  Refresh: [8, 15, 24, 33, 43, 55],
  Skip: [8, 15, 24, 33, 43, 55],
  Banish: [8, 15, 24, 33, 43, 55],
  Weapons: [100, 200],
  Tomes: [100, 200],
};

/** Silver cost for the next level of a shop upgrade. Uses live game prices when available. */
export function shopPrice(
  item: ShopDef,
  level: number,
  livePrices?: Readonly<Record<string, readonly number[]>>,
): number {
  const live = livePrices?.[item.shopKey]?.[level];
  if (live !== undefined && live >= 0) return live;
  const known = SHOP_PRICES[item.shopKey]?.[level];
  if (known !== undefined) return known;
  if (item.basePrice <= 0) return 0;
  return Math.round(item.basePrice * (level + 1) ** item.priceMultiplier);
}

/** Whether an unlockable has already been bought in progression.json. */
export function isPurchased(unlock: UnlockDef, save: SaveData): boolean {
  return unlock.purchaseKeys.some((k) => save.purchases.has(k));
}

/** Live stat value for a quest, falling back to live counts for meta-stats. */
function questCurrent(quest: QuestDef, save: SaveData): number {
  const fromStats = save.stats.get(quest.statName) ?? 0;
  if (quest.statName === 'questsCompleted') return Math.max(fromStats, save.achievements.size);
  if (quest.statName === 'unlocksPurchased') return Math.max(fromStats, save.purchases.size);
  return fromStats;
}

/** How valuable an unlockable is for runs, using Bonkwise's own ratings. */
function unlockPriority(unlock: UnlockDef): number {
  if (unlock.kind === 'weapon' && isWeapon(unlock.name))
    return TIER_SCORE[WEAPONS[unlock.name].tier];
  if (unlock.kind === 'tome' && isTome(unlock.name)) return TIER_SCORE[TOMES[unlock.name].tier];
  if (unlock.kind === 'item' && isItem(unlock.name)) {
    const info = ITEMS[unlock.name];
    if (info.special) return 82;
    if ((info.hit ?? 0) >= 0.15 || (info.damage ?? 0) >= 0.12) return 76;
    if ((info.economy ?? 0) >= 10) return 74;
    return 62;
  }
  if (unlock.kind === 'character') return 70;
  return 55;
}

/** Human-friendly label for the next level of a shop upgrade. */
function shopLabel(item: ShopDef, level: number): string {
  if (item.shopKey === 'Weapons') return `${level === 0 ? '3rd' : '4th'} Weapon Slot`;
  if (item.shopKey === 'Tomes') return `${level === 0 ? '3rd' : '4th'} Tome Slot`;
  if (item.maxLevel <= 1) return item.name;
  return `${item.name} Lv.${level + 1}`;
}

/** Priority of the next level of a shop upgrade. */
function shopPriority(item: ShopDef, level: number): number {
  switch (item.shopKey) {
    case 'Weapons':
      return level === 0 ? 100 : 96;
    case 'Tomes':
      return level === 0 ? 98 : 94;
    case 'Toggler':
      return 92;
    case 'Banish':
      return level === 0 ? 90 : Math.max(66, 82 - level * 4);
    case 'Refresh':
      return level < 2 ? 86 - level * 4 : Math.max(64, 78 - level * 3);
    case 'Skip':
      return level === 0 ? 84 : Math.max(62, 76 - level * 3);
    case 'Silver':
      return level < 4 ? 75 - level * 2 : Math.max(48, 66 - level);
    case 'Boombox':
      return 20;
    default:
      return 50;
  }
}

/** Required quest ID for the next level of a shop upgrade, or null if unlocked. */
function shopNextQuest(item: ShopDef, level: number): string | null {
  if (item.questIds.length === 0) return null;
  if (item.questIds.length > 1) return item.questIds[level] ?? item.questIds.at(-1) ?? null;
  return item.questIds[0] ?? null;
}

function prettyQuestId(id: string): string {
  return id
    .replace(/^a_/, '')
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Builds a reverse map from questId -> what it unlocks (shop upgrade or unlockable). */
function rewardsByQuest(catalog: Catalog): Map<string, string> {
  const map = new Map<string, string>();
  for (const s of catalog.shop) {
    s.questIds.forEach((qid, idx) => {
      map.set(qid, shopLabel(s, idx));
    });
  }
  for (const u of catalog.unlocks) {
    if (u.questId && !map.has(u.questId)) map.set(u.questId, u.name);
  }
  return map;
}

/** Meta-counters that advance passively rather than being an actionable in-run quest. */
const META_STATS = new Set(['questsCompleted', 'unlocksPurchased', 'challengesCompleted']);

/** Computes Buy Next, Close Quests, and Unlock Next from the game catalog and player save. */
export function buildProgress(catalog: Catalog, save: SaveData): ProgressSummary {
  const rewards = rewardsByQuest(catalog);

  // 1. BUY NEXT: best affordable Shop upgrade + best ready-to-buy Unlock + at most 1 savings goal
  const shopNow: { item: ProgressItem; priority: number }[] = [];
  const unlockNow: { item: ProgressItem; priority: number }[] = [];
  const saveFor: { item: ProgressItem; priority: number }[] = [];

  const weaponsByAsset = new Map<string, UnlockDef>();
  for (const u of catalog.unlocks) {
    if (u.kind === 'weapon') weaponsByAsset.set(u.assetName, u);
  }
  const hasWeapon = (assetName: string) => {
    const w = weaponsByAsset.get(assetName);
    if (!w) return true;
    return !w.questId || isPurchased(w, save);
  };

  for (const s of catalog.shop) {
    const level = save.shopItems[s.shopKey] ?? 0;
    if (level >= s.maxLevel) continue;
    const req = shopNextQuest(s, level);
    if (req && !save.achievements.has(req)) continue;
    const price = shopPrice(s, level, save.shopPrices);
    const short = Math.max(0, price - save.silver);
    const priority = shopPriority(s, level);
    if (short === 0) {
      const detail = price === 0 ? 'Free — claim in Shop' : `${price} Silver — buy in Shop`;
      shopNow.push({ priority, item: { title: shopLabel(s, level), detail, tone: 'good' } });
    } else if (priority >= 80) {
      const detail = `${price} Silver (need ${short} more) · save up`;
      saveFor.push({ priority, item: { title: shopLabel(s, level), detail, tone: 'mid' } });
    }
  }

  for (const u of catalog.unlocks) {
    if (!u.questId) continue;
    if (!save.achievements.has(u.questId)) continue;
    if (isPurchased(u, save)) continue;
    if (u.requiresWeapon && !hasWeapon(u.requiresWeapon)) continue;
    const where = u.kind === 'character' ? 'Character Select' : 'Unlocks';
    const price = save.unlockPrices?.[u.assetName];
    const short = price !== undefined ? Math.max(0, price - save.silver) : 0;
    const detail =
      price === undefined
        ? `Unlocked — buy in ${where}`
        : short === 0
          ? `${price} Silver — buy in ${where}`
          : `${price} Silver (need ${short} more) · ${where}`;
    const tone: Tone = short === 0 ? 'good' : 'mid';
    if (short === 0) {
      unlockNow.push({ priority: unlockPriority(u), item: { title: u.name, detail, tone } });
    } else if (unlockPriority(u) >= 75) {
      saveFor.push({ priority: unlockPriority(u), item: { title: u.name, detail, tone } });
    }
  }

  shopNow.sort((a, b) => b.priority - a.priority);
  unlockNow.sort((a, b) => b.priority - a.priority);
  saveFor.sort((a, b) => b.priority - a.priority);

  const topSave = saveFor[0]?.item;
  const nowLimit = topSave ? 2 : 3;
  const pickedNow: ProgressItem[] = [];
  // Mix 1 best Shop upgrade and 1 best Unlock so Unlocks aren't crowded out by repeatable Shop levels.
  if (shopNow[0]) pickedNow.push(shopNow[0].item);
  if (unlockNow[0] && pickedNow.length < nowLimit) pickedNow.push(unlockNow[0].item);
  const rest = [...shopNow.slice(1), ...unlockNow.slice(1)].toSorted(
    (a, b) => b.priority - a.priority,
  );
  for (const x of rest) {
    if (pickedNow.length >= nowLimit) break;
    pickedNow.push(x.item);
  }
  const buy = [...pickedNow, ...(topSave ? [topSave] : [])];

  // 2. CLOSE QUESTS: actionable in-run stat quests with real progress (no meta-counters like "complete N quests")
  const closeCandidates: { questId: string; item: ProgressItem; score: number }[] = [];
  for (const q of catalog.quests.values()) {
    if (save.achievements.has(q.id)) continue;
    if (!q.statName || q.target <= 0 || META_STATS.has(q.statName)) continue;
    const reward = rewards.get(q.id);
    if (!q.description && !reward) continue; // Steam-only internal achievements without a quest card
    const cur = questCurrent(q, save);
    if (cur <= 0) continue;
    const pct = Math.min(0.999, cur / q.target);
    const cosmetic = /^a_(skin|hat)_/i.test(q.id);
    const title = reward ?? prettyQuestId(q.id);
    const pctText = `${Math.floor(pct * 100)}%`;
    const progress = `${fmt(cur)} / ${fmt(q.target)} (${pctText})`;
    const detail = q.description ? `${progress} · ${q.description}` : progress;
    const tone: Tone = pct >= 0.75 ? 'good' : 'mid';
    // Prefer gameplay quests over cosmetics, and reward-bearing quests over plain milestones
    const score = pct + (cosmetic ? -0.35 : 0) + (reward ? 0.05 : 0);
    closeCandidates.push({ questId: q.id, score, item: { title, detail, tone } });
  }

  closeCandidates.sort((a, b) => b.score - a.score);
  const pickedClose = closeCandidates.slice(0, 3);
  const shownQuestIds = new Set(pickedClose.map((x) => x.questId));
  const quests = pickedClose.map((x) => x.item);

  // 3. UNLOCK NEXT: actionable locked unlockables (skip passive meta-counters when concrete runs exist)
  const unlockCandidates: { item: ProgressItem; priority: number }[] = [];

  for (const u of catalog.unlocks) {
    if (!u.questId || save.achievements.has(u.questId) || shownQuestIds.has(u.questId)) continue;
    const q = catalog.quests.get(u.questId);
    if (!q || META_STATS.has(q.statName)) continue;
    const detail = formatUnlockRequirement(q, save);
    unlockCandidates.push({
      priority: unlockPriority(u),
      item: { title: u.name, detail, tone: 'none' },
    });
  }

  unlockCandidates.sort((a, b) => b.priority - a.priority);
  const unlocks = unlockCandidates.slice(0, 2).map((x) => x.item);

  return { silver: save.silver, buy, quests, unlocks };
}

function formatUnlockRequirement(q: QuestDef, save: SaveData): string {
  const base = q.description || prettyQuestId(q.id);
  if (q.statName && q.target > 0) {
    const cur = questCurrent(q, save);
    if (cur > 0) return `${base} (${fmt(cur)} / ${fmt(q.target)})`;
  }
  return base;
}
