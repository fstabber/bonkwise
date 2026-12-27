'use strict';
// Turns screen readings into a running picture of the build, and rates the offers with the pick helper's engine.
const E = require('./engine.js');
const { WEAPONS, TOMES, ITEMS, GS, WS, CHARS, RAR } = E;
const r3 = x => +x.toFixed(4), clone = x => JSON.parse(JSON.stringify(x));
const trim = (x, d) => String(+x.toFixed(d));

function create(saved) { return { S: saved && saved.S || null, last: saved && saved.last || {} }; }

/** Weapon stats aren't printed anywhere until the weapon is offered, so missed levels are filled in with an average upgrade. */
function guessLevels(st, n, levels) { const up = WEAPONS[n][4], ks = Object.keys(up); for (const k of ks) st[k] = r3((st[k] || 0) + up[k] * levels * 1.5 / ks.length); }

/** Fills in inventory slots whose icon couldn't be read, from the offers (a card with a level is something you own) or from the last look. */
function repair(M, inv, offers) {
  if (!inv) return null;
  const fix = (list, k, old) => {
    const has = n => out.some(x => x.n === n), out = list.map(x => ({ ...x }));
    const owned = offers.filter(o => o && o.k === k && !o.unknown && o.lvl && !has(o.n));
    for (const x of out) if (!x.n) { const i = Math.max(0, owned.findIndex(o => o.lvl === x.l)), o = owned.splice(i, 1)[0] || (old || []).find(y => !has(y.n) && y.l <= x.l); if (o) x.n = o.n; }
    for (const o of owned) if (out.length < 4 && !has(o.n)) out.push({ n: o.n, l: o.lvl });
    return out.filter(x => x.n);
  };
  return { ...inv, weapons: fix(inv.weapons, 'w', M.S && M.S.weapons), tomes: fix(inv.tomes, 't', M.S && M.S.tomes) };
}

/** The upgrade's size, or the usual one for its rarity when the printed numbers can't be right (a misread digit). */
const sane = (d, usual) => usual > 0 && !(d > usual / 4 && d < usual * 4) ? r3(usual) : r3(d);

function merge(M, r, mode) {
  const inv = repair(M, r.inv, r.offers || []), firstName = inv && inv.weapons[0] && inv.weapons[0].n;
  if (firstName) {
    const char = Object.keys(CHARS).find(c => CHARS[c][0] === firstName) || 'CL4NK', S = M.S;
    const lost = (a, b) => a.some(x => { const y = b.find(z => z.n === x.n); return !y || y.l < x.l; });
    if (!S || S.char !== char || lost(S.weapons, inv.weapons) || lost(S.tomes, inv.tomes)) { M.S = E.newRun(char); M.last = {}; }
  } else if (!M.S) M.S = E.newRun('CL4NK');
  const S = M.S; S.mode = mode || 'fine'; S.tab = r.screen;
  if (inv && firstName) {
    S.weapons = inv.weapons.map(w => {
      const h = S.weapons.find(x => x.n === w.n), st = h ? { ...h.st } : { ...WEAPONS[w.n][3] }; let gap = w.l - (h ? h.l : 1);
      const seen = M.last[w.n]; if (gap === 1 && h && seen) { for (const k in seen) st[k] = r3((st[k] || 0) + seen[k]); gap = 0; }
      if (gap > 0) guessLevels(st, w.n, gap);
      return { n: w.n, l: w.l, st };
    });
    S.tomes = inv.tomes; S.items = inv.items.filter(i => ITEMS[i.n]); S.slotsW = Math.max(inv.slotsW, inv.weapons.length); S.slotsT = Math.max(inv.slotsT, inv.tomes.length);
  }
  if (r.stats) Object.assign(S.g, r.stats.g);
  if (r.gold != null) S.gold = r.gold; S.refresh = r.refresh || 0;
  const offers = (r.offers || []).map(o => {
    if (!o || !o.n) return null;
    if (o.k === 's') return { k: 's', n: o.n, r: o.rarity || 'Common', amt: o.amt == null ? r3(GS[o.n][2] * (RAR[o.rarity] || 1)) : o.n === 'pickup' && o.amt > 1 ? o.amt / 8 : o.amt };
    if (o.unknown) return { k: o.k, n: o.n, unknown: true };
    if (o.k === 'i') return { k: 'i', n: o.n, price: o.price || 0, afford: o.afford };
    const rar = RAR[o.rarity] ? o.rarity : 'Common', d = (o.stats || []).filter(x => x.k && (x.from != null || x.to != null));
    if (o.k === 't') { const k = TOMES[o.n][0], x = d.find(y => y.k === k) || d[0], out = { k: 't', n: o.n, r: rar }; if (x && k) out.amt = sane(x.from == null || x.to == null ? NaN : (x.to - x.from) / (k === 'pickup' ? 8 : 1), GS[k][2] * RAR[rar]); return out; }
    if (!firstName && o.lvl && S.weapons.length < 4 && !S.weapons.some(w => w.n === o.n)) S.weapons.push({ n: o.n, l: o.lvl, st: { ...WEAPONS[o.n][3] } }); // a level means you own it
    const own = S.weapons.find(w => w.n === o.n), out = { k: 'w', n: o.n, r: rar, st: {} };
    if (own) for (const x of d) {
      const usual = (WEAPONS[o.n][4][x.k] || 0) * RAR[rar], raw = x.from == null || x.to == null ? NaN : x.to - x.from, amt = sane(raw, usual); if (!isFinite(amt)) continue;
      if (amt === r3(raw)) own.st[x.k] = x.from;
      else { const was = own.st[x.k] || 0, c = [x.from, x.to == null ? null : x.to - usual].filter(v => v != null).sort((a, b) => Math.abs(a - was) - Math.abs(b - was)); own.st[x.k] = r3(c[0]); } // keep whichever number fits what we knew
      out.st[x.k] = amt;
    }
    return out;
  });
  M.last = Object.fromEntries(offers.filter(o => o && o.k === 'w' && Object.keys(o.st).length).map(o => [o.n, o.st]));
  for (const x of [...offers, ...S.weapons, ...S.tomes]) if (x && !S.known.includes(x.n)) S.known.push(x.n);
  return offers;
}

const title = o => o.k === 's' ? GS[o.n][0] : o.n;
function gain(o, e) {
  if (o.k === 'w' && e.isNew) return 'New weapon';
  if (e.dmg >= .5) return `${e.est ? 'About ' : ''}+${e.dmg < 10 ? trim(e.dmg, 1) : Math.round(e.dmg)}% damage`;
  if (e.dmg <= -.5) return `${Math.round(e.dmg)}% damage`;
  if (e.dS >= 1) return 'Helps you survive';
  if (e.dE >= 1) return 'Pays off later';
  return e.score < -.5 ? 'Makes the run harder' : 'Almost no effect';
}
/** One verdict per offer: {t: headline, c: good|mid|bad|none, s: gain, n: note, best}. */
function advise(M, r, mode) {
  const offers = merge(M, r, mode), S = M.S;
  const ev = offers.map(o => o && !o.unknown ? E.evaluate(S, o) : null);
  const need = offers.map(o => o && o.k === 'i' && r.screen === 'shop' && o.afford === false ? Math.max(1, (o.price || 0) - S.gold) : 0);
  const order = ev.map((e, i) => e && !need[i] ? i : -1).filter(i => i >= 0).sort((a, b) => ev[b].score - ev[a].score);
  const best = order.length && ev[order[0]].score > 0 ? order[0] : -1, bs = best >= 0 ? ev[best].score : 1;
  const unread = offers.some((o, i) => !ev[i]);
  const reroll = r.screen === 'level' && S.refresh > 0 && !unread && offers.length === 3 && (best < 0 || bs < E.averageRoll(S) * .7);
  const cards = offers.map((o, i) => {
    const e = ev[i]; if (!e) return { t: '?', c: 'none', s: o && o.unknown ? 'Not in my data yet' : "Couldn't read this one", n: '' };
    const q = e.score / bs, saver = best >= 0 && need[i] && e.score > bs * 1.25;
    const [t, c] = need[i] ? [saver ? 'Save up' : 'Too pricey', saver ? 'mid' : 'none'] : i === best ? [reroll ? 'Or this' : 'Take', reroll ? 'mid' : 'good'] : e.score <= .3 ? [e.score < -.5 ? 'Avoid' : 'Skip', 'bad'] : q >= .8 ? ['Just as good', 'good'] : q >= .3 ? ['Okay', 'mid'] : ['Skip', 'bad'];
    return { t, c, s: gain(o, e), n: need[i] ? `${need[i]} more gold` : e.notes[0] || '', best: i === best && !reroll, name: title(o) };
  });
  let head = '';
  if (reroll) head = 'Refresh first'; else if (best < 0 && order.length && !unread) head = r.screen === 'level' ? 'None help: skip' : 'None help: leave';
  else if (r.screen === 'shop' && !order.length && !unread) head = 'Leave for now';
  return { cards, head };
}
module.exports = { create, advise, merge };
