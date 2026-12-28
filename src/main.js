'use strict';
const { app, BrowserWindow, Menu, Tray, dialog, nativeImage, utilityProcess } = require('electron');
const fs = require('fs'), path = require('path');

// On Wayland only an X11 window may sit on top of the game, which is an X11 window itself.
// An AppImage has to be started again as a whole: its unpacked files disappear when this copy ends.
const relaunch = process.platform === 'linux' && app.commandLine.getSwitchValue('ozone-platform') !== 'x11'; // Electron fills this in itself
if (relaunch) { app.relaunch({ execPath: process.env.APPIMAGE || process.execPath, args: [...process.argv.slice(1), '--ozone-platform=x11'] }); app.exit(0); }
app.commandLine.appendSwitch('force-device-scale-factor', '1'); // game pixels and window units are the same
app.disableHardwareAcceleration(); // a few small badges don't need the graphics card the game is using

const MODES = { fine: 'Doing fine', hurt: 'I keep dying', slow: "Enemies won't die" };
const file = name => path.join(app.getPath('userData'), name);
let settings = { mode: 'fine', focus: 'on', game: '' }, win, tray, watcher, quitting = false;

function setMode(mode) {
  if (!MODES[mode]) return;
  settings.mode = mode; fs.writeFileSync(file('settings.json'), JSON.stringify(settings)); if (watcher) watcher.postMessage({ mode }); menu();
}
function setFocus(focus) {
  if (focus !== 'on' && focus !== 'off') return;
  settings.focus = focus; fs.writeFileSync(file('settings.json'), JSON.stringify(settings)); if (watcher) watcher.postMessage({ focus }); menu();
}
const setGame = folder => { settings.game = path.resolve(folder); fs.writeFileSync(file('settings.json'), JSON.stringify(settings)); };
/** The watcher needs the icons and letters in the game's files and couldn't get them. */
async function askForGame(problem) {
  const { response } = await dialog.showMessageBox({ type: 'warning', title: 'Bonkwise', message: problem ? "Bonkwise can't read Megabonk's files" : "Bonkwise can't find Megabonk", detail: problem || 'It reads the item icons from your copy of the game. Choose the folder where Megabonk is installed.', buttons: ['Choose folder', 'Quit'], defaultId: 0, cancelId: 1 });
  const picked = response === 0 && await dialog.showOpenDialog({ title: 'Where is Megabonk installed?', properties: ['openDirectory'] });
  if (!picked || picked.canceled) { app.quit(); return; }
  setGame(picked.filePaths[0]); if (watcher) watcher.kill(); // it starts again by itself
}
function menu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    ...Object.entries(MODES).map(([m, label]) => ({ label, type: 'radio', checked: settings.mode === m, click: () => setMode(m) })),
    { type: 'separator' }, { label: 'Show what to focus on', type: 'checkbox', checked: settings.focus === 'on', click: () => setFocus(settings.focus === 'on' ? 'off' : 'on') },
    { type: 'separator' }, { label: 'Quit', click: () => app.quit() },
  ]));
}
/** Commands, also for a copy that is already running: --quit, --mode=hurt, --focus=off */
function command(argv) { if (argv.includes('--quit')) app.quit(); const m = argv.find(a => a.startsWith('--mode=')); if (m) setMode(m.slice(7)); const f = argv.find(a => a.startsWith('--focus=')); if (f) setFocus(f.slice(8)); }

function show(o) {
  if (!win || win.isDestroyed()) return;
  if (!o) { win.hide(); win.webContents.send('advice', null); return; }
  const front = () => { win.showInactive(); win.setAlwaysOnTop(true, 'screen-saver'); win.moveTop(); };
  if (o.focus) { const u = o.w / 2560; win.setBounds({ x: o.game.x + o.x, y: o.game.y + o.y, width: Math.round(430 * u), height: Math.round((o.focus.n ? 107 : 84) * u) }); win.webContents.send('advice', { ...o, u }); front(); return; }
  const u = o.w / 2560, pad = (o.pad || 110) * u, ys = o.cards.map(c => c.y), top = Math.round(Math.min(o.head ? o.headY - 40 * u : Infinity, ys[0] - pad)), bottom = Math.round(ys[ys.length - 1] + pad);
  win.setBounds({ x: o.game.x + o.x, y: o.game.y + top, width: o.x2 - o.x, height: bottom - top });
  win.webContents.send('advice', { ...o, u, top }); front();
}
function watch() {
  const id = process.platform === 'linux' ? win.getNativeWindowHandle().readUInt32LE(0) : 0;
  watcher = utilityProcess.fork(path.join(__dirname, 'watcher.js'), [file('run.json'), settings.mode, String(id), settings.focus, settings.game], { serviceName: 'Bonkwise watcher' });
  watcher.on('message', m => { if (m && m.font) win.webContents.send('font', m.font); else if (m && 'missing' in m) askForGame(m.missing); else show(m); });
  watcher.on('exit', () => { watcher = null; show(null); if (!quitting) setTimeout(watch, 3000); });
}

if (relaunch) { /* the new copy takes over */ }
else if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (e, argv) => command(argv));
  app.on('before-quit', () => { quitting = true; if (watcher) watcher.kill(); });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(async () => {
    if (process.argv.includes('--quit')) { app.quit(); return; } // nothing was running
    try { settings = { ...settings, ...JSON.parse(fs.readFileSync(file('settings.json'), 'utf8')) }; } catch { /* first start */ }
    win = new BrowserWindow({
      width: 240, height: 700, show: false, frame: false, transparent: true, resizable: false, movable: false, focusable: false, skipTaskbar: true, hasShadow: false, alwaysOnTop: true, title: 'Bonkwise',
      webPreferences: { preload: path.join(__dirname, 'ui/preload.js'), backgroundThrottling: false },
    });
    win.setIgnoreMouseEvents(true);
    await win.loadFile(path.join(__dirname, 'ui/overlay.html'));
    try { tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'ui/icon.png')).resize({ width: 32, height: 32 })); tray.setToolTip('Bonkwise'); menu(); } catch { /* no tray here: use --mode and --quit */ }
    const game = process.argv.find(a => a.startsWith('--game=')); if (game) setGame(game.slice(7));
    command(process.argv); watch();
  });
}
