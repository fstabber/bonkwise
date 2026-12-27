'use strict';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
/** Shrinks a line that is wider than its box. */
const fit = e => { const k = e.clientWidth / e.scrollWidth; if (k < 1) e.style.fontSize = parseFloat(getComputedStyle(e).fontSize) * k + 'px'; };

window.overlay.onAdvice(a => {
  document.body.replaceChildren(); if (!a) return;
  document.documentElement.style.setProperty('--u', a.u);
  if (a.head) { const h = el('div', 'head', a.head); h.style.top = a.headY - a.top + 'px'; document.body.append(h); fit(h); }
  for (const c of a.cards) {
    const b = el('div', `badge ${c.c}${c.best ? ' best' : ''}`), t = el('b', '', c.t); b.style.top = c.y - a.top + 'px';
    b.append(t, el('p', '', c.s)); if (c.n) b.append(el('p', '', c.n)); document.body.append(b); fit(t);
  }
});
document.fonts.load('20px Alagard');
