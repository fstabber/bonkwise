'use strict';
// Linux: finds and reads the game's window through X11. Megabonk is an X11 program, native or Proton, so this also
// works on Wayland desktops (through XWayland). Only the game's own window is ever read.
const koffi = require('koffi');

const lib = koffi.load('libX11.so.6');
const Display = koffi.opaque('Display');
koffi.struct('XWindowAttributes', {
  x: 'int', y: 'int', width: 'int', height: 'int', border_width: 'int', depth: 'int', visual: 'void *', root: 'unsigned long',
  class: 'int', bit_gravity: 'int', win_gravity: 'int', backing_store: 'int', backing_planes: 'unsigned long', backing_pixel: 'unsigned long',
  save_under: 'int', colormap: 'unsigned long', map_installed: 'int', map_state: 'int', all_event_masks: 'long', your_event_mask: 'long',
  do_not_propagate_mask: 'long', override_redirect: 'int', screen: 'void *',
});
koffi.struct('XImage', {
  width: 'int', height: 'int', xoffset: 'int', format: 'int', data: 'void *', byte_order: 'int', bitmap_unit: 'int', bitmap_bit_order: 'int',
  bitmap_pad: 'int', depth: 'int', bytes_per_line: 'int', bits_per_pixel: 'int', red_mask: 'unsigned long', green_mask: 'unsigned long', blue_mask: 'unsigned long',
});
koffi.struct('XSetWindowAttributes', {
  background_pixmap: 'unsigned long', background_pixel: 'unsigned long', border_pixmap: 'unsigned long', border_pixel: 'unsigned long', bit_gravity: 'int', win_gravity: 'int',
  backing_store: 'int', backing_planes: 'unsigned long', backing_pixel: 'unsigned long', save_under: 'int', event_mask: 'long', do_not_propagate_mask: 'long', override_redirect: 'int', colormap: 'unsigned long', cursor: 'unsigned long',
});
const X = {
  open: lib.func('Display *XOpenDisplay(const char *name)'),
  root: lib.func('unsigned long XDefaultRootWindow(Display *d)'),
  atom: lib.func('unsigned long XInternAtom(Display *d, const char *name, int only_if_exists)'),
  prop: lib.func('int XGetWindowProperty(Display *d, unsigned long w, unsigned long prop, long off, long len, int del, unsigned long type, _Out_ unsigned long *rtype, _Out_ int *fmt, _Out_ unsigned long *n, _Out_ unsigned long *left, _Out_ void **data)'),
  attrs: lib.func('int XGetWindowAttributes(Display *d, unsigned long w, _Out_ XWindowAttributes *a)'),
  translate: lib.func('int XTranslateCoordinates(Display *d, unsigned long src, unsigned long dst, int x, int y, _Out_ int *dx, _Out_ int *dy, _Out_ unsigned long *child)'),
  image: lib.func('XImage *XGetImage(Display *d, unsigned long w, int x, int y, unsigned int width, unsigned int height, unsigned long planes, int format)'),
  destroy: lib.func('int XDestroyImage(XImage *i)'),
  free: lib.func('int XFree(void *p)'),
  change: lib.func('int XChangeWindowAttributes(Display *d, unsigned long w, unsigned long mask, XSetWindowAttributes *a)'),
  sync: lib.func('int XSync(Display *d, int discard)'),
};
// Without a handler Xlib ends the whole program when a window closes at the wrong moment.
const onError = koffi.register(() => 0, koffi.pointer(koffi.proto('int XErrorHandler(Display *d, void *event)')));
lib.func('void *XSetErrorHandler(XErrorHandler *h)')(onError);

const dpy = X.open(null);
if (!dpy) throw new Error('No X11 display found. On Wayland, XWayland has to be enabled.');
const root = X.root(dpy), ACTIVE = X.atom(dpy, '_NET_ACTIVE_WINDOW', 0);
const WM_CLASS = 67, ZPIXMAP = 2, VIEWABLE = 2;

function property(w, atom, count) {
  const type = [0], fmt = [0], n = [0], left = [0], data = [null];
  if (X.prop(dpy, w, atom, 0, count, 0, 0, type, fmt, n, left, data) !== 0 || !data[0]) return null;
  const out = Number(n[0]) ? (fmt[0] === 32 ? koffi.decode(data[0], 'unsigned long', Number(n[0])) : Buffer.from(koffi.decode(data[0], 'uint8_t', Number(n[0]))).toString('latin1')) : null;
  X.free(data[0]); return out;
}

/** The game's window when it is the one being used, as {id, x, y, w, h}; otherwise null. */
function findGame(match) {
  const active = property(root, ACTIVE, 1); if (!active || !Number(active[0])) return null;
  const id = Number(active[0]); if (!match.test(property(id, WM_CLASS, 64) || '')) return null; // the class, not the title: a browser tab can be called Megabonk
  const a = {}; if (!X.attrs(dpy, id, a) || a.map_state !== VIEWABLE) return null;
  const x = [0], y = [0], child = [0]; X.translate(dpy, id, root, 0, 0, x, y, child);
  return { id, x: x[0], y: y[0], w: a.width, h: a.height };
}

/** Part of the game's window as {w, h, d}, d = RGB bytes; null if it can't be read. */
function grab(game, x, y, w, h) {
  const p = X.image(dpy, game.id, x, y, w, h, 0xffffff, ZPIXMAP); if (!p) return null;
  try {
    const i = koffi.decode(p, 'XImage'); if (i.bits_per_pixel !== 32) return null;
    const src = koffi.decode(i.data, 'uint8_t', i.bytes_per_line * h), d = Buffer.allocUnsafe(w * h * 3);
    for (let r = 0, q = 0; r < h; r++) for (let s = r * i.bytes_per_line, e = s + w * 4; s < e; s += 4) { d[q++] = src[s + 2]; d[q++] = src[s + 1]; d[q++] = src[s]; }
    return { w, h, d };
  } finally { X.destroy(p); }
}
/** Marks our window as an overlay before it is first shown: the desktop then leaves its place alone and keeps it above full-screen windows. */
function prepareOverlay(id) {
  const none = { background_pixmap: 0, background_pixel: 0, border_pixmap: 0, border_pixel: 0, bit_gravity: 0, win_gravity: 0, backing_store: 0, backing_planes: 0, backing_pixel: 0, save_under: 0, event_mask: 0, do_not_propagate_mask: 0, colormap: 0, cursor: 0 };
  X.change(dpy, id, 1 << 9 /* CWOverrideRedirect */, { ...none, override_redirect: 1 }); X.sync(dpy, 0);
}
module.exports = { findGame, grab, prepareOverlay };
