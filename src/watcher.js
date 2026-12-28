'use strict';
// Runs in its own process. Watches the game's window and tells main.js what to show.
// Pictures of the game stay in memory. Only the current run is saved, as text.
const fs = require('fs');
const { findGame, loadGame } = require('./core/assets.js'), { image, readHud, learn } = require('./core/reader.js'), { look, fingerprint, headerTop } = require('./core/look.js'), { create } = require('./core/advisor.js'), { focus } = require('./core/focus.js');
const platform = require('./platform');

const [, , saveFile, startMode, overlayWindow, startFocus, gameFolder] = process.argv, port = process.parentPort;
platform.prepareOverlay(+overlayWindow);
// Linux: window class (Proton uses the Steam app number). Windows: program name.
const GAME = process.env.BONKWISE_GAME ? new RegExp(process.env.BONKWISE_GAME, 'i') : /^(megabonk|steam_app_3405340)/i;
let mode = startMode || 'fine', again = false, focusOn = startFocus !== 'off';
port.on('message', e => { if (e.data.mode) { mode = e.data.mode; again = true; } if (e.data.focus) focusOn = e.data.focus === 'on'; });

let run; try { run = create(JSON.parse(fs.readFileSync(saveFile, 'utf8'))); } catch { run = create(); }
const save = () => { try { fs.writeFileSync(saveFile, JSON.stringify(run)); } catch { /* the advice still works without it */ } };
let shown = 'null'; const tell = o => { const s = JSON.stringify(o); if (s !== shown) { shown = s; port.postMessage(o); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/** The focus panel while you play, or null. */
let was = '';
function playing(g) {
  const s = g.w / 2000, w = Math.round(360 * s), top = platform.grab(g, 0, 0, g.w, Math.round(95 * s)), side = platform.grab(g, 0, 0, w, Math.min(g.h, Math.round(470 * s))); if (!top || !side) return null;
  const hud = readHud(image(top.w, top.h, top.d), image(side.w, side.h, side.d)); if (!hud || !hud.goal) return null; // no goal in sight: the map or a menu covers it
  const S = run.S && hud.time > 20 && hud.level != null && hud.level + 1 >= run.S.lvl ? run.S : null; // otherwise the build is from an earlier run
  const f = focus(hud, S, was); was = f.t; return { focus: f, w: g.w, x: Math.round(21 * s), y: Math.round(hud.below * s), game: { x: g.x, y: g.y } };
}

async function main() {
  let print = '', tries = 0, top = -1, warned = '', looked = 0, missed = 0;
  for (;;) {
    let wait = 250;
    try {
      const g = platform.findGame(GAME), s = g && g.w / 2000, before = top;
      const strip = g && platform.grab(g, Math.round(1300 * s), Math.round(60 * s), 2, Math.min(Math.round(360 * s), g.h - Math.round(60 * s)));
      top = strip ? headerTop(strip, s) : -1;
      if (top < 0) {
        print = ''; tries = 0; if (!g || !focusOn) tell(null); if (!g) wait = 700;
        else if (focusOn && (before >= 0 || Date.now() - looked > 900)) { looked = Date.now(); const o = playing(g); if (o || ++missed > 1 || before >= 0) tell(o); if (o) missed = 0; } // one unreadable moment is no reason to blink
      }
      else if (top !== before) { tell(null); print = ''; wait = 80; } // the panel zooms open: wait until it stands still
      else {
        const p = platform.grab(g, 0, 0, g.w, g.h), im = p && image(p.w, p.h, p.d), f = im && fingerprint(im); wait = 300;
        if (im && (f !== print || again)) {
          again = false; const q = look(im, run, mode);
          if (!q) { tell(null); print = f; }
          else if (q.all || ++tries > 3) { print = f; tries = 0; if (q.out) { tell({ ...q.out, game: { x: g.x, y: g.y } }); save(); } else tell(null); }
          else wait = 120; // still changing, look again
        }
      }
      warned = '';
    } catch (e) { tell(null); top = -1; wait = 2000; if (e.message !== warned) { warned = e.message; console.error('watcher:', e.message); } }
    await sleep(wait);
  }
}
try {
  const folder = findGame(gameFolder); if (!folder) throw new Error('');
  const game = loadGame(folder); learn(game); port.postMessage({ font: game.ttf.toString('base64') }); main();
} catch (e) { port.postMessage({ missing: e.message }); } // main.js asks for the folder and starts this again
