import type {
  Badge,
  Drawing,
  Focus,
  ModeTag,
  OverlayApi,
  ProgressItem,
  ProgressSummary,
} from '../core/advice.ts';

const MODE_TEXT: Readonly<Record<ModeTag, { label: string; tone: string }>> = {
  fine: { label: 'Doing fine', tone: 'good' },
  hurt: { label: 'I keep dying', tone: 'bad' },
  slow: { label: "Enemies won't die", tone: 'mid' },
};

declare global {
  interface Window {
    /** From preload.cts. */
    readonly overlay: OverlayApi;
  }
}

function element(tag: string, className = '', text = ''): HTMLElement {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.textContent = text;
  return e;
}
/** Shrinks a line that is wider than its box. */
function fit(e: Element) {
  const share = e.clientWidth / e.scrollWidth;
  if (share < 1 && e instanceof HTMLElement)
    e.style.fontSize = `${parseFloat(getComputedStyle(e).fontSize) * share}px`;
}
const bytes = (base64: string) => Uint8Array.from(atob(base64), (x) => x.charCodeAt(0));

/** The game's own icon, so it's easy to find in the list. */
function icon(base64: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const pixels = new ImageData(Uint8ClampedArray.from(bytes(base64)), 32, 32);
  canvas.getContext('2d')?.putImageData(pixels, 0, 0);
  return canvas;
}
function badge(c: Badge, top: number): HTMLElement {
  const box = element('div', `badge ${c.c}${c.best ? ' best' : ''}`);
  box.style.top = `${c.y - top}px`;
  if (c.pic) box.append(icon(c.pic));
  box.append(element('b', '', c.t), element('p', '', c.s));
  if (c.n) box.append(element('p', '', c.n));
  return box;
}
function modePill(mode: ModeTag, auto: boolean, key: string, className = 'mode-pill'): HTMLElement {
  const { label, tone } = MODE_TEXT[mode];
  const pill = element('div', `${className} ${tone}`);
  pill.append(
    element('span', 'mode-dot'),
    element('span', 'mode-label', auto ? `Auto · ${label}` : label),
  );
  if (key) pill.append(element('span', 'mode-key', key));
  return pill;
}
function panel(f: Focus, mode: ModeTag, auto: boolean, key: string): HTMLElement {
  const box = element('div', `focus ${f.c}`);
  box.append(element('b', '', f.t), element('p', '', f.s));
  if (f.n) box.append(element('p', '', f.n));
  box.append(modePill(mode, auto, key));
  return box;
}
function progressSection(heading: string, items: readonly ProgressItem[]): HTMLElement | null {
  if (!items.length) return null;
  const sec = element('div', 'prog-sec');
  sec.append(element('div', 'prog-h', heading));
  for (const item of items) {
    const row = element('div', `prog-row ${item.tone}`);
    row.append(element('span', 'prog-t', item.title), element('span', 'prog-d', item.detail));
    sec.append(row);
  }
  return sec;
}
function progressPanel(p: ProgressSummary, mode: ModeTag, auto: boolean, key: string): HTMLElement {
  const box = element('div', 'progress');
  const top = element('div', 'prog-top');
  top.append(
    element('b', '', 'Next goals'),
    element('span', 'prog-silver', `${p.silver.toLocaleString('en-US')} Silver`),
  );
  box.append(top);
  const sections = [
    progressSection('Buy next', p.buy),
    progressSection('Close quests', p.quests),
    progressSection('Unlock next', p.unlocks),
  ];
  for (const sec of sections) if (sec) box.append(sec);
  box.append(modePill(mode, auto, key, 'mode-pill prog-mode'));
  return box;
}

function draw(a: Drawing | null) {
  document.body.replaceChildren();
  if (!a) return;
  document.documentElement.style.setProperty('--u', String(a.u));
  if (a.kind === 'focus') {
    document.body.append(panel(a.focus, a.mode, a.auto, a.key));
    document.querySelectorAll('.focus b, .focus p').forEach(fit);
    return;
  }
  if (a.kind === 'progress') {
    document.body.append(progressPanel(a.progress, a.mode, a.auto, a.key));
    document.querySelectorAll('.prog-t, .prog-d').forEach(fit);
    return;
  }
  if (a.head) {
    const head = element('div', 'head', a.head);
    head.style.top = `${a.headY - a.top}px`;
    document.body.append(head);
  }
  document.body.append(...a.cards.map((c) => badge(c, a.top)));
  const pill = modePill(a.mode, a.auto, a.key, 'mode-pill badges-mode');
  document.body.append(pill);
  document.querySelectorAll('.head, .badge b').forEach(fit);
}
window.overlay.onAdvice(draw);

/** The game's own font, from the player's copy. */
async function useFont(base64: string) {
  try {
    document.fonts.add(await new FontFace('Alagard', bytes(base64)).load());
  } catch {
    // the badges have another font to fall back on
  }
}
window.overlay.onFont((font) => void useFont(font));
