'use strict';
// Runs in its own process. Watches the game's window and tells main.js what to show.
// Pictures of the game stay in memory. Only the current run is saved, as text.
const fs = require('fs');
const { image } = require('./core/reader.js'), { look, fingerprint, headerTop } = require('./core/look.js'), { create } = require('./core/advisor.js');
const platform = require('./platform');

const [, , saveFile, startMode, overlayWindow] = process.argv, port = process.parentPort;
platform.prepareOverlay(+overlayWindow);
// Linux: window class (Proton uses the Steam app number). Windows: program name.
const GAME = process.env.MEGABONK_OVERLAY_GAME ? new RegExp(process.env.MEGABONK_OVERLAY_GAME, 'i') : /^(megabonk|steam_app_3405340)/i;
let mode = startMode || 'fine', again = false;
port.on('message', e => { if (e.data.mode) { mode = e.data.mode; again = true; } });

let run; try { run = create(JSON.parse(fs.readFileSync(saveFile, 'utf8'))); } catch { run = create(); }
const save = () => { try { fs.writeFileSync(saveFile, JSON.stringify(run)); } catch { /* the advice still works without it */ } };
let shown = 'null'; const tell = o => { const s = JSON.stringify(o); if (s !== shown) { shown = s; port.postMessage(o); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  let print = '', tries = 0, top = -1, warned = '';
  for (;;) {
    let wait = 250;
    try {
      const g = platform.findGame(GAME), s = g && g.w / 2000, was = top;
      const strip = g && platform.grab(g, Math.round(1300 * s), Math.round(60 * s), 2, Math.min(Math.round(360 * s), g.h - Math.round(60 * s)));
      top = strip ? headerTop(strip, s) : -1;
      if (top < 0) { tell(null); print = ''; tries = 0; if (!g) wait = 700; }
      else if (top !== was) { tell(null); print = ''; wait = 80; } // the panel zooms open: wait until it stands still
      else {
        const p = platform.grab(g, 0, 0, g.w, g.h), im = p && image(p.w, p.h, p.d), f = im && fingerprint(im); wait = 300;
        if (im && (f !== print || again)) {
          again = false; const q = look(im, run, mode);
          if (!q) { tell(null); print = f; }
          else if (q.good === 3 || ++tries > 3) { print = f; tries = 0; if (q.out) { tell({ ...q.out, game: { x: g.x, y: g.y } }); save(); } else tell(null); }
          else wait = 120; // still changing, look again
        }
      }
      warned = '';
    } catch (e) { tell(null); top = -1; wait = 2000; if (e.message !== warned) { warned = e.message; console.error('watcher:', e.message); } }
    await sleep(wait);
  }
}
main();
