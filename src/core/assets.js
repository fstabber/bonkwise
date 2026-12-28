'use strict';
// Gets the icons and letters from the player's own copy of Megabonk, so none of the game's art has to come with this app.
// The game keeps them in Unity asset files: a table of objects, then the objects one after another.
const fs = require('fs'), path = require('path'), os = require('os');

// picture name in the game's files -> name on screen
const WEAPONS = { Aegis: 'Aegis', Aura: 'Aura', Axe: 'Axe', Bananarang: 'Bananarang', BlackHole: 'Black Hole', BloodMagic: 'Blood Magic', 'Bluetooth Knife': 'Wireless Dagger', Bone: 'Bone', Bow: 'Bow', Chunkers: 'Chunkers', CorruptedSword: 'Corrupted Sword', Dexecutioner: 'Dexecutioner', Dice: 'Dice', DragonsBreath: "Dragon's Breath", Firestaff: 'Firestaff', Firewalker: 'Flamewalker', Frostwalker: 'Frostwalker', HeroSword: 'Hero Sword', Katana: 'Katana', LightningStaff: 'Lightning Staff', Mine: 'Mines', 'Poison Flask': 'Poison Flask', Revolver: 'Revolver', Scythe: 'Scythe', Shotgun: 'Shotgun', SluttyRocket: 'Slutty Rocket', Sniper: 'Sniper Rifle', 'Space Noodle': 'Space Noodle', Sword: 'Sword', Tornado: 'Tornado' };
const TOMES = { ArmorTome: 'Armor Tome', AttractionTome: 'Attraction Tome', BloodTOme: 'Bloody Tome', ChaosTome: 'Chaos Tome', CooldownTome: 'Cooldown Tome', CursedTome: 'Cursed Tome', DamageTome: 'Damage Tome', DurationTome: 'Duration Tome', EvasionTome: 'Evasion Tome', GoldenTome: 'Golden Tome', HealthTome: 'Health Tome', KnockbackTome: 'Knockback Tome', LuckTome: 'Luck Tome', PrecisionTome: 'Precision Tome', ProjectileSpeedTOme: 'Projectile Speed Tome', QuantityTome: 'Quantity Tome', RegenerationTome: 'Regen Tome', Retaliation: 'Thorns Tome', ShieldTome: 'Shield Tome', SilverTome: 'Silver Tome', SizeTome: 'Size Tome', SpeedTome: 'Agility Tome', XpTome: 'XP Tome' };
const ITEMS = { 'Bloody Cleaver': 'Bloody Cleaver', Chonkplate: 'Chonkplate', GamerLens: 'Gamer Goggles', Gasmask: 'Gas Mask', GrandmasSecretTonic: "Grandma's Secret Tonic", IdleJuice: 'Idle Juice', ItemAnvil: 'Anvil', ItemBackpack: 'Backpack', ItemBattery: 'Battery', ItemBeefyRing: 'Beefy Ring', ItemBeer: 'Beer', ItemBobDead: 'Bob (Dead)', ItemBobsLantern: "Bob's Light", ItemBonker: 'Big Bonk', ItemBorgor: 'Borgar', ItemBossBuster: 'Boss Buster', ItemBrassKnuckle: 'Brass Knuckles', ItemCactus: 'Cactus', ItemCampfire: 'Campfire', ItemCreditCardGreen: 'Credit Card (Green)', ItemCreditCardRed: 'Credit Card (Red)', ItemCursedDoll: 'Cursed Doll', ItemDemonBlade: 'Demonic Blade', ItemDemonBlood: 'Demonic Blood', ItemDemonSoul: 'Demonic Soul', ItemDragonfire: 'Dragonfire', ItemEagleClaw: 'Eagle Claw', ItemEchoShard: 'Echo Shard', ItemElectricPlug: 'Electric Plug', ItemEnergyCore: 'Energy Core', ItemFeathers: 'Feathers', ItemFork: 'Giant Fork', ItemGhost: 'Ghost', ItemGlovesBloody: 'Slurp Gloves', ItemGlovesCursed: 'Cursed Grabbies', ItemGlovesLightning: 'Thunder Mitts', ItemGlovesPoison: 'Moldy Gloves', ItemGlovesPower: 'Power Gloves', ItemGoldenGlove: 'Golden Glove', ItemGoldenRing: 'Golden Ring', ItemGoldenShield: 'Golden Shield', ItemGoldenSneakers: 'Golden Sneakers', ItemGymSauce: 'Gym Sauce', ItemHolyBook: 'Holy Book', ItemIceCrystal: 'Ice Crystal', ItemIceCube: 'Ice Cube', ItemKey: 'Key', ItemLeechingCrystal: 'Leeching Crystal', ItemLightningOrb: 'Lightning Orb', ItemMedkit: 'Medkit', ItemMirror: 'Mirror', ItemMoldyCheese: 'Moldy Cheese', ItemOats: 'Oats', ItemOldMask: 'Old Mask', ItemOverpoweredLamp: 'Overpowered Lamp', ItemPhantomShroud: 'Phantom Shroud', ItemPot: 'Pot (Stainless Steel)', ItemPumpkin: 'Pumpkin', ItemQuinsMask: "Quin's Mask", ItemRollerblades: 'Turbo Skates', ItemScarf: 'Scarf', ItemShadowJuice: 'Forbidden Juice', ItemShatteredWisdom: 'Shattered Knowledge', ItemSkuleg: 'Skuleg', ItemSlipperyRing: 'Slippery Ring', ItemSluttyCannon: 'Slutty Cannon', ItemSnek: 'Snek', ItemSoulHarvester: 'Soul Harvester', ItemSpeedyCloak: "Coward's Cloak", ItemSpicyMeatball: 'Spicy Meatball', ItemSpikyShieldf: 'Spiky Shield', ItemSuckyHoof: 'Sucky Magnet', ItemTacticalGoggles: 'Tactical Glasses', ItemTimeBracelet: 'Time Bracelet', ItemTurboSocks: 'Turbo Socks', ItemWizardsHat: "Wizard's Hat", ItemWrench: 'Wrench', ItemZaWarudo: 'Za Warudo', Itembeacon: 'Beacon', JoesDagger: "Joe's Dagger", Kevin: 'Kevin', 'Speed boi': 'Speed Boi', ToxicBarrel: 'Toxic Barrel', 'Unstable Transfusion': 'Unstable Transfusion', itemClover: 'Clover' };
const KIND = new Map([...Object.entries(WEAPONS).map(([f, n]) => [f, ['w', n]]), ...Object.entries(TOMES).map(([f, n]) => [f, ['t', n]]), ...Object.entries(ITEMS).map(([f, n]) => [f, ['i', n]]), ['Lock', ['x', 'Lock']]]);
const TEXT = 'alagard', GOAL = 'Pixter Granular Bold SDF'; // the font of the menus and the font of the goal and the shrines
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789%.:+-,\'()&?!';
const TEXTURE = 28, FONT = 128, SCRIPT = 114, RGBA = 4, ALPHA = 1, DXT1 = 10, DXT5 = 12;

// ---------- where the game is ----------
const isData = d => { try { return fs.readdirSync(d).some(f => f === 'sharedassets1.assets'); } catch { return false; } };
/** Accepts the game's folder or the data folder in it. */
const dataFolder = d => d && [path.join(d, 'Megabonk_Data'), d].find(isData) || null;
function steamFolders() {
  const home = os.homedir();
  if (process.platform !== 'win32') return ['.local/share/Steam', '.steam/steam', '.steam/root', '.var/app/com.valvesoftware.Steam/.local/share/Steam', 'snap/steam/common/.local/share/Steam'].map(d => path.join(home, d));
  const out = [path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Steam')];
  try { const m = require('child_process').execFileSync('reg', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).match(/REG_SZ\s+(.+?)\s*$/m); if (m) out.unshift(path.normalize(m[1])); } catch { /* Steam isn't in the registry */ }
  return out;
}
/** The game's data folder, or null. Looks at the given folder first, then in every Steam library. */
function findGame(given) {
  const own = dataFolder(given); if (own) return own;
  for (const steam of steamFolders()) {
    let libraries = [steam]; try { libraries = libraries.concat([...fs.readFileSync(path.join(steam, 'steamapps', 'libraryfolders.vdf'), 'utf8').matchAll(/"path"\s+"([^"]+)"/g)].map(m => m[1].replace(/\\\\/g, '\\'))); } catch { /* no Steam here */ }
    for (const l of libraries) { const d = dataFolder(path.join(l, 'steamapps', 'common', 'Megabonk')); if (d) return d; }
  }
  return null;
}

// ---------- Unity asset files ----------
/** Unpacks a DXT1 or DXT5 picture (4x4 blocks) to RGBA. */
function unpack(b, w, h, format) {
  const d = Buffer.alloc(w * h * 4), step = format === DXT5 ? 16 : 8, wide = w + 3 >> 2, rgb = c => [(c >> 11) * 255 / 31, (c >> 5 & 63) * 255 / 63, (c & 31) * 255 / 31];
  for (let q = 0; q < wide * (h + 3 >> 2); q++) {
    const o = q * step, k = o + step - 8, c0 = b.readUInt16LE(k), c1 = b.readUInt16LE(k + 2), A = rgb(c0), B = rgb(c1), mix = (m, n) => A.map((v, i) => (m * v + n * B[i]) / (m + n)), clear = step === 8 && c0 <= c1;
    const col = [A, B, clear ? mix(1, 1) : mix(2, 1), clear ? [0, 0, 0] : mix(1, 2)], bits = b.readUInt32LE(k + 4), a0 = b[o], a1 = b[o + 1], soft = step === 16 ? b.readUIntLE(o + 2, 6) : 0;
    const alpha = i => { if (step === 8) return clear && (bits >>> 2 * i & 3) === 3 ? 0 : 255; const n = Math.floor(soft / 2 ** (3 * i)) % 8; return n < 2 ? [a0, a1][n] : a0 > a1 ? ((8 - n) * a0 + (n - 1) * a1) / 7 : n < 6 ? ((6 - n) * a0 + (n - 1) * a1) / 5 : n === 6 ? 0 : 255; };
    for (let i = 0; i < 16; i++) { const x = q % wide * 4 + i % 4, y = (q / wide | 0) * 4 + (i >> 2); if (x < w && y < h) d.set([...col[bits >>> 2 * i & 3], alpha(i)].map(Math.round), 4 * (y * w + x)); }
  }
  return d;
}
/** Every texture, font and script object of one file: {type, name, read()}. */
function objects(file) {
  const fd = fs.openSync(file, 'r'), at = (pos, n) => { const b = Buffer.alloc(n); return b.subarray(0, fs.readSync(fd, b, 0, n, pos)); }, out = [];
  try {
    const h = at(0, 48); if (h.length < 48 || h.readUInt32BE(8) !== 22) throw new Error(`${path.basename(file)}: unknown format`);
    const m = at(48, h.readUInt32BE(20)), data = Number(h.readBigUInt64BE(32)), types = []; let p = m.indexOf(0) + 5; if (m[p++]) throw new Error(`${path.basename(file)}: unknown layout`);
    const int = () => { p += 4; return m.readInt32LE(p - 4); };
    for (let n = int(); n > 0; n--) { const type = int(); p += 3; if (type === SCRIPT) p += 16; p += 16; types.push(type); }
    for (let n = int(); n > 0; n--) {
      p = p + 3 & ~3; const pos = data + Number(m.readBigInt64LE(p + 8)), size = m.readUInt32LE(p + 16), type = types[m.readInt32LE(p + 20)]; p += 24;
      if (type !== TEXTURE && type !== FONT && type !== SCRIPT) continue;
      const skip = type === SCRIPT ? 28 : 0, b = at(pos, Math.min(size, 160)); if (b.length < skip + 4) continue; const len = b.readUInt32LE(skip); if (len > 100 || !len) continue;
      out.push({ type, name: b.toString('latin1', skip + 4, skip + 4 + len), body: skip + 4 + len + 3 & ~3, pos, size });
    }
  } finally { fs.closeSync(fd); }
  const read = (f, pos, n) => { const d = fs.openSync(f, 'r'), b = Buffer.alloc(n); try { fs.readSync(d, b, 0, n, pos); } finally { fs.closeSync(d); } return b; };
  for (const o of out) o.read = () => read(file, o.pos, o.size);
  for (const o of out) if (o.type === TEXTURE) o.pixels = () => {
    const b = o.read(), i = o.body, w = b.readInt32LE(i + 4), h = b.readInt32LE(i + 8), bytes = b.readUInt32LE(i + 12), format = b.readInt32LE(i + 20), packed = format === DXT1 || format === DXT5, each = format === ALPHA ? 1 : 4; if (!packed && (format !== RGBA && format !== ALPHA || w * h * each > bytes)) return null;
    const tail = b.toString('latin1', Math.max(0, b.length - 80)).match(/([\w.]+\.resS)\0*$/); let px; // big pictures are in a second file; its name, size and position come last
    if (tail) { const q = b.lastIndexOf(tail[1], undefined, 'latin1') - 4; px = read(path.join(path.dirname(file), tail[1]), Number(b.readBigUInt64LE(q - 12)), b.readUInt32LE(q - 4)); } else px = b.subarray(b.length - 16 - bytes, b.length - 16);
    if (packed) px = unpack(px, w, h, format);
    const d = Buffer.alloc(w * h * each); for (let y = 0; y < h; y++) px.copy(d, y * w * each, (h - 1 - y) * w * each, (h - y) * w * each); // stored upside down
    return { w, h, each, d };
  };
  return out;
}

// ---------- letters ----------
/** The outlines in a TrueType font: glyph(character) -> list of closed polygons in font units, or null. */
function outlines(ttf) {
  const tab = {}; for (let i = 0, n = ttf.readUInt16BE(4); i < n; i++) tab[ttf.toString('latin1', 12 + 16 * i, 16 + 16 * i)] = ttf.readUInt32BE(20 + 16 * i);
  const long = ttf.readInt16BE(tab.head + 50), loca = g => long ? ttf.readUInt32BE(tab.loca + 4 * g) : 2 * ttf.readUInt16BE(tab.loca + 2 * g); let map = 0;
  for (let i = 0, n = ttf.readUInt16BE(tab.cmap + 2); i < n; i++) { const o = tab.cmap + ttf.readUInt32BE(tab.cmap + 8 + 8 * i); if (ttf.readUInt16BE(o) === 4) map = o; } if (!map) throw new Error('unknown font');
  const id = c => { const n = ttf.readUInt16BE(map + 6); for (let i = 0; i < n; i += 2) { const end = ttf.readUInt16BE(map + 14 + i), start = ttf.readUInt16BE(map + 16 + n + i); if (c > end) continue; if (c < start) return 0; const r = map + 16 + 3 * n + i, off = ttf.readUInt16BE(r), d = ttf.readUInt16BE(map + 16 + 2 * n + i); if (!off) return c + d & 65535; const g = ttf.readUInt16BE(r + off + 2 * (c - start)); return g && g + d & 65535; } return 0; };
  const shape = (g, deep = 0) => {
    const a = tab.glyf + loca(g), z = tab.glyf + loca(g + 1); if (a === z || deep > 4) return []; const n = ttf.readInt16BE(a); let p = a + 10;
    if (n < 0) { // made of other glyphs
      let out = [], flags; do { flags = ttf.readUInt16BE(p); const part = ttf.readUInt16BE(p + 2), dx = flags & 1 ? ttf.readInt16BE(p + 4) : ttf.readInt8(p + 4), dy = flags & 1 ? ttf.readInt16BE(p + 6) : ttf.readInt8(p + 5); p += (flags & 1 ? 8 : 6) + (flags & 8 ? 2 : flags & 64 ? 4 : flags & 128 ? 8 : 0); out = out.concat(shape(part, deep + 1).map(c => c.map(([x, y]) => [x + dx, y + dy]))); } while (flags & 32); return out;
    }
    const ends = Array.from({ length: n }, (_, i) => ttf.readUInt16BE(p + 2 * i)); p += 2 * n; p += 2 + ttf.readUInt16BE(p); const N = ends[n - 1] + 1, flag = [];
    while (flag.length < N) { const f = ttf[p++]; flag.push(f); if (f & 8) for (let r = ttf[p++]; r > 0; r--) flag.push(f); }
    const axis = (short, same) => { let v = 0; return flag.map(f => { if (f & short) v += f & same ? ttf[p++] : -ttf[p++]; else if (!(f & same)) { v += ttf.readInt16BE(p); p += 2; } return v; }); }, xs = axis(2, 16), ys = axis(4, 32);
    return ends.map((e, k) => {
      const s = k ? ends[k - 1] + 1 : 0, pts = []; for (let i = s; i <= e; i++) { const j = i < e ? i + 1 : s; pts.push([xs[i], ys[i], flag[i] & 1]); if (!(flag[i] & 1) && !(flag[j] & 1)) pts.push([(xs[i] + xs[j]) / 2, (ys[i] + ys[j]) / 2, 1]); } // a corner halfway between two curve handles
      while (pts.length && !pts[0][2]) pts.push(pts.shift());
      const out = []; for (let i = 0; i < pts.length; i++) { const q = pts[i]; if (q[2]) { out.push([q[0], q[1]]); continue; } const a = pts[i - 1], b = pts[(i + 1) % pts.length]; for (let t = .25; t < 1; t += .25) out.push([(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * q[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * q[1] + t * t * b[1]]); }
      return out;
    }).filter(c => c.length > 2);
  };
  return c => { const g = id(c.codePointAt(0)), s = g ? shape(g) : []; return s.length ? s : null; };
}
const bounds = s => { const xs = s.flat().map(p => p[0]), ys = s.flat().map(p => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
/** How much of each cell of a w x h grid over the glyph is ink, 0-255, top row first. */
function coverage(shape, w, h, fine = 8) {
  const [x0, y0, x1, y1] = bounds(shape), out = new Uint8Array(w * h), sum = new Float32Array(w * h), H = h * fine, W = w * fine;
  for (let j = 0; j < H; j++) {
    const y = y1 - (j + .5) / H * (y1 - y0), hits = [];
    for (const c of shape) for (let i = 0; i < c.length; i++) { const [ax, ay] = c[i], [bx, by] = c[(i + 1) % c.length]; if (ay <= y !== by <= y) hits.push([ax + (y - ay) / (by - ay) * (bx - ax), by > ay ? 1 : -1]); }
    hits.sort((a, b) => a[0] - b[0]);
    for (let i = 0, turn = 0; i < hits.length - 1; i++) { turn += hits[i][1]; if (!turn) continue; const a = Math.ceil((hits[i][0] - x0) / (x1 - x0) * W - .5), b = Math.ceil((hits[i + 1][0] - x0) / (x1 - x0) * W - .5); for (let x = Math.max(0, a); x < Math.min(W, b); x++) sum[(j / fine | 0) * w + (x / fine | 0)]++; }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.round(sum[i] / fine / fine * 255); return out;
}
/** Letter templates: how far the top is above the baseline, width and height, all in capital heights, and the ink on a 16x16 grid. */
function menuFont(ttf) {
  const glyph = outlines(ttf), [, , , cap] = bounds(glyph('E')), out = [];
  for (const c of LETTERS) { const s = glyph(c); if (!s) continue; const [x0, y0, x1, y1] = bounds(s); out.push({ c, top: y1 / cap, w: (x1 - x0) / cap, h: (y1 - y0) / cap, px: coverage(s, 16, 16) }); }
  return out;
}
/** The same from a TextMesh Pro font: a table of characters, a table of glyph boxes, and one picture with all glyphs. */
function goalFont(b, atlas) {
  const chars = new Map(), one = i => b.readUInt32LE(i) === 1 && b.readUInt32LE(i + 4) >= 32 && b.readUInt32LE(i + 4) < 0x3000 && b.readFloatLE(i + 12) === 1; let from = 0, count = 0;
  for (let i = 0; i + 16 <= b.length; i += 4) { let n = 0; while (i + 16 * n + 16 <= b.length && one(i + 16 * n)) n++; if (n > count) { from = i; count = n; } }
  for (let i = 0; i < count; i++) chars.set(b.readUInt32LE(from + 16 * i + 8), String.fromCharCode(b.readUInt32LE(from + 16 * i + 4)));
  let start = 0; const box = i => i + 44 <= b.length && chars.has(b.readUInt32LE(i)) && b.readFloatLE(i + 40) === 1; while (start < from && !Array.from({ length: Math.min(20, count) }, (_, k) => k).every(k => box(start + 52 * k))) start += 4;
  if (!count || start >= from) return [];
  const all = []; for (let k = 0; k < count && box(start + 52 * k); k++) { const i = start + 52 * k; all.push({ c: chars.get(b.readUInt32LE(i)), rise: b.readFloatLE(i + 16), x: b.readInt32LE(i + 24), y: b.readInt32LE(i + 28), w: b.readInt32LE(i + 32), h: b.readInt32LE(i + 36) }); }
  const cap = (all.find(g => g.c === 'E') || {}).rise, out = [];
  for (const g of all) {
    if (!/[\p{L}\p{N}%.+-]/u.test(g.c) || !g.w || !g.h) continue; const Y = atlas.h - g.y - g.h, on = (x, y) => atlas.d[((Y + y) * atlas.w + g.x + x) * atlas.each + atlas.each - 1] > 127;
    let l = g.w, r = -1, t = g.h, m = -1; for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (on(x, y)) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; m = y; } if (r < 0) continue;
    const w = r - l + 1, h = m - t + 1, px = new Uint8Array(256);
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const X0 = l + i * w / 16, X1 = l + (i + 1) * w / 16, Y0 = t + j * h / 16, Y1 = t + (j + 1) * h / 16; let s = 0; for (let y = Math.floor(Y0); y < Y1; y++) for (let x = Math.floor(X0); x < X1; x++) if (on(x, y)) s += (Math.min(X1, x + 1) - Math.max(X0, x)) * (Math.min(Y1, y + 1) - Math.max(Y0, y)); px[j * 16 + i] = Math.round(255 * s / (w * h / 256)); }
    out.push({ c: g.c, top: (g.rise - t) / cap, w: w / cap, h: h / cap, px });
  }
  return out;
}

/** Everything the reader needs from the data folder: {icons: [{k, n, px}], fonts: {alagard, pixter}, ttf}. Throws when something is missing. */
function loadGame(dir) {
  const icons = new Map(), fonts = {}; let ttf = null, table = null, atlas = null;
  for (const f of fs.readdirSync(dir).filter(f => /^sharedassets\d+\.assets$/.test(f)).sort()) for (const o of objects(path.join(dir, f))) {
    if (o.type === TEXTURE && KIND.has(o.name) && !icons.has(o.name)) { const p = o.pixels(); if (p && p.w === 32 && p.h === 32 && p.each === 4) icons.set(o.name, p.d); }
    else if (o.type === TEXTURE && o.name === GOAL + ' Atlas') atlas = o.pixels();
    else if (o.type === SCRIPT && o.name === GOAL) table = o.read();
    else if (o.type === FONT && o.name === TEXT) { const b = o.read(); for (let i = o.body; i + 8 < b.length && !ttf; i += 4) { const n = b.readUInt32LE(i); if (n > 1000 && i + 4 + n <= b.length && b.readUInt32BE(i + 4) === 0x10000) ttf = b.subarray(i + 4, i + 4 + n); } }
  }
  if (!ttf || !table || !atlas || icons.size < KIND.size * .8) throw new Error(`This version of Megabonk keeps its icons or letters somewhere else (${icons.size} of ${KIND.size} icons found)`);
  fonts.alagard = menuFont(ttf); fonts.pixter = goalFont(table, atlas);
  return { icons: [...icons].map(([f, px]) => ({ k: KIND.get(f)[0], n: KIND.get(f)[1], px })), fonts, ttf };
}
module.exports = { findGame, loadGame, unpack, outlines, bounds, coverage, KIND };
