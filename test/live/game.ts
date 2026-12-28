// Plays the game: shows test pictures (from the folder in PICTURES, or test/fixtures) full screen and photographs the desktop, overlay included.
// Fails unless the green "Take" badge is beside the right card.
// electron test/live/game.ts <output folder> <seconds each> <picture...>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

import { BrowserWindow, app, desktopCapturer, nativeImage, screen } from 'electron';
import type { NativeImage } from 'electron';

import { byteAt } from '../../src/core/util.ts';

const start = process.argv.findIndex((a) => a.endsWith('game.ts')) + 1;
const [folder = 'live-out', seconds = '5', ...names] = process.argv
  .slice(start)
  .filter((a) => !a.startsWith('--'));
const out = path.resolve(folder);
const { PICTURES = path.join(import.meta.dirname, '../fixtures'), GRIM } = process.env;

/** Where the best card is, in layout units. Other pictures should have no green badge. */
const BEST: Partial<Record<string, number>> = {
  'level-start': 544,
  'level-new-weapons': 367,
  'level-upgrades': 367,
  'level-hp-tome': 544,
  'level-late': 367,
  shop: 569,
  shrine: 376,
  'item-two': 480,
  'level-many-items': 544,
  microwave: 400,
  'microwave-two': 400,
  'fake-level': 544,
  'fake-microwave': 400,
};

/** Height of the green badge in layout units, or null. */
function bestBadge(picture: NativeImage): number | null {
  const { width: w, height: h } = picture.getSize();
  const d = picture.toBitmap(); // blue, green, red, alpha
  const s = w / 2000;
  const near = (i: number, value: number) => Math.abs(byteAt(d, i) - value) < 8;
  let n = 0;
  let sum = 0;
  for (let y = 0; y < h; y++)
    for (let x = Math.round(1400 * s); x < 1580 * s; x++) {
      const i = 4 * (y * w + x);
      if (!near(i, 56) || !near(i + 1, 90) || !near(i + 2, 29)) continue;
      n++;
      sum += y;
    }
  return n < 1500 * s * s ? null : Math.round(sum / n / s);
}

/** Runs in the page. */
const showPicture = (url: string) => `new Promise((done) => {
  document.body.replaceChildren();
  const url = ${JSON.stringify(url)};
  if (!url) return done();
  const picture = new Image();
  picture.onload = () => done();
  picture.src = url;
  document.body.append(picture);
})`;
const PAGE = `data:text/html,<title>Megabonk</title><style>
  body { margin: 0; overflow: hidden; background: %23c8aa6e }
  img { position: fixed; inset: 0; width: 100vw; height: 100vh }
</style>`;

const place = (y: number | null) => y ?? 'nowhere';

async function photograph(file: string, width: number, height: number) {
  if (GRIM) {
    execFileSync('grim', [file]); // Wayland doesn't let apps photograph the desktop
    return;
  }
  const size = { width, height };
  const [source] = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size });
  if (!source) throw new Error('no screen to photograph');
  fs.writeFileSync(file, source.thumbnail.toPNG());
}

async function run(): Promise<boolean> {
  const { width, height } = screen.getPrimaryDisplay().bounds;
  const w = new BrowserWindow({
    x: 0,
    y: 0,
    width,
    height,
    frame: false,
    fullscreen: true,
    backgroundColor: '#c8aa6e',
    title: 'Megabonk',
  });
  await w.loadURL(PAGE);
  w.focus();
  await wait(3000);
  console.log(`game window ${JSON.stringify(w.getBounds())}, focused ${String(w.isFocused())}`);

  let passed = true;
  for (const name of names) {
    const picture = path.join(PICTURES, `${name}.png`);
    const url =
      name === 'nothing' ? '' : `data:image/png;base64,${fs.readFileSync(picture, 'base64')}`;
    // oxlint-disable eslint/no-await-in-loop -- one picture after the other
    await w.webContents.executeJavaScript(showPicture(url));
    await wait(Number(seconds) * 1000);
    const file = path.join(out, `${name}.png`);
    await photograph(file, width, height);
    // oxlint-enable eslint/no-await-in-loop
    const found = bestBadge(nativeImage.createFromPath(file));
    const want = BEST[name] ?? null;
    const ok = want === null ? found === null : found !== null && Math.abs(found - want) < 30;
    if (!ok) passed = false;
    console.log(
      `${ok ? 'ok' : 'FAILED'}: ${name}, "Take" at ${place(found)}, expected ${place(want)}`,
    );
  }
  return passed;
}

/** Never waits on an error box. */
function stop(problem: unknown) {
  console.error(problem);
  app.exit(1);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);
setTimeout(() => stop('took too long'), (names.length * Number(seconds) + 40) * 1000);
fs.mkdirSync(out, { recursive: true });
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.disableHardwareAcceleration();
app.setPath('userData', path.join(out, 'game-profile'));
void app
  .whenReady()
  .then(run)
  .then((passed) => app.exit(passed ? 0 : 1));
