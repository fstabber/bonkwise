'use strict';
// Reads Megabonk's offer screens from a screenshot. Coordinates below are for a 2000x1125 screen and get scaled.
const fs = require('fs'), path = require('path');
const E = require('./engine.js');
const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, 'data.json'), 'utf8'));
const FONT = {};
for (const [name, gl] of Object.entries(DATA.fonts)) FONT[name] = Object.entries(gl).map(([c, [top, w, h, b]]) => ({ c, top, w, h, px: Uint8Array.from(Buffer.from(b, 'base64')) }));
const ICONS = DATA.icons.map(([k, n, b]) => ({ k, n, px: Uint8Array.from(Buffer.from(b, 'base64')) }));

/** Wraps raw RGB bytes. s = screen pixels per layout unit. */
const image = (w, h, d) => ({ w, h, d, s: w / 2000 });
const near = (im, x, y, r, g, b, t) => { const i = 3 * ((y | 0) * im.w + (x | 0)), d = im.d; return Math.abs(d[i] - r) <= t && Math.abs(d[i + 1] - g) <= t && Math.abs(d[i + 2] - b) <= t; };
const isHeader = (im, x, y) => near(im, x, y, 42, 73, 61, 6);

/** Vertical run of header green in column x: {top, bottom, mid} in screen pixels. */
function headerAt(im, xRef, y0, y1) {
  const x = xRef * im.s; let start = -1;
  for (let y = y0 * im.s | 0; y <= y1 * im.s; y++) {
    const on = isHeader(im, x, y);
    if (on && start < 0) start = y;
    if (!on && start >= 0) { if (y - start > 40 * im.s) return { top: start, bottom: y, mid: (start + y) / 2 }; start = -1; }
  }
  return null;
}

// ---------- text ----------
/** white = true keeps only white text (for text drawn over icons or the game world). */
function region(im, x0, y0, x1, y1, white) {
  x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); x1 = Math.min(im.w, Math.round(x1)); y1 = Math.min(im.h, Math.round(y1));
  const w = Math.max(0, x1 - x0), h = Math.max(0, y1 - y0), v = new Uint8Array(w * h), hist = new Uint32Array(256);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = 3 * ((y + y0) * im.w + x + x0), hi = Math.max(im.d[i], im.d[i + 1], im.d[i + 2]), lo = Math.min(im.d[i], im.d[i + 1], im.d[i + 2]), m = !white ? hi : hi - lo > 24 ? 0 : lo; v[y * w + x] = m; hist[m]++; }
  if (white) return { im, x0, y0, w, h, v, bg: 130, hi: 250 };
  let acc = 0, bg = 0; while (bg < 255 && (acc += hist[bg]) < w * h * .5) bg++;
  let hi = 255; acc = 0; while (hi > 0 && (acc += hist[hi]) < w * h * .01) hi--;
  return { im, x0, y0, w, h, v, bg, hi };
}
/** Wipes loose pieces lower than minH from a white-only region: bits of the icon behind the text. */
function tidy(R, minH) {
  const { v, w, h, bg } = R, seen = new Uint8Array(w * h);
  for (let i = 0; i < v.length; i++) {
    if (seen[i] || v[i] <= bg) continue; const part = [i]; seen[i] = 1; let lo = h, hi = 0;
    for (let k = 0; k < part.length; k++) { const x = part[k] % w, y = part[k] / w | 0; if (y < lo) lo = y; if (y > hi) hi = y; for (let b = Math.max(0, y - 1); b <= y + 1 && b < h; b++) for (let a = Math.max(0, x - 1); a <= x + 1 && a < w; a++) { const j = b * w + a; if (!seen[j] && v[j] > bg) { seen[j] = 1; part.push(j); } } }
    if (hi - lo + 1 < minH) for (const j of part) v[j] = 0;
  }
  return R;
}
/** Wipes white-only rows down to the last stripe wider than any letter: a white part of the icon right above the text. */
function unstripe(R, wide) {
  for (let y = R.h - 1; y >= 0; y--) for (let x = 0, n = 0; x < R.w; x++) { n = R.v[y * R.w + x] > R.bg ? n + 1 : 0; if (n > wide) { R.v.fill(0, 0, (y + 1) * R.w); return R; } }
  return R;
}
/** Rows of text inside a region, as [y0, y1) pairs. */
function rows(R, minH) {
  const thr = R.bg + (R.hi - R.bg) * .5, out = []; let s = -1;
  if (R.hi - R.bg < 30) return out;
  for (let y = 0; y <= R.h; y++) {
    let n = 0; if (y < R.h) for (let x = 0; x < R.w; x++) if (R.v[y * R.w + x] > thr) n++;
    if (n && s < 0) s = y; if (!n && s >= 0) { if (y - s >= minH) out.push([s, y]); s = -1; }
  }
  return out;
}
const DIGITS = new Set('0123456789%.x+-'), WHOLE = new Set('012345689.x+-'); // WHOLE: drawn in one piece, unlike 7, % and L
/** Reads one line of text. cap = rough height of a capital letter in pixels; nearby sizes are tried and the best fit wins. */
function readLine(R, y0, y1, font, cap, only) {
  let b = null; const memo = new Map();
  for (const f of [1, 1.08, 1.16, .93, 1.24, .86]) { const L = readAt(R, y0, y1, font, cap * f, only, memo); if (!b || L.cost < b.cost) { b = L; b.cap = cap * f; } if (b.cost < .11) break; }
  return b;
}
function readAt(R, y0, y1, font, cap, only, memo) {
  const { v, w, bg, hi } = R, amp = Math.max(1, hi - bg), thr = bg + amp * .5, h = y1 - y0, ink = new Uint8Array(w);
  for (let x = 0; x < w; x++) for (let y = y0; y < y1; y++) if (v[y * w + x] > thr) { ink[x] = 1; break; }
  const runs = []; for (let x = 0, s = -1; x <= w; x++) { if (x < w && ink[x]) { if (s < 0) s = x; } else if (s >= 0) { runs.push([s, x]); s = -1; } }
  if (!runs.length) return { text: '', glyphs: [], cost: 9 };
  const once = (k, f) => { let q = memo.get(k); if (q === undefined) memo.set(k, q = f()); return q; };
  const ext0 = (a, b) => { let t = -1, m = -1; for (let y = y0; y < y1; y++) for (let x = a; x < b; x++) if (v[y * w + x] > thr) { if (t < 0) t = y; m = y; break; } return t < 0 ? null : [t, m + 1]; };
  const ext = (a, b) => once(a * 8192 + b, () => ext0(a, b));
  const col = once('col', () => { const c = new Uint16Array(w); for (let x = 0; x < w; x++) for (let y = y0; y < y1; y++) if (v[y * w + x] > thr) c[x]++; return c; });
  const bots = {}; for (const [a, b] of runs) { const e = ext(a, b); if (e && e[1] - e[0] > cap * .45) bots[e[1]] = (bots[e[1]] || 0) + 1; }
  const base0 = +(Object.entries(bots).sort((a, b) => b[1] - a[1])[0] || [y1])[0];
  const gl = FONT[font].filter(g => !only || only.has(g.c));
  const samp = (a, b, t, m) => { // 16x16 area average of the ink
    const o = new Float32Array(256), sx = (b - a) / 16, sy = (m - t) / 16;
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
      const X0 = a + i * sx, X1 = X0 + sx, Y0 = t + j * sy, Y1 = Y0 + sy; let s = 0, n = 0;
      for (let y = Math.floor(Y0); y < Y1; y++) { const wy = Math.min(Y1, y + 1) - Math.max(Y0, y); for (let x = Math.floor(X0); x < X1; x++) { const q = wy * (Math.min(X1, x + 1) - Math.max(X0, x)); s += q * Math.min(1, Math.max(0, (v[y * w + x] - bg) / amp * 1.25 - .12)); n += q; } }
      o[j * 16 + i] = 255 * s / n;
    }
    return o;
  };
  const solve = base => {
    const cuts = []; for (const [a, b] of runs) { cuts.push(a); if (b - a > cap * .8) for (let x = a + 2; x < b - 1; x++) if (col[x] <= cap * .4 && (col[x] <= col[x - 1] && col[x] <= col[x + 1] || col[x - 1] <= cap * .4 && col[x + 1] > col[x] * 2)) cuts.push(x); cuts.push(b); }
    const pos = [...new Set(cuts)].sort((a, b) => a - b), best = pos.map(() => null); best[0] = { c: 0, prev: -1, g: null }; const N = pos.length;
    const startOf = new Set(runs.map(r => r[0])), endOf = new Set(runs.map(r => r[1]));
    for (let i = 0; i < N; i++) {
      if (!best[i]) continue;
      if (endOf.has(pos[i]) && i + 1 < N && startOf.has(pos[i + 1]) && (!best[i + 1] || best[i].c < best[i + 1].c)) best[i + 1] = { c: best[i].c, prev: i, g: null };
      if (!ink[pos[i]]) continue;
      for (let j = i + 1; j < N && pos[j] - pos[i] <= cap * 1.75; j++) {
        if (!ink[pos[j] - 1]) continue;
        const a = pos[i], b = pos[j], e = ext(a, b); if (!e) continue;
        const gw = (b - a) / cap, gh = (e[1] - e[0]) / cap, gt = (base - e[0]) / cap; let s = null, bc = null, bd = 9, split = false;
        if (only) { let x = a; while (x < b && ink[x]) x++; split = x < b; if (split && base - ext(a, x)[0] < cap * .4) continue; } // a decimal point never joins its neighbour
        for (const g of gl) {
          if (split && WHOLE.has(g.c)) continue; // otherwise ".1" can pass for a 3
          const m = Math.abs(g.w - gw) * .8 + Math.abs(g.h - gh) * .8 + Math.abs(g.top - gt) * .8; if (m > .42 || m >= bd) continue;
          s = s || once('s' + (a * 8192 + b), () => samp(a, b, e[0], e[1])); let d = 0; for (let k = 0; k < 256; k++) d += Math.abs(s[k] - g.px[k]); d = d / 65280 + m;
          if (d < bd) { bd = d; bc = g.c; }
        }
        const cut = (startOf.has(a) ? 0 : .05) + (endOf.has(b) ? 0 : .05), miss = !bc, cost = best[i].c + (miss ? .75 * Math.max(.5, gw) : bd * Math.max(.45, gw)) + cut + .02;
        if (miss && !(startOf.has(a) && endOf.has(b))) continue;
        if (!best[j] || cost < best[j].c) best[j] = { c: cost, prev: i, g: { c: bc || '\u25a1', a, b, t: e[0], m: e[1], d: miss ? .75 : bd } };
      }
    }
    const gs = []; let k = N - 1; if (!best[k]) return null; const c = best[k].c;
    while (k > 0) { if (best[k].g) gs.unshift(best[k].g); k = best[k].prev; }
    return { gs, c };
  };
  let r = null; for (const b of [base0, base0 - 1, base0 + 1]) { const q = solve(b); if (q && (!r || q.c < r.c)) r = q; }
  if (!r) return { text: '', glyphs: [], cost: 9 };
  let text = '', wsum = 0;
  r.gs.forEach((g, i) => {
    if (i && g.a - r.gs[i - 1].b > cap * .33) text += ' ';
    text += g.c; wsum += Math.max(.45, (g.b - g.a) / cap);
    let R0 = 0, G0 = 0, B0 = 0, n = 0; const t2 = bg + amp * .62;
    for (let y = g.t; y < g.m; y++) for (let x = g.a; x < g.b; x++) if (v[y * w + x] > t2) { const q = 3 * ((y + R.y0) * R.im.w + x + R.x0); R0 += R.im.d[q]; G0 += R.im.d[q + 1]; B0 += R.im.d[q + 2]; n++; }
    g.rgb = n ? [R0 / n, G0 / n, B0 / n] : [0, 0, 0];
  });
  return { text, glyphs: r.gs, cost: r.c / wsum };
}
const joinGlyphs = (gs, cap) => gs.map((g, i) => (i && g.a - gs[i - 1].b > cap * .33 ? ' ' : '') + g.c).join('');

// ---------- names ----------
const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
function lev(a, b) { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; }
/** Closest entry of dict {normalised text: value}; null when nothing is close enough. */
function closest(text, dict, min = .7) {
  const t = norm(text.replace(/\u25a1/g, '?')); let b = null, s = 0; if (!t) return null;
  for (const k in dict) { const q = 1 - lev(t, k) / Math.max(t.length, k.length); if (q > s) { s = q; b = k; } }
  return s >= min ? { v: dict[b], s } : null;
}
const dict = (o, f) => Object.fromEntries(Object.keys(o).map(k => [norm(f ? f(o[k], k) : k), k]));
const NAMES = {}; for (const [k, t] of [['w', E.WEAPONS], ['t', E.TOMES], ['i', E.ITEMS]]) for (const n in t) NAMES[norm(n)] = { k, n };
for (const i of ICONS) if (i.k !== 'x' && !NAMES[norm(i.n)]) NAMES[norm(i.n)] = { k: i.k, n: i.n, unknown: true };
Object.assign(NAMES, { thornstome: { k: 't', n: 'Thorns Tome' }, bloodtome: { k: 't', n: 'Bloody Tome' }, regenerationtome: { k: 't', n: 'Regen Tome' }, dragonsbreath: { k: 'w', n: "Dragon's Breath" } });
const WSTAT = dict(E.WS, v => v[0]), GSTAT = dict(E.GS, v => v[0]), RARS = dict(E.RAR);
Object.assign(WSTAT, { critchance: 'cc', critdamage: 'cd', projectiles: 'proj', bounces: 'bounce', projectilebounce: 'bounce' });
const SCREENS = { upgradeoffers: 'level', shadyguyshop: 'shop', chargeshrine: 'shrine', itemoffers: 'item', microwave: 'microwave' }; // item: from a Moai, one to three cards
/** "32%" -> .32, "1.4x" -> 1.4, "175" -> 175 */
function num(s) { const m = String(s).replace(/\s/g, '').match(/^\+?(-?\d+(?:\.\d+)?)(%|x)?$/); return m ? +(m[1] / (m[2] === '%' ? 100 : 1)).toFixed(5) : null; }

// ---------- icons ----------
/** Best icon for a slot centred on (cx, cy); size is the icon's side in pixels. Skips the bottom, where "LVL 2" covers it.
 *  covered: the level has two digits, so "LVL" wraps over the middle; its white letters and black shadow are skipped. */
function matchIcon(im, cx, cy, size, kinds, trace, covered) {
  let best = { s: -1 };
  const s0 = [];
  const tryAt = (ic, dx, dy, sz, st = 1) => {
    let n = 0, a = [0, 0, 0], b = [0, 0, 0], ab = 0, aa = 0, bb = 0;
    const x0 = cx + dx - sz / 2, y0 = cy + dy - sz / 2, k = sz / 32;
    for (let j = 1; j < 22; j += st) for (let i = 0; i < 32; i += st) {
      const q = 4 * (j * 32 + i); if (ic.px[q + 3] < 200) continue;
      const X = Math.round(x0 + (i + .5) * k - .5), Y = Math.round(y0 + (j + .5) * k - .5); if (X < 0 || Y < 0 || X >= im.w || Y >= im.h) continue;
      const p = 3 * (Y * im.w + X);
      if (covered && j > 9) { const h = Math.max(im.d[p], im.d[p + 1], im.d[p + 2]), l = Math.min(im.d[p], im.d[p + 1], im.d[p + 2]); if (h < 14 || l > 170 && h - l < 24) continue; }
      n++;
      for (let c = 0; c < 3; c++) { const u = ic.px[q + c], w = im.d[p + c]; a[c] += u; b[c] += w; ab += u * w; aa += u * u; bb += w * w; }
    }
    if (n < 60 / st / st) return -1;
    const ma = (a[0] + a[1] + a[2]) / (3 * n), mb = (b[0] + b[1] + b[2]) / (3 * n), N = 3 * n, va = aa / N - ma * ma, vb = bb / N - mb * mb;
    return va < 1 || vb < 1 ? -1 : (ab / N - ma * mb) / Math.sqrt(va * vb);
  };
  for (const ic of ICONS) {
    if (!kinds.includes(ic.k)) continue; let m = -1, at = null;
    for (const sz of [size]) for (let dy = -2; dy <= 2; dy += 2) for (let dx = -2; dx <= 2; dx += 2) { const r = tryAt(ic, dx * im.s, dy * im.s, sz, 2); if (r > m) { m = r; at = [dx, dy, sz]; } }
    s0.push([m, ic, at]);
  }
  s0.sort((a, b) => b[0] - a[0]);
  const other = n => (s0.find(x => x[1].n !== n) || [0])[0];
  for (const [, ic, at] of s0.slice(0, 5)) if (at) for (const f of [.95, 1, 1.05]) for (const ex of [-.75, 0, .75]) for (const ey of [-.75, 0, .75]) { const r = tryAt(ic, (at[0] + ex) * im.s, (at[1] + ey) * im.s, at[2] * f); if (r > best.s) best = { s: r, n: ic.n, k: ic.k, at: [at[0] + ex, at[1] + ey, f] }; }
  best.sure = best.s > .75 || best.s > .45 && best.s - other(best.n) > .15; // from level 10 the text wraps and covers the icon, so a clear lead counts too
  if (trace) best.next = s0.slice(0, 4).map(x => x[1].n + ' ' + x[0].toFixed(2));
  return best;
}

// ---------- screens ----------
const tone = ([r, g, b]) => g > r * 1.6 && g > b * 1.4 ? 'green' : b < r * .8 ? 'tan' : 'grey';
/** Splits "Crit Damage: 32% -> 52%" by colour. */
function statLine(L, cap) {
  const lab = [], from = [], to = [];
  const tones = L.glyphs.map(g => tone(g.rgb));
  for (let i = 0, j; i < tones.length; i = j) { // a number has one colour, even if a thin 1 looks paler
    for (j = i + 1; j < tones.length && L.glyphs[j].a - L.glyphs[j - 1].b <= cap * .33;) j++;
    if (tones.slice(i, j).filter(t => t === 'green').length * 2 >= j - i) tones.fill('green', i, j);
  }
  for (const [i, g] of L.glyphs.entries()) { const t = tones[i]; if (t === 'green') to.push(g); else if (t === 'tan' && !from.length) lab.push(g); else from.push(g); }
  while (from.length && (from[0].c === ':' || (from[0].b - from[0].a) < cap * .3 && from[0].c !== '1')) from.shift();
  return { label: joinGlyphs(lab, cap).replace(/[^A-Za-z ]+$/, ''), fromG: from, toG: to };
}
function number(R, y0, y1, gs, font, cap) {
  if (!gs.length) return null;
  const sub = region(R.im, R.x0 + gs[0].a - 2, R.y0 + y0 - 1, R.x0 + gs[gs.length - 1].b + 2, R.y0 + y1 + 1);
  sub.bg = R.bg; sub.hi = Math.max(sub.hi, R.bg + 60); const L = readLine(sub, 0, sub.h, font, cap, DIGITS); return num(L.text);
}
function readCard(im, cy, screen) {
  const shop = screen === 'shop';
  const s = im.s, R = region(im, 826 * s, (cy - 62) * s, 1218 * s, (cy + 60) * s), out = { rarity: 'Common', stats: [], raw: [] };
  const rs = rows(R, 9 * s); if (!rs.length) return null;
  const nameCap = 20.5 * s; let L = readLine(R, rs[0][0], rs[0][1], 'alagard', nameCap);
  out.raw.push(L.text); const hit = closest(L.text, NAMES, .6); if (!hit) return out; Object.assign(out, hit.v, { sure: hit.s });
  const top = region(im, 640 * s, (cy - 80) * s, 850 * s, (cy - 54) * s); const tr = rows(top, 8 * s);
  if (tr.length) { const q = readLine(top, tr[0][0], tr[0][1], 'alagard', 16.5 * s); out.raw.push(q.text); const m = closest(q.text, { ...RARS, new: 'New' }, .55); if (m) out.rarity = m.v; }
  const right = region(im, 1190 * s, (cy - 74) * s, 1318 * s, (cy - 38) * s), rr = rows(right, 9 * s);
  if (rr.length && screen !== 'item') {
    const q = readLine(right, rr[0][0], rr[0][1], 'alagard', 17.5 * s, shop ? new Set('0123456789') : new Set('LVNEW0123456789')); out.raw.push(q.text);
    if (shop) { const last = q.glyphs.map(g => tone(g.rgb)).lastIndexOf('tan'); out.price = +q.glyphs.slice(last + 1).map(g => g.c).join('').replace(/\D/g, '') || null; out.afford = R.hi > 205; }
    else if (/^L/.test(q.text)) { const g = q.glyphs, i = g.findIndex((x, k) => k && x.a - g[k - 1].b > q.cap * .3); out.lvl = i > 0 ? number(right, rr[0][0], rr[0][1], g.slice(i), 'alagard', q.cap) : null; }
  }
  if (screen === 'level') {
    const R2 = region(im, 826 * s, (cy - 62) * s, 1330 * s, (cy + 60) * s);
    for (const [a, b] of rs.slice(1)) {
      const capS = 16.5 * s, q = readLine(R2, a, b, 'alagard', capS); out.raw.push(q.text); const p = statLine(q, capS);
      if (!p.toG.length || !p.label) continue;
      const gap = p.fromG.findIndex((g, i) => i && g.a - p.fromG[i - 1].b > q.cap * .33), f = gap > 0 ? p.fromG.slice(0, gap) : p.fromG; // the arrow comes after a space
      const lab = closest(p.label, out.k === 't' ? GSTAT : WSTAT, .6);
      out.stats.push({ k: lab && lab.v, label: p.label, from: number(R2, a, b, f, 'alagard', q.cap), to: number(R2, a, b, p.toG, 'alagard', q.cap) });
    }
  }
  return out;
}
function readShrine(im, hd) {
  const s = im.s, out = [];
  for (const dy of [230, 360.5, 491]) {
    const y = hd.top + dy * s, R = region(im, 688 * s, y - 20 * s, 1240 * s, y + 22 * s), rs = rows(R, 9 * s); if (!rs.length) continue;
    const a = rs[0][0], b = rs[rs.length - 1][1], L = readLine(R, a, b, 'pixter', 20.5 * s);
    const gr = L.glyphs.filter(g => tone(g.rgb) === 'green'), ye = L.glyphs.filter(g => tone(g.rgb) === 'tan'); if (!gr.length || !ye.length) continue;
    const m = closest(joinGlyphs(ye, 20 * s), GSTAT, .6), o = { k: 's', n: m && m.v, amt: number(R, a, b, gr, 'pixter', 20.5 * s), raw: [L.text], y };
    const T = region(im, 690 * s, y - 54 * s, 860 * s, y - 30 * s), tr = rows(T, 8 * s);
    if (tr.length) { const q = readLine(T, tr[0][0], tr[0][1], 'alagard', 15.5 * s); const r = closest(q.text, RARS, .55); o.raw.push(q.text); if (r) o.rarity = r.v; }
    out.push(o);
  }
  return out;
}
const STATKEYS = ['hp', 'regen', 'over', 'shield', 'armor', 'eva', 'ls', 'thorns', 'dmg', 'cc', 'cd', 'as', 'proj', 'bounce', 'size', 'ps', 'dur', 'elite', 'kb', 'move', 'jump', 'jh', 'luck', 'diff', 'pickup', 'xp', 'gold', 'silver', 'espawn', 'pmul', 'pdrop'];
const STATY = []; { let y = 239.5; STATKEYS.forEach((_, i) => { STATY.push(y); y += [7, 13, 19, 23].includes(i) ? 43.2 : 20.95; }); }
function readStats(im) {
  const s = im.s, g = {}, raw = [];
  if (!headerAt(im, 1900, 140, 260)) return null;
  STATKEYS.forEach((k, i) => {
    const R = region(im, 1864 * s, (STATY[i] - 10.5) * s, 1964 * s, (STATY[i] + 10.5) * s), rs = rows(R, 7 * s); if (!rs.length) return;
    const r = rs.sort((a, b) => b[1] - b[0] - a[1] + a[0])[0], L = readLine(R, r[0], r[1], 'alagard', 15 * s, DIGITS), v = num(L.text); raw.push(k + '=' + L.text); if (v != null && L.cost < .4 && !/^\d+x$/.test(L.text.trim())) g[k] = v; // here the game always prints 1.0x, never 1x
  });
  return { g, raw };
}
function readInventory(im, trace) {
  const s = im.s, hd = headerAt(im, 500, 90, 520); if (!hd) return null; // the panel starts higher with every extra row of items
  const y0 = hd.mid / s, out = { weapons: [], tomes: [], items: [], slotsW: 0, slotsT: 0, raw: [] };
  const count = (cx, cy, item) => { const G = region(im, (cx - 31) * s, (cy + 15) * s, (cx + 33) * s, (cy + 37) * s, true), R = tidy(item ? unstripe(G, 17 * s) : G, 6.5 * s), rs = rows(R, 7 * s); if (!rs.length) return null; const r = rs.sort((a, b) => b[1] - b[0] - a[1] + a[0])[0]; const L = readLine(R, r[0], r[1], 'alagard', 14.5 * s, new Set('LVx0123456789')); out.raw.push(L.text); return L.text; };
  const digits = (t, mark) => { const m = t && t.match(mark ? /x(\d+)$/ : /(\d+)$/); return m ? +m[1] : null; };
  const filled = (cx, cy) => { let lo = 255, hi = 0; for (let y = cy - 22; y < cy + 10; y += 2) for (let x = cx - 22; x < cx + 22; x += 2) { const i = 3 * (Math.round(y * s) * im.w + Math.round(x * s)), m = Math.max(im.d[i], im.d[i + 1], im.d[i + 2]); if (m > hi) hi = m; if (m < lo) lo = m; } return hi > 85 ? 'icon' : lo < 16 && hi - lo > 12 ? 'lock' : 'empty'; };
  for (const [key, kind, dy] of [['weapons', 'w', 142], ['tomes', 't', 288.5]]) for (let i = 0; i < 4; i++) {
    const cx = 81 + 67.5 * i, cy = y0 + dy, f = filled(cx, cy); if (f === 'lock') continue;
    out[kind === 'w' ? 'slotsW' : 'slotsT']++; if (f === 'empty') continue;
    const l = digits(count(cx, cy)), icon = covered => matchIcon(im, cx * s, (cy - 1) * s, 54 * s, [kind], trace, covered);
    let m = icon(l > 9); if (!m.sure && l > 9) m = icon(false); // pale icons lose too much when white is skipped
    if (trace) out.raw.push(m);
    out[key].push({ n: m.sure ? m.n : null, l: l || 1 }); // null: something is there but unreadable
  }
  let miss = 0;
  for (let r = 0; r < 5 && !miss; r++) for (let i = 0; i < 7; i++) {
    const cx = 81 + 67.5 * i, cy = y0 + 434.5 + 67.5 * r; if (cy * s > im.h - 40 * s || filled(cx, cy) !== 'icon') { miss = 1; break; }
    const m = matchIcon(im, cx * s, (cy - 1) * s, 54 * s, ['i'], trace), c = digits(count(cx, cy, true), true); if (trace) out.raw.push(m);
    if (m.sure) out.items.push({ n: m.n, c: c || 1 }); else { miss = 1; break; }
  }
  return out;
}
function readGold(im) { const s = im.s, R = region(im, 415 * s, 45 * s, 540 * s, 82 * s, true), rs = rows(R, 8 * s); if (!rs.length) return null; const L = readLine(R, rs[0][0], rs[0][1], 'alagard', 17 * s, new Set('0123456789')); return L.text && L.cost < .55 ? +L.text.replace(/\D/g, '') : null; }

/** The microwave's items: the dark box in the middle of the panel, up to seven in a row and centred when there are fewer. Its height depends on the number of rows. */
function readMicrowave(im) {
  const s = im.s, box = (x, y) => near(im, x, y, 13, 13, 13, 3), out = { offers: [], price: null }, mid = 1000 * s; let top = Math.round(280 * s), left, right, bottom;
  const wide = y => { for (let x = mid - 40 * s; x < mid + 40 * s; x += 2) if (!box(x, y)) return false; return true; };
  while (top < 800 * s && !(wide(top) && wide(top + 6 * s))) top++; if (top >= 800 * s) return out;
  const y = top + 3 * s; /* above the marker around the chosen item */ for (left = mid; left > 620 * s && box(left - 1, y);) left--; for (right = mid; right < 1380 * s && box(right + 1, y);) right++;
  for (bottom = y; bottom < 850 * s && box(left + 4 * s, bottom + 1);) bottom++;
  let a = left + 4 * s, b = right - 4 * s; const row0 = top + 60 * s; // a short row stands in the middle, so see where its frames begin and end
  while (a < b && box(a, row0)) a++; while (b > a && box(b, row0)) b--; if (b - a < 60 * s) return out;
  const cols = Math.min(7, Math.round((b - a - 76 * s) / (88.6 * s)) + 1), first = (a + b) / 2 - 88.6 * s * (cols - 1) / 2;
  for (let r = 0; top + (60 + 88.5 * r + 38) * s < bottom; r++) for (let c = 0; c < cols; c++) {
    const m = matchIcon(im, first + 88.6 * c * s, top + (60 + 88.5 * r) * s, 68 * s, ['i']); if (r && m.s < .3) continue; // the last row may be shorter
    out.offers.push(m.sure ? { k: 'i', n: m.n } : { n: null });
  }
  const R = region(im, 900 * s, bottom + 20 * s, 1100 * s, bottom + 58 * s), row = rows(R, 9 * s)[0], L = row && readLine(R, row[0], row[1], 'alagard', 17.5 * s, new Set('0123456789,'));
  if (L) { const coin = L.glyphs.map(g => tone(g.rgb)).lastIndexOf('tan'); out.price = +L.glyphs.slice(coin + 1).map(g => g.c).join('').replace(/\D/g, '') || null; }
  return out;
}
/** How often Banish, Skip and Refresh can still be used. A button that isn't there is left out. */
function readButtons(im) {
  const s = im.s, y = Math.round(918 * s), out = {}, colour = x => { const i = 3 * (y * im.w + x), [r, g, b] = [im.d[i], im.d[i + 1], im.d[i + 2]], m = Math.max(r, g, b) - 15; return m > g * 1.5 && m > b * 1.5 ? 'banish' : m > r * 1.4 && m > b * 1.3 ? 'skip' : m > r * 1.5 && b > g * 1.3 ? 'refresh' : ''; };
  for (let x = Math.round(630 * s), a = x, was = ''; x < 1375 * s; x++) {
    const c = colour(x); if (c === was) continue;
    if (was && x - a > 60 * s && !(was in out)) {
      const mid = (a + x) / 2, R = region(im, mid - 26 * s, 863 * s, mid + 26 * s, 886 * s, true), r = rows((R.hi = 215, R), 1), a0 = r.length && r[0][0], b0 = r.length && r[r.length - 1][1]; // thin strokes may split a digit into rows
      const L = b0 - a0 > 9 * s && readLine(R, a0, b0, 'alagard', 15.5 * s, new Set('0123456789')); out[was] = L && L.text && L.cost < .65 ? +L.text.replace(/\D/g, '') : 0;
    }
    a = x; was = c;
  }
  return out;
}
/** Character level from the top right corner, or null. */
function readLevel(im) {
  const s = im.s, R = region(im, 1800 * s, 42 * s, 1990 * s, 90 * s, true), r = rows(R, 20 * s)[0]; if (!r) return null;
  const L = readLine(R, r[0], r[1], 'alagard', 29 * s, new Set('LV0123456789')), m = L.cost < .5 && L.text.match(/^LVL (\d+)$/); return m ? +m[1] : null;
}
/** What the screen shows while you play: {time, left, gold, price, level, hp, shield, goal, below}; null when this isn't a run.
 *  top: the strip along the top, side: the left edge. Both start in the corner, so the same coordinates work. */
function readHud(top, side) {
  const s = top.s, text = (im, x0, y0, x1, y1, cap, set, font = 'alagard') => { const R = region(im, x0 * s, y0 * s, x1 * s, y1 * s, true), r = rows(R, cap * .5 * s)[0], L = r && readLine(R, r[0], r[1], font, cap * s, set && new Set(set)); return L && L.cost < .55 ? L.text : ''; };
  const clock = t => { const m = t.match(/^(\d{1,2}):(\d\d)(?:\D|$)/); return m ? 60 * m[1] + +m[2] : null; }, whole = t => { const m = t.match(/(\d{1,3}(?:[,.]\d{3})*|\d+)$/); return m ? +m[1].replace(/\D/g, '') : null; };
  const time = clock(text(top, 56, 42, 170, 82, 17.5, '0123456789:')), left = clock(text(top, 900, 40, 1100, 92, 24, '0123456789:'));
  if (time == null) return null;
  const red = (x, y) => { const i = 3 * (Math.round(y * s) * side.w + Math.round(x * s)); return side.d[i] > 150 && side.d[i + 1] < 60 && side.d[i + 2] < 60; };
  let hp = null; // null: no health bar in sight. It moves down when there is a shield bar above it, so look for it
  for (let y = 98, n = 0; y < 200 && hp == null; y++) {
    n = red(22, y) && red(24, y) ? n + 1 : 0; if (n < 20) continue; // the bar is about 30 high
    let end = 19; for (let x = 19; x <= 278; x++) if (red(x, y - 13)) end = x; // near its top, above most of the numbers, which cover part of it
    hp = Math.round((end - 18) / 260 * 100) / 100;
  }
  let goal = '', a = -1, below = 330; // the game's own goal sits in a black box under the tomes
  for (let y = Math.round(190 * s); y < 470 * s && !goal; y++) {
    const i = 3 * (y * side.w + Math.round(27 * s)), dark = Math.max(side.d[i], side.d[i + 1], side.d[i + 2]) < 8; if (dark && a < 0) a = y;
    if (!dark && a >= 0) { if (y - a > 38 * s) goal = text(side, 66, a / s + 4, 356, y / s - 4, 17, null, 'pixter') || '?'; if (goal) below = y / s + 12; a = -1; }
  }
  return { time, left, gold: whole(text(top, 415, 45, 545, 82, 17, '0123456789,')), price: whole(text(top, 1640, 42, 1722, 82, 17, '0123456789,')), level: readLevel(top), hp, goal, below };
}
const CARDY = { level: [367, 544, 721], shop: [392, 569, 746] };
/** Middle of every card in layout units. Three cards have fixed places; fewer cards, or an item offer's text line, move them. */
function cardRows(im, screen) {
  const s = im.s, x = Math.round(1315 * s), out = [], usual = CARDY[screen]; let top = -1, panel = 0;
  for (let y = Math.round(245 * s); y < 850 * s; y++) {
    const i = 3 * (y * im.w + x), hi = Math.max(im.d[i], im.d[i + 1], im.d[i + 2]), lo = Math.min(im.d[i], im.d[i + 1], im.d[i + 2]);
    if (hi - lo < 5 && lo > 16 && hi < 34) { if (++panel > 8 * s && top >= 0) { if ((y - panel - top) > 120 * s) out.push(top / s + 89); top = -1; } } else { if (top < 0 && panel > 8 * s) top = y; panel = 0; }
  }
  return usual && out.every(c => usual.some(u => Math.abs(u - c) < 7)) ? usual : out;
}
/** Which offer screen is open: {type, hd} or null. Cheap; safe to call several times a second. */
function detect(im) {
  const hd = headerAt(im, 1300, 60, 420); if (!hd) return null;
  const s = im.s, R = region(im, 560 * s, hd.top + 4 * s, 1200 * s, hd.bottom - 4 * s); let x0 = 0; const y = hd.mid - R.y0 | 0;
  let l = 1300 * s; while (l > 540 * s && isHeader(im, l, hd.bottom - 3)) l--;
  const Q = region(im, l + 14 * s, hd.top + 3 * s, 1290 * s, hd.bottom - 3 * s), rs = rows(Q, 10 * s); if (!rs.length) return null;
  const r = rs.sort((a, b) => b[1] - b[0] - a[1] + a[0])[0]; let best = null;
  for (const cap of [19 * s, 21 * s]) { const L = readLine(Q, r[0], r[1], 'alagard', cap), m = closest(L.text, SCREENS, .55); if (m && (!best || m.s > best.m.s)) best = { m, t: L.text }; }
  return best ? { type: best.m.v, title: best.t, hd } : null;
}
function panelRight(im, hd) {
  let r = 0; for (const f of [.3, .4, .5, .6, .7]) { const y = hd.top + (hd.bottom - hd.top) * f; let x = Math.round(1575 * im.s); while (x > 1300 * im.s && !isHeader(im, x, y)) x--; r = Math.max(r, x); }
  return r + 8 * im.s;
}
function read(im, trace) {
  const d = detect(im); if (!d) return null;
  const out = { screen: d.type, title: d.title };
  if (d.type === 'shrine') out.offers = readShrine(im, d.hd); else if (d.type === 'microwave') Object.assign(out, readMicrowave(im)); else { const ys = cardRows(im, d.type); out.ys = ys.map(y => y * im.s); out.offers = ys.map(y => { const c = readCard(im, y, d.type); if (c) c.y = y * im.s; return c; }); }
  out.stats = readStats(im); out.inv = readInventory(im, trace); out.gold = readGold(im); out.level = readLevel(im); if (d.type === 'level' || d.type === 'item') out.buttons = readButtons(im);
  out.right = d.type === 'shrine' ? panelRight(im, d.hd) : Math.max(1386 * im.s, panelRight(im, d.hd)); return out;
}
module.exports = { image, detect, read, readHud, readStats, readInventory, readGold, matchIcon, region, rows, readLine, closest, ICONS, norm };
