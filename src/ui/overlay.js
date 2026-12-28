'use strict';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
/** Shrinks a line that is wider than its box. */
const fit = e => { const k = e.clientWidth / e.scrollWidth; if (k < 1) e.style.fontSize = parseFloat(getComputedStyle(e).fontSize) * k + 'px'; };

window.overlay.onAdvice(a => {
  document.body.replaceChildren(); if (!a) return;
  document.documentElement.style.setProperty('--u', a.u);
  if (a.focus) {
    const f = a.focus, b = el('div', `focus ${f.c}`); b.append(el('b', '', f.t), el('p', '', f.s)); if (f.n) b.append(el('p', '', f.n)); document.body.append(b); b.querySelectorAll('b, p').forEach(fit); return;
  }
  if (a.head) { const h = el('div', 'head', a.head); h.style.top = a.headY - a.top + 'px'; document.body.append(h); fit(h); }
  for (const c of a.cards) {
    const b = el('div', `badge ${c.c}${c.best ? ' best' : ''}`), t = el('b', '', c.t); b.style.top = c.y - a.top + 'px';
    if (c.pic) { // the game's own icon, so it's easy to find in the list
      const p = el('canvas'), d = Uint8ClampedArray.from(atob(c.pic), x => x.charCodeAt(0)); p.width = p.height = 32; p.getContext('2d').putImageData(new ImageData(d, 32, 32), 0, 0); b.append(p);
    }
    b.append(t, el('p', '', c.s)); if (c.n) b.append(el('p', '', c.n)); document.body.append(b); fit(t);
  }
});
// the game's own font, from the player's copy
window.overlay.onFont(b => new FontFace('Alagard', Uint8Array.from(atob(b), x => x.charCodeAt(0))).load().then(f => document.fonts.add(f)).catch(() => {}));
