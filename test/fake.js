'use strict';
// A stand-in for Megabonk without any of its art: asset files with made-up icons and a free font, and screens painted with them.
// node test/fake.js <folder> writes the files and the screens there, for the live test.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { KIND, outlines, bounds, coverage } = require('../src/core/assets.js'), { image } = require('../src/core/reader.js');
const TTF = fs.readFileSync(require.resolve('@expo-google-fonts/pixelify-sans/500Medium/PixelifySans_500Medium.ttf')), glyph = outlines(TTF), CAP = bounds(glyph('E'))[3];

/** A 32x32 pattern that depends on the name only. */
function icon(name) {
  let n = 2166136261; for (const c of name) n = Math.imul(n ^ c.charCodeAt(0), 16777619); const next = () => { n ^= n << 13; n ^= n >>> 17; n ^= n << 5; return (n >>> 0) / 2 ** 32; }; for (let i = 0; i < 9; i++) next();
  const d = Buffer.alloc(4096); for (let k = 0; k < 14; k++) { const x0 = next() * 26 | 0, y0 = next() * 26 | 0, w = 4 + next() * 12, h = 4 + next() * 12, c = [next() * 255, next() * 255, next() * 255, 255]; for (let y = y0; y < Math.min(32, y0 + h); y++) for (let x = x0; x < Math.min(32, x0 + w); x++) d.set(c, 4 * (y * 32 + x)); }
  return d;
}

// ---------- asset files ----------
const text = s => { const b = Buffer.alloc(4 + s.length + 3 & ~3); b.writeUInt32LE(s.length); b.write(s, 4, 'latin1'); return b; }, ints = (...v) => { const b = Buffer.alloc(4 * v.length); v.forEach((x, i) => b.writeInt32LE(x, 4 * i)); return b; }, floats = (...v) => { const b = Buffer.alloc(4 * v.length); v.forEach((x, i) => b.writeFloatLE(x, 4 * i)); return b; };
/** objects: [type, body] */
function assetFile(objects) {
  const types = [...new Set(objects.map(o => o[0]))], parts = [Buffer.from('2023.2.22f1\0'), ints(24), Buffer.from([0]), ints(types.length)]; let size = 48;
  for (const t of types) parts.push(ints(t), Buffer.alloc(3), Buffer.alloc(t === 114 ? 32 : 16)); parts.push(ints(objects.length)); for (const p of parts) size += p.length;
  let at = 0; const bodies = []; objects.forEach(([t, b], i) => { const gap = Buffer.alloc(-size & 3), e = Buffer.alloc(24); e.writeBigInt64LE(BigInt(i + 1)); e.writeBigInt64LE(BigInt(at), 8); e.writeUInt32LE(b.length, 16); e.writeInt32LE(types.indexOf(t), 20); parts.push(gap, e); size += gap.length + 24; const pad = Buffer.alloc(-b.length & 15); bodies.push(b, pad); at += b.length + pad.length; });
  // the table is padded from its own start in the real files too, and that start is a multiple of 16
  const table = Buffer.concat(parts), head = Buffer.alloc(48), data = 48 + table.length + 15 & ~15; head.writeUInt32BE(22, 8); head.writeUInt32BE(table.length, 20); head.writeBigUInt64BE(BigInt(data + at), 24); head.writeBigUInt64BE(BigInt(data), 32);
  return Buffer.concat([head, table, Buffer.alloc(data - 48 - table.length), ...bodies]);
}
function texture(name, w, h, each, px, pos) { // pos: where it is in the second file; without it the picture is inside
  const up = Buffer.alloc(px.length); for (let y = 0; y < h; y++) px.copy(up, y * w * each, (h - 1 - y) * w * each, (h - y) * w * each);
  const tail = Buffer.alloc(12); if (pos != null) { tail.writeBigUInt64LE(BigInt(pos)); tail.writeUInt32LE(px.length, 8); }
  return [[28, Buffer.concat([text(name), ints(0, w, h, px.length, 0, each === 4 ? 4 : 1, 1, 0, 0, 0, 2, 1), ints(pos == null ? px.length : 0), pos == null ? up : Buffer.alloc(0), tail, pos == null ? ints(0) : text('sharedassets1.assets.resS')])], up];
}
/** Writes Megabonk_Data into the folder. */
function files(folder) {
  const data = path.join(folder, 'Megabonk_Data'); fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(path.join(data, 'sharedassets0.assets'), assetFile([[128, Buffer.concat([text('alagard'), ints(0, 0, 0), ints(TTF.length), TTF])]]));
  const objects = [], second = []; let pos = 0, inside = false;
  for (const name of KIND.keys()) { inside = !inside; const [o, px] = texture(name, 32, 32, 4, icon(name), inside ? null : pos); objects.push(o); if (!inside) { second.push(px); pos += px.length; } }
  const atlas = Buffer.alloc(512 * 512), chars = [], boxes = [], cap = 40; let x = 4, y = 4, n = 0;
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789%.+-') {
    const s = glyph(c), [x0, y0, x1, y1] = bounds(s), w = Math.round((x1 - x0) / CAP * cap), h = Math.max(1, Math.round((y1 - y0) / CAP * cap)); if (x + w + 4 > 512) { x = 4; y += 56; } const px = coverage(s, w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) atlas[(y + j) * 512 + x + i] = px[j * w + i]; n++;
    chars.push(ints(1, c.charCodeAt(0), n), floats(1)); boxes.push(ints(n), floats(w, h, 0, y1 / CAP * cap, w + 4), ints(x, 512 - y - h, w, h), floats(1), ints(0, 0)); x += w + 4;
  }
  objects.push(texture('Pixter Granular Bold SDF Atlas', 512, 512, 1, atlas)[0], [114, Buffer.concat([Buffer.alloc(28), text('Pixter Granular Bold SDF'), ...boxes, ints(0, 0), ...chars, ints(0)])]);
  fs.writeFileSync(path.join(data, 'sharedassets1.assets'), assetFile(objects)); fs.writeFileSync(path.join(data, 'sharedassets1.assets.resS'), Buffer.concat(second)); return data;
}

// ---------- screens ----------
const GREEN = [42, 73, 61], PANEL = [24, 24, 24], WHITE = [226, 226, 222], TAN = [222, 172, 84], UP = [70, 226, 96];
function screen(width) {
  const W = width, H = Math.round(width * 9 / 16), im = image(W, H, Buffer.alloc(W * H * 3)), s = im.s;
  const dot = (x, y, c, a = 1) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = 3 * (y * W + x); for (let k = 0; k < 3; k++) im.d[i + k] = Math.round(im.d[i + k] * (1 - a) + c[k] * a); };
  const rect = (x, y, w, h, c) => { for (let j = Math.round(y * s); j < Math.round((y + h) * s); j++) for (let i = Math.round(x * s); i < Math.round((x + w) * s); i++) dot(i, j, c); };
  const write = (t, x, base, cap, c = WHITE) => { for (const ch of t) { if (ch === ' ') { x += cap * .5; continue; } const g = glyph(ch), [x0, y0, x1, y1] = bounds(g), w = (x1 - x0) / CAP * cap, h = (y1 - y0) / CAP * cap, pw = Math.max(1, Math.round(w * s)), ph = Math.max(1, Math.round(h * s)), px = coverage(g, pw, ph), X = Math.round(x * s), Y = Math.round((base - y1 / CAP * cap) * s); for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) dot(X + i, Y + j, c, px[j * pw + i] / 255); x += w + cap * .13; } return x; };
  const picture = (name, cx, cy, size) => { const px = icon(name), z = Math.round(size * s), X = Math.round(cx * s - z / 2), Y = Math.round(cy * s - z / 2); for (let j = 0; j < z; j++) for (let i = 0; i < z; i++) { const q = 4 * ((j * 32 / z | 0) * 32 + (i * 32 / z | 0)); if (px[q + 3]) dot(X + i, Y + j, px.subarray(q, q + 3)); } };
  rect(0, 0, 2000, 1125, [58, 104, 72]); return { im, rect, write, picture };
}
const FILE = new Map([...KIND].map(([f, [, n]]) => [n, f]));
function panel(p, title) { p.write('450', 420, 71, 17); p.rect(616, 100, 768, 65, GREEN); p.rect(616, 165, 768, 720, PANEL); p.write(title, 650, 143, 20); }
/** cards: [name, rarity, level text, [label, from, to]...] */
function level(width, cards) {
  const p = screen(width); panel(p, 'UPGRADE OFFERS');
  cards.forEach(([name, rarity, lvl, ...stats], i) => { const y = [367, 544, 721][i]; p.rect(660, y - 89, 680, 160, [14, 44, 34]); p.picture(FILE.get(name), 745, y + 4, 90); p.write(rarity, 700, y - 57, 16.5, TAN); p.write(name, 830, y - 27, 20.5); p.write(lvl, 1235, y - 45, 17.5, TAN); stats.forEach(([label, from, to], k) => { const x = p.write(label + ':', 830, y + 8 + 28 * k, 16.5, TAN), x2 = p.write(from, x + 8, y + 8 + 28 * k, 16.5); p.write(to, x2 + 40, y + 8 + 28 * k, 16.5, UP); }); });
  return p.im;
}
function microwave(width, names, price) {
  const p = screen(width), wide = Math.min(7, names.length), tall = Math.ceil(names.length / 7); panel(p, 'MICROWAVE'); p.rect(672, 464, 656, 32 + 88.5 * tall, [13, 13, 13]);
  names.forEach((n, i) => { const x = 1000 + 88.6 * (i % 7 - (wide - 1) / 2), y = 524 + 88.5 * (i / 7 | 0); p.rect(x - 38, y - 38, 76, 76, [120, 114, 104]); p.rect(x - 35, y - 35, 70, 70, [30, 30, 32]); p.picture(FILE.get(n), x, y, 68); });
  p.write(price, 985, 464 + 32 + 88.5 * tall + 47, 17.5); return p.im;
}
function playing(width, { time, left, gold, price, lvl, hp, goal }) {
  const p = screen(width), red = hp * 260; p.write(time, 60, 71, 17.5); p.write(left, 955, 79, 24); p.write(gold, 420, 71, 17); p.write(price, 1660, 71, 17); p.write(lvl, 1850, 80, 29);
  p.rect(19, 100, 260, 30, [12, 10, 10]); p.rect(19, 100, red, 30, [224, 0, 0]); p.rect(19, 288, 321, 48, [0, 0, 0]); p.write(goal, 70, 321, 17); return p.im;
}
/** The screens the tests use, at one width. */
const screens = width => ({
  'fake-level': level(width, [['Knockback Tome', 'Common', 'LVL 2', ['Knockback', '1.2x', '1.3x']], ['Quantity Tome', 'New', 'NEW', ['Projectile Count', '0', '1']], ['Silver Tome', 'Common', 'LVL 2', ['Silver Gain', '1.1x', '1.2x']]]),
  'fake-microwave': microwave(width, ['Key', 'Moldy Cheese', 'Golden Shield'], '87'),
  'fake-playing': playing(width, { time: '1:40', left: '8:19', gold: '99', price: '72', lvl: 'LVL 6', hp: .49, goal: 'Find the Boss Portal' }),
});
function png(im) {
  const raw = Buffer.alloc((im.w * 3 + 1) * im.h); for (let y = 0; y < im.h; y++) im.d.copy(raw, y * (im.w * 3 + 1) + 1, y * im.w * 3, (y + 1) * im.w * 3);
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), n = Buffer.alloc(4), e = Buffer.alloc(4); n.writeUInt32BE(d.length); e.writeUInt32BE(zlib.crc32(b)); return Buffer.concat([n, b, e]); }, head = Buffer.alloc(13); head.writeUInt32BE(im.w, 0); head.writeUInt32BE(im.h, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
module.exports = { files, screens, microwave, level, playing, png };
if (require.main === module) { const out = path.resolve(process.argv[2]); console.log(files(out)); for (const [n, im] of Object.entries(screens(1920))) fs.writeFileSync(path.join(out, n + '.png'), png(im)); }
