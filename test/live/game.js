'use strict';
// Plays the game: shows test pictures (from the folder in PICTURES, or test/fixtures) full screen and photographs the desktop, overlay included.
// Fails unless the green "Take" badge is beside the right card.
// electron test/live/game.js <output folder> <seconds each> <picture...>
const { app, BrowserWindow, desktopCapturer, nativeImage, screen } = require('electron');
const fs = require('fs'), path = require('path');
const [folder, seconds, ...names] = process.argv.slice(process.argv.findIndex(a => a.endsWith('game.js')) + 1).filter(a => !a.startsWith('--'));
const out = path.resolve(folder); fs.mkdirSync(out, { recursive: true });
const stop = e => { console.error(e); app.exit(1); }; // never wait on an error box
process.on('uncaughtException', stop); process.on('unhandledRejection', stop); setTimeout(() => stop('took too long'), (names.length * seconds + 40) * 1000);
app.commandLine.appendSwitch('force-device-scale-factor', '1'); app.disableHardwareAcceleration();
app.setPath('userData', path.join(out, 'game-profile'));
const BEST = { 'level-late': 367, shop: 569, 'item-two': 480, 'level-many-items': 544, microwave: 400, 'microwave-two': 400, 'fake-level': 544, 'fake-microwave': 400 }; let failed = false; // where the best card is, in layout units
/** Height of the green badge in layout units, or null. */
function bestBadge(img) {
  const { width: w, height: h } = img.getSize(), d = img.toBitmap(), s = w / 2000; let n = 0, sum = 0;
  for (let y = 0; y < h; y++) for (let x = Math.round(1400 * s); x < 1580 * s; x++) { const i = 4 * (y * w + x); if (Math.abs(d[i] - 56) < 8 && Math.abs(d[i + 1] - 90) < 8 && Math.abs(d[i + 2] - 29) < 8) { n++; sum += y; } }
  return n < 1500 * s * s ? null : Math.round(sum / n / s);
}
const wait = ms => new Promise(r => setTimeout(r, ms));
app.whenReady().then(async () => {
  const { width, height } = screen.getPrimaryDisplay().bounds;
  const w = new BrowserWindow({ x: 0, y: 0, width, height, frame: false, fullscreen: true, backgroundColor: '#c8aa6e', title: 'Megabonk' });
  await w.loadURL('data:text/html,<title>Megabonk</title><style>body{margin:0;overflow:hidden;background:%23c8aa6e}img{position:fixed;inset:0;width:100vw;height:100vh}</style>');
  w.focus(); await wait(3000); console.log(`game window ${JSON.stringify(w.getBounds())}, focused ${w.isFocused()}`);
  for (const n of names) {
    const url = n === 'nothing' ? '' : 'data:image/png;base64,' + fs.readFileSync(path.join(process.env.PICTURES || path.join(__dirname, '../fixtures'), n + '.png')).toString('base64');
    await w.webContents.executeJavaScript(`new Promise(r=>{document.body.replaceChildren();const u=${JSON.stringify(url)};if(!u)return r();const i=new Image();i.onload=r;i.src=u;document.body.append(i)})`);
    await wait(seconds * 1000);
    const file = path.join(out, n + '.png');
    if (process.env.GRIM) require('child_process').execFileSync('grim', [file]); // Wayland doesn't let apps photograph the desktop
    else { const [s] = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width, height } }); fs.writeFileSync(file, s.thumbnail.toPNG()); }
    const found = bestBadge(nativeImage.createFromPath(file)), want = BEST[n] ?? null, ok = want === null ? found === null : found !== null && Math.abs(found - want) < 30; if (!ok) failed = true;
    console.log(`${ok ? 'ok' : 'FAILED'}: ${n}, "Take" at ${found ?? 'nowhere'}, expected ${want ?? 'nowhere'}`);
  }
  app.exit(failed ? 1 : 0);
});
