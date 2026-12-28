// Megabonk pick helper: game data and scoring. No DOM in here.
const RAR = { Common: 1, Uncommon: 1.2, Rare: 1.4, Epic: 1.6, Legendary: 2 };

// Weapon stats: label and how the game prints them
const WS = {
  dmg: ['Damage', 'n'], proj: ['Projectile Count', 'n'], bounce: ['Projectile Bounces', 'n'],
  cc: ['Crit Chance', 'p'], cd: ['Crit Damage', 'p'], size: ['Size', 'x'],
  ps: ['Projectile Speed', 'n'], dur: ['Duration', 'n'], kb: ['Knockback', 'n']
};
// Character stats: label, print style, usual shrine amount
const GS = {
  jump: ['Extra Jumps', 'n', 1], move: ['Movement Speed', 'x', .15], proj: ['Projectile Count', 'n', 1],
  dmg: ['Damage', 'x', .08], as: ['Attack Speed', 'p', .075], cc: ['Crit Chance', 'p', .07], cd: ['Crit Damage', 'x', .1],
  bounce: ['Projectile Bounces', 'n', 1], hp: ['Max HP', 'n', 25], shield: ['Shield', 'n', 25], regen: ['HP Regen', 'n', 40],
  armor: ['Armor', 'p', .12], eva: ['Evasion', 'p', .1], ls: ['Lifesteal', 'p', .1], size: ['Size', 'x', .08],
  dur: ['Duration', 'x', .15], ps: ['Projectile Speed', 'x', .15], kb: ['Knockback', 'x', .2], elite: ['Damage to Elites', 'x', .1],
  xp: ['XP Gain', 'x', .07], luck: ['Luck', 'p', .07], gold: ['Gold Gain', 'x', .12], silver: ['Silver Gain', 'x', .12],
  pickup: ['Pickup Range', 'n', .2], pdrop: ['Powerup Drop Chance', 'x', .05], pmul: ['Powerup Multiplier', 'x', .1],
  espawn: ['Elite Spawn Increase', 'x', .1], thorns: ['Thorns', 'n', 15], diff: ['Difficulty', 'p', .035], jh: ['Jump Height', 'n', 1], over: ['Overheal', 'n', 10]
};
const G0 = { hp: 100, regen: 10, over: 0, shield: 0, armor: 0, eva: .01, ls: 0, thorns: 0, dmg: 1, cc: .01, cd: 2, as: 1, proj: 0, bounce: 0, size: 1, ps: 1, dur: 1, elite: 1, kb: 1, move: 1, jump: 0, jh: 7, luck: 0, diff: 0, pickup: 5, xp: 1, gold: 1, silver: 1, espawn: 1, pmul: 1, pdrop: 1 };

// name: [tier, size weight, duration weight, base stats, common upgrade, effect]
const WEAPONS = {
  'Revolver': ['A', 0, 0, { dmg: 5, proj: 6, bounce: 0, cc: .05, cd: 0, ps: 2 }, { dmg: 2.5, proj: 1, bounce: 1, cc: .1, cd: .2, ps: .4 }, 'Fires a burst of six bullets'],
  'Firestaff': ['C', 1, 0, { dmg: 10, proj: 1, size: 1, ps: .5 }, { dmg: 2.5, proj: 1, size: .16, ps: .1 }, 'Fireballs that explode and hit groups'],
  'Aura': ['S', 1.2, 0, { dmg: 6, size: 1 }, { dmg: 1.4, size: .14 }, 'Constant damage around you'],
  'Lightning Staff': ['A', .5, 0, { dmg: 7, proj: 1, bounce: 0, size: 1 }, { dmg: 2, proj: 1, bounce: 1, size: .2 }, 'Strikes nearby enemies, chains with bounces'],
  'Bow': ['A', .3, 0, { dmg: 9, proj: 1, cc: 0, cd: 0, size: 1, ps: 1.5 }, { dmg: 1.8, proj: 1, cc: .08, cd: .18, size: .2, ps: .3 }, 'Arrows that pierce through lines'],
  'Bone': ['B', 0, 0, { dmg: 11, proj: 1, bounce: 1, ps: .4, kb: 1.3 }, { dmg: 2.5, proj: 1, bounce: 1, ps: .2, kb: .3 }, 'Bounces between enemies'],
  'Flamewalker': ['S', .8, .6, { dmg: 5, proj: 1, size: 1, dur: 1.5 }, { dmg: 2, proj: 1, size: .15, dur: .18 }, 'Leaves a burning trail as you run'],
  'Sword': ['C', .8, 0, { dmg: 11, proj: 1, size: 1, kb: 2 }, { dmg: 2, proj: 1, size: .2, kb: .5 }, 'Melee slash through several enemies'],
  'Chunkers': ['C', .7, 0, { dmg: 12, proj: 2, size: 1, ps: 1.5, kb: 2.5 }, { dmg: 3, proj: 1, size: .2, ps: .4, kb: .6 }, 'Rocks that orbit you'],
  'Aegis': ['S', .8, 0, { dmg: 10, proj: 2, size: 1, kb: 3 }, { dmg: 2, proj: 1, size: .15, kb: .8 }, 'Blocks attacks and sends shockwaves'],
  'Bananarang': ['A', .6, 0, { dmg: 9, proj: 1, size: 1, ps: 1 }, { dmg: 2, proj: 1, size: .14, ps: .1 }, 'Flies out and comes back'],
  'Axe': ['A', .8, .4, { dmg: 6, proj: 2, size: 1, dur: .8 }, { dmg: 1.5, proj: 1, size: .1, dur: .08 }, 'Spinning axes that linger'],
  'Space Noodle': ['B', .5, .4, { dmg: 10, size: 1, dur: 4 }, { dmg: 2, size: .2, dur: .2 }, 'Links to an enemy and hurts what is between'],
  'Sniper Rifle': ['A', .3, 0, { dmg: 22, proj: 1, cc: .05, size: 1 }, { dmg: 4, proj: 1, size: .13 }, 'Long piercing shots, great on bosses'],
  'Slutty Rocket': ['C', 0, 0, { dmg: 11, proj: 1, cc: .05, ps: 1 }, { dmg: 2, proj: 1, cc: .08, ps: .2 }, 'Homing rockets'],
  'Shotgun': ['C', .3, 0, { dmg: 9, proj: 1, cc: .05, size: 1, kb: 2.5 }, { dmg: 3, proj: 1, cc: .07, size: .15, kb: .15 }, 'Close-range burst'],
  'Mines': ['C', .8, .3, { dmg: 10, proj: 1, size: 1, dur: 4 }, { dmg: 3, proj: 1, size: .15, dur: .4 }, 'Drops mines behind you'],
  'Wireless Dagger': ['B', 0, 0, { dmg: 9, proj: 1, bounce: 1, ps: .8 }, { dmg: 2, proj: 1, bounce: 1, ps: .1 }, 'Homing daggers that bounce'],
  'Frostwalker': ['B', 1, .6, { dmg: 9, size: 1, dur: 1.6 }, { dmg: 2, size: .1, dur: .12 }, 'Freezes and hurts nearby enemies'],
  'Tornado': ['C', .8, .4, { dmg: 8, proj: 1, size: 1, dur: 1.2, ps: 20, kb: 3 }, { dmg: 2, proj: 1, size: .14, dur: .12, ps: .2, kb: .2 }, 'Tornadoes that push enemies away'],
  'Dexecutioner': ['S', .7, 0, { dmg: 9, proj: 1, cc: 0, size: 1 }, { dmg: 2, proj: 1, cc: .05, size: .2 }, 'Piercing blade that can execute'],
  'Blood Magic': ['S', .7, 0, { dmg: 9, proj: 1, size: 1 }, { dmg: 1.5, proj: 1, size: .15 }, 'Kills can raise your Max HP'],
  'Black Hole': ['B', 1, .6, { dmg: 4, proj: 1, size: 1, dur: 2 }, { dmg: 1.3, proj: 1, size: .13, dur: .12 }, 'Pulls enemies together'],
  'Poison Flask': ['C', 1, .6, { dmg: 1, proj: 1, size: 1, dur: 3, ps: 12 }, { dmg: .5, proj: 1, size: .15, dur: 1, ps: 2 }, 'Leaves poison pools'],
  'Katana': ['S', .6, 0, { dmg: 11, proj: 1, cc: 0, cd: 0, size: 1 }, { dmg: 2.2, proj: 1, cc: .08, cd: .2, size: .2 }, 'Fast slashes at the closest enemy'],
  "Dragon's Breath": ['C', .8, .5, { dmg: 16, size: 1, dur: 1.5 }, { dmg: 3, size: .15, dur: .2 }, 'A rotating flame'],
  'Dice': ['S', .3, 0, { dmg: 3.5, proj: 1, cc: .17, cd: 0, size: 1, ps: .6 }, { dmg: 2, proj: 1, cc: .1, cd: .2, size: .15, ps: .2 }, 'Sixes permanently add Crit Chance'],
  'Hero Sword': ['B', .8, 0, { dmg: 11, proj: 1, size: 1, ps: 30 }, { dmg: 2, proj: 1, size: .15, ps: 4 }, 'Slash plus a ranged wave'],
  'Corrupted Sword': ['A', .8, 0, { dmg: 12, proj: 1, size: 1, ps: 30 }, { dmg: 2, proj: 1, size: .15, ps: 4 }, 'Stronger the lower your HP'],
  'Scythe': ['A', .8, 0, { dmg: 10, size: 1 }, { dmg: 2, size: .2 }, 'Full-circle sweep']
};
const TIERW = { S: 1.25, A: 1.1, B: .95, C: .85 };

// name: [stat, common amount, tier]
const TOMES = {
  'Quantity Tome': ['proj', 1, 'A'], 'Damage Tome': ['dmg', .08, 'A'], 'Cooldown Tome': ['as', .075, 'A'], 'Precision Tome': ['cc', .07, 'A'],
  'XP Tome': ['xp', .07, 'S'], 'Luck Tome': ['luck', .07, 'S'], 'Agility Tome': ['move', .15, 'A'], 'Size Tome': ['size', .1, 'B'],
  'Health Tome': ['hp', 25, 'B'], 'Shield Tome': ['shield', 25, 'B'], 'Armor Tome': ['armor', .12, 'B'], 'Bloody Tome': ['ls', .1, 'B'],
  'Duration Tome': ['dur', .15, 'B'], 'Attraction Tome': ['pickup', .75, 'B'], 'Regen Tome': ['regen', 40, 'B'], 'Evasion Tome': ['eva', .1, 'C'],
  'Thorns Tome': ['thorns', 15, 'B'], 'Golden Tome': ['gold', .12, 'C'], 'Silver Tome': ['silver', .12, 'C'], 'Knockback Tome': ['kb', .2, 'C'],
  'Projectile Speed Tome': ['ps', .15, 'C'], 'Cursed Tome': ['diff', .035, 'S'], 'Chaos Tome': [null, 0, 'C']
};

// name: [effect, model]. d = stat changes (calculated). h = average extra damage per hit, m = damage multiplier,
// s = survival points, e = economy points (all four are estimates).
const ITEMS = {
  'Giant Fork': ['Crits can become 4x Megacrits. +15% Crit Chance', { d: { cc: .15 }, fork: 1 }],
  'Big Bonk': ['2% chance to deal 20x damage', { h: .23 }], 'Moldy Cheese': ['40% chance to poison', { h: .15 }],
  'Spicy Meatball': ['25% chance to explode for 65% damage', { h: .16 }], 'Power Gloves': ['8% chance to create a giant blast', { h: .12, s: 2 }],
  'Lightning Orb': ['25% chance to call stunning lightning', { h: .25, s: 3 }], 'Dragonfire': ['15% chance to summon dragon fire', { h: .15 }],
  'Ice Cube': ['Chance to deal ice damage and freeze', { h: .1, s: 4 }], 'Unstable Transfusion': ['35% chance to apply Bloodmark', { h: .12 }],
  'Moldy Gloves': ['Creates a toxic cloud on hit', { h: .08 }], "Joe's Dagger": ['1% execute chance, executes add damage', { h: .25 }],
  'Thunder Mitts': ['Calls lightning every 10 seconds', { h: .05 }], 'Soul Harvester': ['Kills summon two homing souls', { m: .25 }],
  'Cursed Doll': ['Curses an enemy for 30% of its Max HP per second', { m: .12 }], 'Slutty Cannon': ['Chance to fire a rocket on kill', { m: .1 }],
  'Ghost': ['Summons a ghost when you use objects', { m: .05 }], 'Bob (Dead)': ['Summons Bob as you move', { m: .06 }],
  "Grandma's Secret Tonic": ['Crits have a 50% chance to explode for 50% damage', { tonic: 1 }],
  'Overpowered Lamp': ['Extra roll for every on-hit effect', { lamp: 1 }],
  'Backpack': ['+1 Projectile Count', { d: { proj: 1 } }], 'Battery': ['+8% Attack Speed', { d: { as: .08 } }],
  'Forbidden Juice': ['+10% Crit Chance', { d: { cc: .1 } }], 'Gym Sauce': ['+10% Damage', { d: { dmg: .1 } }],
  'Beer': ['+20% Damage, -5% Max HP', { d: { dmg: .2, hp: -4 } }], 'Demonic Soul': ['Damage per kill, up to +100%', { m: .3 }],
  'Idle Juice': ['Up to double damage while standing still', { m: .06 }], 'Scarf': ['+33% damage while in the air', { m: .1 }],
  'Tactical Glasses': ['+20% damage to enemies above 90% HP', { m: .08 }], 'Brass Knuckles': ['+20% damage to nearby enemies', { m: .08 }],
  'Boss Buster': ['+15% damage to elites and bosses', { m: .05 }], 'Beefy Ring': ['+20% damage per 100 Max HP', { ring: 1, d: { hp: 10 } }],
  'Gamer Goggles': ['More damage the lower your HP', { m: .1 }], 'Turbo Skates': ['Turns Movement Speed into Attack Speed', { skates: 1 }],
  'Credit Card (Red)': ['Permanent damage for each chest', { m: .1 }], 'Credit Card (Green)': ['Permanent Luck for each chest', { d: { luck: .08 } }],
  'Clover': ['+10% Luck', { d: { luck: .1 } }], 'Feathers': ['+1 extra jump, jump farther', { d: { jump: 1 }, s: 2 }],
  'Turbo Socks': ['+15% Movement Speed', { d: { move: .15 } }], "Coward's Cloak": ['Speed when hit, +5% Movement Speed', { d: { move: .05 }, s: 3 }],
  'Oats': ['+25 Max HP', { d: { hp: 25 } }], 'Medkit': ['+45 HP Regen', { d: { regen: 45 } }], 'Slippery Ring': ['+15% Evasion', { d: { eva: .15 } }],
  'Holy Book': ['+100 Max HP, +50 HP Regen, healing deals damage', { d: { hp: 100, regen: 50 }, m: .05 }], 'Spiky Shield': ['+10% Armor, Thorns scale with Armor', { d: { armor: .1 } }],
  'Demonic Blood': ['+9 Max HP, some Armor and Thorns', { d: { hp: 9, armor: .02 } }], 'Chonkplate': ['+20% Lifesteal and more Overheal', { d: { ls: .2 }, s: 4 }],
  'Leeching Crystal': ['+50% Max HP, -50% HP Regen', { leech: 1 }], 'Mirror': ['Reflects damage, brief invulnerability', { s: 9 }],
  'Za Warudo': ['Saves you once from a killing blow', { s: 26 }], 'Speed Boi': ['Below 50% HP: slows time, doubles damage', { s: 9, m: .1 }],
  'Demonic Blade': ['Crits can heal you', { blade: 1 }], 'Borgar': ['Kills can drop healing burgers', { s: 5 }], 'Slurp Gloves': ['Heals 7.5% on hit every 9 seconds', { s: 6 }],
  'Gas Mask': ['Armor and Lifesteal per poisoned enemy', { gas: 1 }], 'Phantom Shroud': ['Dodging gives speed and a 2x hit', { s: 2 }], 'Campfire': ['Heals while standing still', { s: 1 }],
  'Ice Crystal': ['Chance to freeze, executes low-HP enemies', { m: .06, s: 4 }], 'Kevin': ['Punches you to trigger effects', { s: -3 }],
  'Energy Core': ['Shorter cooldowns', { m: .1 }], 'Eagle Claw': ['High damage to airborne enemies', { m: .05 }], 'Bloody Cleaver': ['Lifesteal triggers Bloodmark', { m: .06 }],
  'Electric Plug': ['Shock when you get hurt', { s: 1 }], 'Cactus': ['Shoots thorns when you get hurt', { s: 1 }], 'Toxic Barrel': ['Poison cloud when you get hurt', { s: 2 }], "Quin's Mask": ['Thorns damage may explode', { s: 1 }],
  'Time Bracelet': ['+8% XP Gain', { d: { xp: .08 } }], 'Echo Shard': ['Kills can drop bonus XP', { e: 9 }], 'Sucky Magnet': ['Regularly pulls all XP to you', { e: 16 }], 'Shattered Knowledge': ['XP crystals pass through enemies', { e: 3 }],
  'Key': ['Chance to open chests for free', { e: 8 }], 'Golden Glove': ['+15% Gold from enemies', { d: { gold: .15 } }], 'Golden Sneakers': ['Gold while you move', { e: 5 }], 'Golden Shield': ['Gold when you get hurt', { e: 2 }],
  'Wrench': ['Shrines charge faster and pay more', { e: 7 }], 'Beacon': ['Healing zones at shrines, +2 shrines later', { e: 5 }], 'Anvil': ['Extra stat on every weapon upgrade', { e: 20 }], 'Pot (Stainless Steel)': ['+10 weapon level cap', { e: 4 }],
  'Skuleg': ['+7% Difficulty', { d: { diff: .07 } }], 'Cursed Grabbies': ['+10% Difficulty, 0.8x Max HP, curses on hit', { d: { diff: .1, hp: -15 }, h: .08 }], 'Golden Ring': ['No reliable effect known', { e: 0 }]
};

// name: [starting weapon, base stats, per level, passive]
const CHARS = {
  'CL4NK': ['Revolver', { hp: 40, shield: 50, move: 1.07, jh: 9, pickup: 8 }, { cc: .01, hp: 1 }, '+1% Crit Chance per level'],
  'Fox': ['Firestaff', { luck: .15, eva: .06, jh: 8, pickup: 9 }, { luck: .015 }, '+1.5% Luck per level'],
  'Sir Oofie': ['Sword', { hp: 150, armor: .17 }, { armor: .01 }, '+1% Armor per level'],
  'Megachad': ['Aura', { hp: 120, jh: 8 }, {}, 'Flexing blocks damage (not counted here)'],
  'Monke': ['Bananarang', { hp: 135, dmg: 1.2, jh: 9 }, { hp: 2 }, '+2 HP per level, climbs walls'],
  'Calcium': ['Bone', { move: 1.2, jh: 9, pickup: 8 }, { dmg: .0075 }, 'Damage per level and from speed'],
  'Ogre': ['Axe', { hp: 140, armor: .06, move: .9, luck: -.01 }, { dmg: .015 }, '+1.5% Damage per level'],
  'Noelle': ['Frostwalker', { move: 1.1, eva: .06 }, { size: .0075 }, '+0.75% Size per level'],
  'Bandit': ['Dexecutioner', { move: 1.1, eva: .1 }, { as: .01 }, '+1% Attack Speed per level'],
  'Ninja': ['Katana', { move: 1.2, eva: .06, jh: 9, pickup: 8 }, { eva: .005 }, '+0.5% Evasion per level'],
  'Robinette': ['Bow', { move: 1.1 }, { gold: .01 }, '+1% Gold Gain per level'],
  'Bush': ['Sniper Rifle', { eva: .1, pickup: 11 }, { cd: .01 }, '+1% Crit Damage per level'],
  'Athena': ['Aegis', { hp: 125, armor: .17, thorns: 5 }, { thorns: 2 }, '+2 Thorns per level'],
  'Amog': ['Poison Flask', { hp: 130, armor: .12, size: 1.2, dur: 1.2, pickup: 10 }, {}, 'Stronger poison (not counted here)'],
  'Birdo': ['Tornado', { move: 1.1, jump: 1 }, {}, 'Airborne damage (not counted here)'],
  'Vlad': ['Blood Magic', { ls: .05 }, { ls: .01 }, '+1% Lifesteal per level'],
  'Spaceman': ['Black Hole', { xp: 1.05 }, { xp: .015 }, '+1.5% XP per level'],
  'Tony McZoom': ['Wireless Dagger', {}, {}, 'Charges electricity while moving (not counted here)'],
  'Dicehead': ['Dice', {}, {}, 'Random stats per level (not counted here)'],
  'Sir Chadwell': ['Corrupted Sword', {}, { diff: .01 }, '+1% Difficulty per level'],
  'Roberto': ['Scythe', {}, {}, 'Free chests over time (not counted here)']
};
const KNOWN0 = ['Sword', 'Flamewalker', 'Lightning Staff', 'Firestaff', 'Chunkers', 'Bone', 'Bow', 'Revolver', 'Aura', 'Aegis',
  'Agility Tome', 'Cooldown Tome', 'Damage Tome', 'Evasion Tome', 'Golden Tome', 'Health Tome', 'Knockback Tome', 'Precision Tome', 'Projectile Speed Tome', 'Regen Tome', 'Shield Tome', 'Silver Tome', 'Size Tome', 'Quantity Tome'];

const clone = o => JSON.parse(JSON.stringify(o));
const r3 = v => Math.round(v * 1000) / 1000;

function newRun(char, level = 1) {
  const [w, base, per] = CHARS[char], g = { ...G0, ...base };
  for (const k in per) g[k] = r3(g[k] + per[k] * level);
  return { v: 1, char, lvl: level, mode: 'fine', tab: 'level', weapons: [{ n: w, l: 1, st: { ...WEAPONS[w][3] } }], tomes: [], items: [], g, offers: [null, null, null], slotsW: 2, slotsT: 2, gold: 0, refresh: 0, known: [...KNOWN0] };
}
const has = (S, n) => (S.items.find(i => i.n === n) || { c: 0 }).c;

// One weapon's damage, where a fresh copy of any weapon equals its tier weight
function weaponIndex(w, g, S) {
  const [tier, a, d, base] = WEAPONS[w.n];
  const calc = (st, g, fork) => {
    const cc = Math.max(0, (st.cc || 0) + g.cc);
    let cd = g.cd + (st.cd || 0);
    if (fork) cd *= 1 + Math.min(1, .14 * fork) * (1 + .0375 * (fork - 1));
    const hits = st.proj != null ? Math.max(1, st.proj + g.proj) * (1 + .5 * ((st.bounce || 0) + (st.bounce != null ? g.bounce : 0))) : 1;
    return st.dmg * g.dmg * g.as * hits * (1 + cc * (cd - 1)) * Math.pow((st.size || 1) * g.size, st.size != null ? a : 0)
      * Math.pow((st.dur || 1) * g.dur, d) * Math.pow((st.ps || 1) * g.ps, .04);
  };
  return TIERW[tier] * calc(w.st, g, has(S, 'Giant Fork')) / calc(base, G0, 0);
}
function totalDamage(S) {
  let g = S.g;
  if (has(S, 'Turbo Skates')) g = { ...g, as: g.as + Math.max(0, g.move - 1) * .8 * has(S, 'Turbo Skates') };
  let t = 0, hit = 0, mul = 1;
  // The character's own starting weapon is the one the build is made for
  for (const w of S.weapons) t += weaponIndex(w, g, S) * (CHARS[S.char][0] === w.n ? 1.25 : 1);
  for (const it of S.items) {
    const m = (ITEMS[it.n] || [])[1] || {};
    if (m.h) hit += m.h * it.c;
    if (m.m) mul *= 1 + m.m * it.c;
    if (m.ring) mul *= 1 + .002 * g.hp * it.c;
    if (m.tonic) mul *= 1 + .3 * Math.min(1, g.cc + .05) * it.c;
  }
  return (t || .01) * mul * (1 + hit * (1 + has(S, 'Overpowered Lamp')));
}
function survival(S) {
  const g = S.g;
  const ehp = Math.max(10, g.hp * (has(S, 'Leeching Crystal') ? 1.5 : 1) + 1.3 * g.shield) / (1 - Math.min(.85, g.armor)) / (1 - Math.min(.75, g.eva));
  let s = 45 * Math.log(ehp) + 40 * (1 - Math.pow(.4, Math.max(0, g.jump))) + 75 * Math.log(Math.max(.5, g.move))
    + 40 * Math.log(1 + 1.5 * g.ls) + 8 * Math.log(1 + g.regen / 60) + 12 * Math.log(Math.max(.5, g.kb)) + g.thorns * .08 + g.over * .1;
  for (const it of S.items) {
    const m = (ITEMS[it.n] || [])[1] || {};
    if (m.s) s += m.s * it.c;
    if (m.blade) s += 14 * Math.min(1, g.cc + .05) * it.c;
    if (m.gas) s += (has(S, 'Moldy Cheese') ? 9 : 2) * it.c;
  }
  return s;
}
function economy(S) {
  const g = S.g, f = Math.max(.3, 1.3 - S.lvl / 40);
  let e = f * (100 * (g.xp - 1) + 85 * g.luck + 25 * (g.gold - 1)) + 5 * (g.silver - 1) + 14 * Math.log(Math.max(1, g.pickup)) - 90 * g.diff
    + 25 * (g.pdrop - 1) + 20 * (g.pmul - 1) - 15 * (g.espawn - 1) + 30 * (g.elite - 1);
  for (const it of S.items) { const m = (ITEMS[it.n] || [])[1] || {}; if (m.e) e += m.e * it.c * f; }
  e += 5 * (S.tomes.find(t => t.n === 'Chaos Tome') || { l: 0 }).l;
  return e;
}
const MODES = { hurt: [.75, 1.9, .8], fine: [1, 1, 1], slow: [1.35, .55, .8] };

function addStat(g, k, v) {
  if (k === 'eva') { const x = g.eva / (1 - Math.min(.95, g.eva)) + v; g.eva = r3(Math.max(0, x / (1 + x))); return; } // every bit of evasion adds less than the last: 3 rings show 38%, 4 show 43%
  g[k] = r3(k === 'pickup' ? g[k] + 8 * v : g[k] + v); }

// Offers: {k:'w',n,r,st:{stat:amount}} | {k:'t',n,r,amt?} | {k:'i',n,price?} | {k:'s',n:statKey,amt}
const owned = (S, o) => o.k === 'w' ? S.weapons.find(w => w.n === o.n) : o.k === 't' ? S.tomes.find(t => t.n === o.n) : null;
function ready(S, o) { return !!o && !(o.k === 'w' && owned(S, o) && !Object.keys(o.st || {}).length); }
const tomeAmt = o => o.amt != null ? o.amt : r3(TOMES[o.n][1] * RAR[o.r || 'Common']);

function applyOffer(S0, o) {
  const S = clone(S0), g = S.g;
  if (o.k === 'w') {
    const w = owned(S, o);
    if (w) { for (const k in o.st) w.st[k] = r3((w.st[k] || 0) + o.st[k]); w.l++; }
    else S.weapons.push({ n: o.n, l: 1, st: { ...WEAPONS[o.n][3] } });
  } else if (o.k === 't') {
    const t = owned(S, o), k = TOMES[o.n][0];
    if (k) addStat(g, k, tomeAmt(o));
    if (t) t.l++; else S.tomes.push({ n: o.n, l: 1 });
  } else if (o.k === 's') addStat(g, o.n, o.amt);
  else if (o.k === 'i') {
    const it = S.items.find(i => i.n === o.n), d = ITEMS[o.n][1].d || {};
    for (const k in d) addStat(g, k, d[k]);
    if (it) it.c++; else S.items.push({ n: o.n, c: 1 });
  }
  return S;
}

function evaluate(S, o) {
  if (!ready(S, o)) return null;
  const A = applyOffer(S, o), [wd, ws, we] = MODES[S.mode];
  const ratio = totalDamage(A) / totalDamage(S), dmg = 100 * (ratio - 1), dD = 100 * Math.log(ratio), dS = survival(A) - survival(S), dE = economy(A) - economy(S);
  let score = wd * dD + ws * dS + we * dE;
  const notes = [], isNew = (o.k === 'w' || o.k === 't') && !owned(S, o);
  if (isNew && o.k === 'w') {
    if (S.weapons.length >= S.slotsW) notes.push('You have no free weapon slot');
    else if (S.weapons.length === S.slotsW - 1) { notes.push('Fills your last weapon slot'); if (WEAPONS[o.n][0] === 'C') score *= .93; }
    if (WEAPONS[o.n][3].proj == null && (S.g.proj > 0 || S.tomes.some(t => t.n === 'Quantity Tome'))) notes.push('Extra projectiles do nothing for it');
  }
  if (isNew && o.k === 't') {
    const tier = TOMES[o.n][2];
    if (S.tomes.length >= S.slotsT) notes.push('You have no free tome slot');
    else if (S.tomes.length === S.slotsT - 1) { notes.push('Fills your last tome slot'); score *= tier === 'C' ? .5 : tier === 'B' ? .8 : 1; }
  }
  if (o.k === 't' && o.n === 'Cursed Tome') notes.push('Makes every enemy stronger. Only for runs you already dominate');
  if (o.k === 'w' && !isNew && o.st.cd && S.g.cc + (owned(S, o).st.cc || 0) < .4) notes.push('Crit Damage is weak until you crit more often');
  const m = o.k === 'i' ? ITEMS[o.n][1] : {};
  const est = o.k === 'i' && Object.keys(m).some(k => k !== 'd') || o.k === 'w' && isNew || Math.abs(ws * dS + we * dE) > Math.abs(wd * dD);
  return { score, dmg, dS, dE, notes, isNew, est, after: A };
}

function pool(S) {
  const out = [];
  for (const w of S.weapons) {
    const up = WEAPONS[w.n][4];
    for (const k in up) out.push({ k: 'w', n: w.n, r: 'Common', st: { [k]: up[k] } });
  }
  if (S.weapons.length < S.slotsW) for (const n of S.known) if (WEAPONS[n] && !S.weapons.some(w => w.n === n)) out.push({ k: 'w', n, r: 'Common', st: {} });
  for (const n in TOMES) if (S.tomes.some(t => t.n === n) || (S.tomes.length < S.slotsT && S.known.includes(n))) out.push({ k: 't', n, r: 'Common' });
  return out;
}
// Expected best of three random common offers: the bar a roll has to beat
function averageRoll(S) {
  const by = {};
  for (const o of pool(S)) { const e = evaluate(S, o); (by[o.k + o.n] = by[o.k + o.n] || []).push(e.score); }
  const s = Object.entries(by).map(([k, a]) => (a.reduce((x, y) => x + y, 0) / a.length) * (a.length > 1 ? 1.4 : 1)).sort((x, y) => y - x);
  const n = s.length, C2 = m => m * (m - 1) / 2;
  if (n < 4) return s[0] || 0;
  const tot = n * (n - 1) * (n - 2) / 6;
  return s.reduce((x, v, i) => x + v * C2(n - 1 - i) / tot, 0);
}
function wishlist(S) {
  return pool(S).map(o => ({ o, e: evaluate(S, o) })).sort((a, b) => b.e.score - a.e.score);
}
if (typeof module !== 'undefined') module.exports = { addStat, RAR, WS, GS, WEAPONS, TOMES, ITEMS, CHARS, newRun, evaluate, applyOffer, averageRoll, wishlist, pool, totalDamage };
