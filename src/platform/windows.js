'use strict';
// Windows: finds the game by its program name and copies its part of the screen with GDI.
const koffi = require('koffi');
const path = require('path');

const user32 = koffi.load('user32.dll'), gdi32 = koffi.load('gdi32.dll'), kernel32 = koffi.load('kernel32.dll');
koffi.struct('RECT', { left: 'int32_t', top: 'int32_t', right: 'int32_t', bottom: 'int32_t' });
koffi.struct('POINT', { x: 'int32_t', y: 'int32_t' });
koffi.struct('BITMAPINFOHEADER', {
  biSize: 'uint32_t', biWidth: 'int32_t', biHeight: 'int32_t', biPlanes: 'uint16_t', biBitCount: 'uint16_t', biCompression: 'uint32_t',
  biSizeImage: 'uint32_t', biXPelsPerMeter: 'int32_t', biYPelsPerMeter: 'int32_t', biClrUsed: 'uint32_t', biClrImportant: 'uint32_t',
});
// Handles are plain numbers here: size_t.
const W = {
  foreground: user32.func('size_t __stdcall GetForegroundWindow()'),
  iconic: user32.func('int __stdcall IsIconic(size_t w)'),
  pid: user32.func('uint32_t __stdcall GetWindowThreadProcessId(size_t w, _Out_ uint32_t *pid)'),
  client: user32.func('int __stdcall GetClientRect(size_t w, _Out_ RECT *r)'),
  toScreen: user32.func('int __stdcall ClientToScreen(size_t w, _Inout_ POINT *p)'),
  getDC: user32.func('size_t __stdcall GetDC(size_t w)'),
  releaseDC: user32.func('int __stdcall ReleaseDC(size_t w, size_t dc)'),
  open: kernel32.func('size_t __stdcall OpenProcess(uint32_t access, int inherit, uint32_t pid)'),
  close: kernel32.func('int __stdcall CloseHandle(size_t h)'),
  exe: kernel32.func('int __stdcall QueryFullProcessImageNameW(size_t h, uint32_t flags, _Out_ uint8_t *name, _Inout_ uint32_t *size)'),
  memDC: gdi32.func('size_t __stdcall CreateCompatibleDC(size_t dc)'),
  bitmap: gdi32.func('size_t __stdcall CreateCompatibleBitmap(size_t dc, int w, int h)'),
  select: gdi32.func('size_t __stdcall SelectObject(size_t dc, size_t o)'),
  blit: gdi32.func('int __stdcall BitBlt(size_t dc, int x, int y, int w, int h, size_t src, int sx, int sy, uint32_t op)'),
  bits: gdi32.func('int __stdcall GetDIBits(size_t dc, size_t bmp, uint32_t start, uint32_t lines, _Out_ uint8_t *bits, _Inout_ BITMAPINFOHEADER *info, uint32_t usage)'),
  freeObject: gdi32.func('int __stdcall DeleteObject(size_t o)'),
  freeDC: gdi32.func('int __stdcall DeleteDC(size_t dc)'),
};
// Real pixels on scaled displays (per-monitor aware, v2). Older Windows 10 builds don't have it.
try { user32.func('int __stdcall SetProcessDpiAwarenessContext(intptr_t c)')(-4); } catch { /* keep the default */ }

const SRCCOPY = 0x00cc0020, QUERY_LIMITED = 0x1000;
let known = { pid: 0, name: '' };
function programName(pid) {
  if (pid === known.pid) return known.name;
  let name = ''; const h = W.open(QUERY_LIMITED, 0, pid);
  if (Number(h)) { const buf = Buffer.alloc(2048), size = [1024]; if (W.exe(h, 0, buf, size)) name = path.win32.basename(buf.toString('utf16le', 0, size[0] * 2)); W.close(h); }
  known = { pid, name }; return name;
}

/** The game's window when it is the one being used, as {id, x, y, w, h}; otherwise null. */
function findGame(match) {
  const id = W.foreground(); if (!Number(id) || W.iconic(id)) return null;
  const pid = [0]; W.pid(id, pid); if (!match.test(programName(pid[0]))) return null;
  const r = {}, p = { x: 0, y: 0 }; if (!W.client(id, r) || !W.toScreen(id, p) || r.right < 1 || r.bottom < 1) return null;
  return { id, x: p.x, y: p.y, w: r.right, h: r.bottom };
}

/** Part of the game's window as {w, h, d}, d = RGB bytes; null if it can't be read. */
function grab(game, x, y, w, h) {
  const screen = W.getDC(0), mem = W.memDC(screen), bmp = W.bitmap(screen, w, h), old = W.select(mem, bmp);
  try {
    if (!W.blit(mem, 0, 0, w, h, screen, game.x + x, game.y + y, SRCCOPY)) return null;
    const src = Buffer.allocUnsafe(w * h * 4), info = { biSize: 40, biWidth: w, biHeight: -h, biPlanes: 1, biBitCount: 32, biCompression: 0, biSizeImage: 0, biXPelsPerMeter: 0, biYPelsPerMeter: 0, biClrUsed: 0, biClrImportant: 0 };
    W.select(mem, old); if (W.bits(mem, bmp, 0, h, src, info, 0) !== h) return null;
    const d = Buffer.allocUnsafe(w * h * 3); for (let s = 0, q = 0; s < src.length; s += 4) { d[q++] = src[s + 2]; d[q++] = src[s + 1]; d[q++] = src[s]; }
    return { w, h, d };
  } finally { W.select(mem, old); W.freeObject(bmp); W.freeDC(mem); W.releaseDC(0, screen); }
}
const prepareOverlay = () => {}; // always-on-top is enough here
module.exports = { findGame, grab, prepareOverlay };
