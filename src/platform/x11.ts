// Linux: finds and reads the game's window through X11. Megabonk is an X11 program, native or Proton, so this also
// works on Wayland desktops (through XWayland). Only the game's own window is ever read.
import koffi from 'koffi';

import type { Pixels } from '../core/picture.ts';
import { byteAt } from '../core/util.ts';
import { declare, decodeBytes, decodeStruct } from './native.ts';
import type { Handle, Pointer } from './native.ts';
import type { GameWindow } from './platform.ts';

const lib = koffi.load('libX11.so.6');
koffi.opaque('Display');
koffi.struct('XWindowAttributes', {
  x: 'int',
  y: 'int',
  width: 'int',
  height: 'int',
  border_width: 'int',
  depth: 'int',
  visual: 'void *',
  root: 'unsigned long',
  class: 'int',
  bit_gravity: 'int',
  win_gravity: 'int',
  backing_store: 'int',
  backing_planes: 'unsigned long',
  backing_pixel: 'unsigned long',
  save_under: 'int',
  colormap: 'unsigned long',
  map_installed: 'int',
  map_state: 'int',
  all_event_masks: 'long',
  your_event_mask: 'long',
  do_not_propagate_mask: 'long',
  override_redirect: 'int',
  screen: 'void *',
});
/** The parts that are used here. */
interface WindowAttributes {
  width: number;
  height: number;
  map_state: number;
}
koffi.struct('XImage', {
  width: 'int',
  height: 'int',
  xoffset: 'int',
  format: 'int',
  data: 'void *',
  byte_order: 'int',
  bitmap_unit: 'int',
  bitmap_bit_order: 'int',
  bitmap_pad: 'int',
  depth: 'int',
  bytes_per_line: 'int',
  bits_per_pixel: 'int',
  red_mask: 'unsigned long',
  green_mask: 'unsigned long',
  blue_mask: 'unsigned long',
});
/** The parts that are used here. */
interface Image {
  readonly data: Pointer;
  readonly bytes_per_line: number;
  readonly bits_per_pixel: number;
}
koffi.struct('XSetWindowAttributes', {
  background_pixmap: 'unsigned long',
  background_pixel: 'unsigned long',
  border_pixmap: 'unsigned long',
  border_pixel: 'unsigned long',
  bit_gravity: 'int',
  win_gravity: 'int',
  backing_store: 'int',
  backing_planes: 'unsigned long',
  backing_pixel: 'unsigned long',
  save_under: 'int',
  event_mask: 'long',
  do_not_propagate_mask: 'long',
  override_redirect: 'int',
  colormap: 'unsigned long',
  cursor: 'unsigned long',
});
const NO_CHANGES = {
  background_pixmap: 0,
  background_pixel: 0,
  border_pixmap: 0,
  border_pixel: 0,
  bit_gravity: 0,
  win_gravity: 0,
  backing_store: 0,
  backing_planes: 0,
  backing_pixel: 0,
  save_under: 0,
  event_mask: 0,
  do_not_propagate_mask: 0,
  override_redirect: 0,
  colormap: 0,
  cursor: 0,
};

const openDisplay = declare<(name: string | null) => Pointer | null>(
  lib,
  'Display *XOpenDisplay(const char *name)',
);
const defaultRootWindow = declare<(d: Pointer) => Handle>(
  lib,
  'unsigned long XDefaultRootWindow(Display *d)',
);
const internAtom = declare<(d: Pointer, name: string, onlyIfExists: number) => Handle>(
  lib,
  'unsigned long XInternAtom(Display *d, const char *name, int only_if_exists)',
);
const getWindowProperty = declare<
  (
    d: Pointer,
    w: Handle,
    property: Handle,
    offset: number,
    length: number,
    remove: number,
    type: Handle,
    actualType: [Handle],
    format: [number],
    count: [Handle],
    left: [Handle],
    data: [Pointer | null],
  ) => number
>(
  lib,
  'int XGetWindowProperty(Display *d, unsigned long w, unsigned long prop, long off, long len, int del, unsigned long type, _Out_ unsigned long *rtype, _Out_ int *fmt, _Out_ unsigned long *n, _Out_ unsigned long *left, _Out_ void **data)',
);
const getWindowAttributes = declare<(d: Pointer, w: Handle, a: WindowAttributes) => number>(
  lib,
  'int XGetWindowAttributes(Display *d, unsigned long w, _Out_ XWindowAttributes *a)',
);
const translateCoordinates = declare<
  (
    d: Pointer,
    from: Handle,
    to: Handle,
    x: number,
    y: number,
    toX: [number],
    toY: [number],
    child: [Handle],
  ) => number
>(
  lib,
  'int XTranslateCoordinates(Display *d, unsigned long src, unsigned long dst, int x, int y, _Out_ int *dx, _Out_ int *dy, _Out_ unsigned long *child)',
);
const getImage = declare<
  (
    d: Pointer,
    w: Handle,
    x: number,
    y: number,
    width: number,
    height: number,
    planes: number,
    format: number,
  ) => Pointer | null
>(
  lib,
  'XImage *XGetImage(Display *d, unsigned long w, int x, int y, unsigned int width, unsigned int height, unsigned long planes, int format)',
);
const destroyImage = declare<(i: Pointer) => number>(lib, 'int XDestroyImage(XImage *i)');
const free = declare<(p: Pointer) => number>(lib, 'int XFree(void *p)');
const changeWindowAttributes = declare<
  (d: Pointer, w: Handle, mask: number, a: typeof NO_CHANGES) => number
>(
  lib,
  'int XChangeWindowAttributes(Display *d, unsigned long w, unsigned long mask, XSetWindowAttributes *a)',
);
const sync = declare<(d: Pointer, discard: number) => number>(
  lib,
  'int XSync(Display *d, int discard)',
);

// Without a handler Xlib ends the whole program when a window closes at the wrong moment.
const ignoreError = koffi.register(
  () => 0,
  koffi.pointer(koffi.proto('int XErrorHandler(Display *d, void *event)')),
);
declare<(handler: bigint) => Pointer | null>(
  lib,
  'void *XSetErrorHandler(XErrorHandler *h)',
)(ignoreError);

function connect(): Pointer {
  const display = openDisplay(null);
  if (!display) throw new Error('No X11 display found. On Wayland, XWayland has to be enabled.');
  return display;
}
const display = connect();
const root = defaultRootWindow(display);
const ACTIVE = internAtom(display, '_NET_ACTIVE_WINDOW', 0);
const WM_CLASS = 67;
const ZPIXMAP = 2;
const VIEWABLE = 2;
const OVERRIDE_REDIRECT = 1 << 9;

/** A window's property as raw bytes. length: at most this many times 4 bytes. */
function property(w: Handle, name: Handle, length: number): Buffer | null {
  const format: [number] = [0];
  const count: [Handle] = [0];
  const data: [Pointer | null] = [null];
  const failed = getWindowProperty(
    display,
    w,
    name,
    0,
    length,
    0,
    0,
    [0],
    format,
    count,
    [0],
    data,
  );
  const [at] = data;
  if (failed || !at) return null;
  // Xlib hands out 32-bit values as longs, which take 8 bytes
  const size = Number(count[0]) * (format[0] === 32 ? 8 : format[0] / 8);
  const bytes = size ? Buffer.from(decodeBytes(at, size)) : null;
  free(at);
  return bytes;
}

export function findGame(match: RegExp): GameWindow | null {
  const active = property(root, ACTIVE, 1);
  const id = active ? Number(active.readBigUInt64LE(0)) : 0;
  if (!id) return null;
  // the class, not the title: a browser tab can be called Megabonk
  if (!match.test(property(id, WM_CLASS, 64)?.toString('latin1') ?? '')) return null;
  const a: WindowAttributes = { width: 0, height: 0, map_state: 0 };
  if (!getWindowAttributes(display, id, a) || a.map_state !== VIEWABLE) return null;
  const x: [number] = [0];
  const y: [number] = [0];
  translateCoordinates(display, id, root, 0, 0, x, y, [0]);
  return { id, x: x[0], y: y[0], w: a.width, h: a.height };
}

export function grab(game: GameWindow, x: number, y: number, w: number, h: number): Pixels | null {
  const image = getImage(display, game.id, x, y, w, h, 0xffffff, ZPIXMAP);
  if (!image) return null;
  try {
    const {
      data,
      bytes_per_line: line,
      bits_per_pixel: bits,
    } = decodeStruct<Image>(image, 'XImage');
    if (bits !== 32) return null;
    const from = decodeBytes(data, line * h);
    const d = Buffer.allocUnsafe(w * h * 3);
    let to = 0;
    for (let row = 0; row < h; row++)
      for (let i = row * line; i < row * line + w * 4; i += 4) {
        d[to++] = byteAt(from, i + 2);
        d[to++] = byteAt(from, i + 1);
        d[to++] = byteAt(from, i);
      }
    return { w, h, d };
  } finally {
    destroyImage(image);
  }
}

/** Marks our window as an overlay before it is first shown: the desktop then leaves its place alone and keeps it above full-screen windows. */
export function prepareOverlay(id: number): void {
  changeWindowAttributes(display, id, OVERRIDE_REDIRECT, { ...NO_CHANGES, override_redirect: 1 });
  sync(display, 0);
}
