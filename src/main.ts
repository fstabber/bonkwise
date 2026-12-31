import path from 'node:path';

import {
  BrowserWindow,
  Menu,
  Tray,
  app,
  dialog,
  globalShortcut,
  nativeImage,
  utilityProcess,
} from 'electron';
import type { UtilityProcess } from 'electron';

import type { Drawing, PageMessages } from './core/advice.ts';
import type { Mode } from './core/engine.ts';
import { entriesOf } from './core/util.ts';
import type { FromWatcher, PlacedAdvice, ToWatcher } from './messages.ts';
import { MODE_SETTINGS, isModeSetting, isSwitch, loadSettings, saveSettings } from './settings.ts';
import type { ModeSetting, Settings } from './settings.ts';

const here = (...parts: string[]) => path.join(import.meta.dirname, ...parts);
const ICON = here('../static/icon.png');
const MODE_HOTKEY = 'F8';
const MODE_LABELS: Record<ModeSetting, string> = {
  auto: 'Auto (detect from run)',
  fine: 'Doing fine',
  hurt: 'I keep dying',
  slow: "Enemies won't die",
};

class Bonkwise {
  private readonly win = new BrowserWindow({
    width: 240,
    height: 700,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    title: 'Bonkwise',
    webPreferences: { preload: here('ui/preload.cjs'), backgroundThrottling: false },
  });
  private readonly file = (name: string) => path.join(app.getPath('userData'), name);
  private settings: Settings = loadSettings(this.file('settings.json'));
  private tray: Tray | null = null;
  private watcher: UtilityProcess | null = null;
  private lastAdvice: PlacedAdvice | null = null;
  private detectedMode: Mode = 'fine';
  private hotkey = '';
  private quitting = false;

  async start(argv: readonly string[]) {
    app.on('second-instance', (_event, args) => this.command(args));
    app.on('before-quit', () => {
      this.quitting = true;
      this.watcher?.kill();
    });
    app.on('will-quit', () => globalShortcut.unregisterAll());
    this.win.setIgnoreMouseEvents(true);
    await this.win.loadFile(here('../static/overlay.html'));
    try {
      if (globalShortcut.register(MODE_HOTKEY, () => this.cycleMode())) this.hotkey = MODE_HOTKEY;
    } catch {
      // global shortcuts unavailable in this environment
    }
    try {
      this.tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 32, height: 32 }));
      this.tray.setToolTip('Bonkwise');
      this.updateMenu();
    } catch {
      // no tray here: use --mode and --quit
    }
    this.command(argv);
    this.watch();
  }

  private cycleMode() {
    const i = MODE_SETTINGS.indexOf(this.settings.mode);
    const next = MODE_SETTINGS[(i + 1) % MODE_SETTINGS.length] ?? 'auto';
    this.change({ mode: next });
  }

  /** Commands, also for a copy that is already running: --quit, --mode=auto|hurt, --focus=off, --progress=off */
  private command(argv: readonly string[]) {
    if (argv.includes('--quit')) app.quit();
    const value = (name: string) =>
      argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
    const [mode, focus, progress, game] = [
      value('mode'),
      value('focus'),
      value('progress'),
      value('game'),
    ];
    if (isModeSetting(mode)) this.change({ mode });
    if (isSwitch(focus)) this.change({ focus });
    if (isSwitch(progress)) this.change({ progress });
    if (game && !this.watcher) this.change({ game: path.resolve(game) });
  }
  private change(settings: Partial<Settings>) {
    this.settings = { ...this.settings, ...settings };
    saveSettings(this.file('settings.json'), this.settings);
    if (settings.mode) {
      this.toWatcher({ type: 'mode', mode: settings.mode });
      if (this.lastAdvice) this.show(this.lastAdvice);
    }
    if (settings.focus) this.toWatcher({ type: 'focus', focus: settings.focus });
    if (settings.progress) this.toWatcher({ type: 'progress', progress: settings.progress });
    this.updateMenu();
  }
  private updateMenu() {
    const { mode, focus, progress } = this.settings;
    this.tray?.setContextMenu(
      Menu.buildFromTemplate([
        ...entriesOf(MODE_LABELS).map(([m, label]) => ({
          label,
          type: 'radio' as const,
          checked: mode === m,
          click: () => this.change({ mode: m }),
        })),
        { type: 'separator' },
        {
          label: 'Show what to focus on',
          type: 'checkbox',
          checked: focus === 'on',
          click: () => this.change({ focus: focus === 'on' ? 'off' : 'on' }),
        },
        {
          label: 'Show quests & unlocks',
          type: 'checkbox',
          checked: progress === 'on',
          click: () => this.change({ progress: progress === 'on' ? 'off' : 'on' }),
        },
        { type: 'separator' },
        { label: 'Quit', click: () => app.quit() },
      ]),
    );
  }

  private toWatcher(message: ToWatcher) {
    this.watcher?.postMessage(message);
  }
  private toPage<C extends keyof PageMessages>(channel: C, message: PageMessages[C]) {
    this.win.webContents.send(channel, message);
  }

  /** Starts the watcher, and starts it again whenever it ends. */
  private watch() {
    const linux = process.platform === 'linux';
    const id = linux ? this.win.getNativeWindowHandle().readUInt32LE(0) : 0;
    const { mode, focus, game, progress } = this.settings;
    const args = [this.file('run.json'), mode, String(id), focus, game, progress];
    const watcher = utilityProcess.fork(here('watcher.js'), args, {
      serviceName: 'Bonkwise watcher',
    });
    watcher.on('message', (message: FromWatcher) => this.receive(message));
    watcher.on('exit', () => {
      this.watcher = null;
      this.show(null);
      if (!this.quitting) setTimeout(() => this.watch(), 3000);
    });
    this.watcher = watcher;
  }
  private receive(message: FromWatcher) {
    switch (message.type) {
      case 'show':
        this.show(message.advice);
        break;
      case 'font':
        this.toPage('font', message.font);
        break;
      case 'detected':
        this.detectedMode = message.mode;
        if (this.settings.mode === 'auto' && this.lastAdvice) this.show(this.lastAdvice);
        break;
      case 'missing':
        void this.askForGame(message.problem);
        break;
    }
  }
  /** The watcher needs the icons and letters in the game's files and couldn't get them. */
  private async askForGame(problem: string | null) {
    const { response } = await dialog.showMessageBox({
      type: 'warning',
      title: 'Bonkwise',
      message: problem ? "Bonkwise can't read Megabonk's files" : "Bonkwise can't find Megabonk",
      detail:
        problem ??
        'It reads the item icons from your copy of the game. Choose the folder where Megabonk is installed.',
      buttons: ['Choose folder', 'Quit'],
      defaultId: 0,
      cancelId: 1,
    });
    const picked =
      response === 0
        ? await dialog.showOpenDialog({
            title: 'Where is Megabonk installed?',
            properties: ['openDirectory'],
          })
        : null;
    const folder = picked?.filePaths[0];
    if (!folder) {
      app.quit();
      return;
    }
    this.change({ game: folder });
    this.watcher?.kill(); // it starts again by itself
  }

  private show(advice: PlacedAdvice | null) {
    this.lastAdvice = advice;
    if (this.win.isDestroyed()) return;
    if (!advice) {
      this.win.hide();
      this.toPage('advice', null);
      return;
    }
    const drawing = this.place(advice);
    this.toPage('advice', drawing);
    this.win.showInactive();
    this.win.setAlwaysOnTop(true, 'screen-saver');
    this.win.moveTop();
  }
  /** Moves the window to where the advice belongs. */
  private place({ game, ...advice }: PlacedAdvice): Drawing {
    const u = advice.w / 2560;
    const auto = this.settings.mode === 'auto';
    const mode: Mode = this.settings.mode === 'auto' ? this.detectedMode : this.settings.mode;
    const key = this.hotkey;
    if (advice.kind === 'focus') {
      const height = Math.round((advice.focus.n ? 132 : 108) * u);
      const [x, y] = [game.x + advice.x, game.y + advice.y];
      this.win.setBounds({ x, y, width: Math.round(430 * u), height });
      return { ...advice, u, mode, auto, key };
    }
    if (advice.kind === 'progress') {
      const { buy, quests, unlocks } = advice.progress;
      const sections = [buy, quests, unlocks].filter((list) => list.length > 0);
      const rows = buy.length + quests.length + unlocks.length;
      const height = Math.round((78 + sections.length * 30 + rows * 46) * u);
      const [x, y] = [game.x + advice.x, game.y + advice.y];
      this.win.setBounds({ x, y, width: Math.round(440 * u), height });
      return { ...advice, u, mode, auto, key };
    }
    const middles = advice.cards.map((c) => c.y);
    const above = Math.min(...middles) - advice.pad * u;
    const top = Math.round(advice.head ? Math.min(advice.headY - 40 * u, above) : above);
    const bottom = Math.round(Math.max(...middles) + (advice.pad + 34) * u);
    const [x, width] = [game.x + advice.x, advice.x2 - advice.x];
    this.win.setBounds({ x, y: game.y + top, width, height: bottom - top });
    return { ...advice, u, top, mode, auto, key };
  }
}

// On Wayland only an X11 window may sit on top of the game, which is an X11 window itself.
// An AppImage has to be started again as a whole: its unpacked files disappear when this copy ends.
const onX11 = app.commandLine.getSwitchValue('ozone-platform') === 'x11'; // Electron fills this in itself
if (process.platform === 'linux' && !onX11) {
  const execPath = process.env['APPIMAGE'] ?? process.execPath;
  app.relaunch({ execPath, args: [...process.argv.slice(1), '--ozone-platform=x11'] });
  app.exit(0);
} else if (!app.requestSingleInstanceLock() || process.argv.includes('--quit')) {
  app.quit(); // the copy that is already running gets the command
} else {
  app.commandLine.appendSwitch('force-device-scale-factor', '1'); // game pixels and window units are the same
  app.disableHardwareAcceleration(); // a few small badges don't need the graphics card the game is using
  app.on('window-all-closed', () => app.quit());
  // Electron isn't ready before this file has run, so it can't be awaited here
  void app.whenReady().then(() => new Bonkwise().start(process.argv));
}
