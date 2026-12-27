'use strict';
// Watches the screen while Megabonk is visible and prints one JSON line whenever the advice changes.
// Screenshots stay in memory: nothing is saved or sent anywhere, and nothing is captured unless the game is on screen.
const { execFile } = require('child_process'), net = require('net'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const R = require('./reader.js'), A = require('./advisor.js');
const DIR = process.env.XDG_STATE_HOME || path.join(process.env.HOME, '.local/state'), SAVE = path.join(DIR, 'megabonk-overlay.json');
const TEST = process.env.MEGABONK_OVERLAY_TEST; // "OUTPUT WIDTHxHEIGHT": skip the Hyprland check, used by the self-test
const modeFile = path.join(__dirname, 'mode.txt');
const mode = () => { try { const m = fs.readFileSync(modeFile, 'utf8').trim(); return ['hurt', 'fine', 'slow'].includes(m) ? m : 'fine'; } catch { return 'fine'; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function hypr(cmd) {
  return new Promise((ok, no) => {
    const c = net.connect(path.join(process.env.XDG_RUNTIME_DIR, 'hypr', process.env.HYPRLAND_INSTANCE_SIGNATURE || '', '.socket.sock')); let s = '';
    c.setTimeout(2000, () => c.destroy(new Error('timeout'))); c.on('connect', () => c.write('j/' + cmd)); c.on('data', d => s += d); c.on('end', () => { try { ok(JSON.parse(s)); } catch (e) { no(e); } }); c.on('error', no);
  });
}
/** The monitor showing the game fullscreen, or null when it's hidden. */
async function gameOutput() {
  if (TEST) { const [name, size] = TEST.split(' '), [w, h] = size.split('x').map(Number); return { name, x: 0, y: 0, w, h }; }
  const g = (await hypr('clients')).find(c => /^megabonk/i.test(c.class) && c.mapped && !c.hidden); if (!g || !g.fullscreen) return null;
  const m = (await hypr('monitors')).find(x => x.id === g.monitor); if (!m || m.activeWorkspace.id !== g.workspace.id || (m.specialWorkspace && m.specialWorkspace.id)) return null;
  return { name: m.name, x: m.x, y: m.y, w: m.width, h: m.height, scale: m.scale };
}
const grim = args => new Promise((ok, no) => execFile('grim', ['-t', 'ppm', ...args, '-'], { encoding: 'buffer', maxBuffer: 1 << 28, timeout: 5000 }, (e, out) => e ? no(e) : ok(out)));

/** Looks at a thin strip where the panel header would be and returns its top edge, or -1. A few kilobytes, so it can run often without costing frames. */
async function panelOpen(o) {
  const z = o.scale || 1, s = o.w / z / 2000, im = R.parsePPM(await grim(['-g', `${Math.round(o.x + 1300 * s)},${Math.round(o.y + 60 * s)} 2x${Math.round(360 * s)}`]));
  let n = 0, best = 0, top = -1; for (let y = 0; y < im.h; y++) { const i = 3 * y * im.w; if (Math.abs(im.d[i] - 42) < 7 && Math.abs(im.d[i + 1] - 73) < 7 && Math.abs(im.d[i + 2] - 61) < 7) { if (++n > best) { best = n; top = y - n + 1; } } else n = 0; }
  return best > 40 * o.w / 2000 ? top : -1;
}
const strip = (im, x0, y0, x1, y1, h) => { const s = im.s; for (let y = Math.round(y0 * s); y < y1 * s && y < im.h; y += 3) h.update(im.d.subarray(3 * (y * im.w + Math.round(x0 * s)), 3 * (y * im.w + Math.round(x1 * s)))); };
const fingerprint = im => { const h = crypto.createHash('md5'); strip(im, 826, 250, 1320, 810, h); return h.digest('hex'); };

let shown = ''; const emit = o => { const s = JSON.stringify(o); if (s !== shown) { shown = s; process.stdout.write(s + '\n'); } };
const hide = () => emit({ show: false });
let M; try { M = A.create(JSON.parse(fs.readFileSync(SAVE, 'utf8'))); } catch { M = A.create(); }
const save = () => { try { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(SAVE, JSON.stringify(M)); } catch { /* the advice still works without it */ } };

function look(im, o) {
  const r = R.read(im); if (!r) return null;
  const good = r.offers.filter(x => x && x.n).length; if (!good) return { good };
  const a = A.advise(M, r, mode());
  return { good, out: { show: true, output: o.name, w: im.w, x: Math.round(r.right + 10 * im.s), x2: Math.round(Math.max(r.right + 160 * im.s, 1584 * im.s)), head: a.head, headY: Math.round((r.screen === 'shrine' ? 0 : 200) * im.s) || Math.round((r.offers.find(Boolean) || {}).y - 130 * im.s), cards: a.cards.map((c, i) => ({ ...c, y: Math.round(r.offers[i] ? r.offers[i].y : [367, 544, 721][i] * im.s) })) } };
}
async function main() {
  let print = '', tries = 0, warned = '', top = -1;
  for (;;) {
    let wait = 250;
    try {
      const o = await gameOutput();
      const was = top; top = o ? await panelOpen(o) : -1;
      if (!o) { hide(); print = ''; wait = 1000; }
      else if (top < 0) { hide(); print = ''; tries = 0; }
      else if (top !== was) { hide(); print = ''; wait = 80; } // the panel zooms open: wait until it stands still
      else {
        const im = R.parsePPM(await grim(['-o', o.name])), f = fingerprint(im); wait = 300;
        if (f !== print) {
          const q = look(im, o);
          if (!q) { hide(); print = f; }
          else if (q.good === 3 || ++tries > 3) { print = f; tries = 0; if (q.out) { emit(q.out); save(); } else hide(); }
          else wait = 120; // still sliding in, look again
        }
      }
      warned = '';
    } catch (e) { hide(); wait = 2000; if (e.message !== warned) { warned = e.message; console.error('megabonk-overlay:', e.message.split('\n')[0]); } }
    await sleep(wait);
  }
}
if (process.argv[2] === '--image') { const im = R.parsePPM(fs.readFileSync(process.argv[3])); M = A.create(); console.log(JSON.stringify(look(im, { name: 'test' }), null, 1)); }
else main();
