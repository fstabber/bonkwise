// Windows: finds the game by its program name and copies its part of the screen with GDI.
import path from 'node:path';

import koffi from 'koffi';

import type { Pixels } from '../core/picture.ts';
import { byteAt } from '../core/util.ts';
import { declare } from './native.ts';
import type { Handle } from './native.ts';
import type { GameWindow } from './platform.ts';

const user32 = koffi.load('user32.dll');
const gdi32 = koffi.load('gdi32.dll');
const kernel32 = koffi.load('kernel32.dll');

koffi.struct('RECT', { left: 'int32_t', top: 'int32_t', right: 'int32_t', bottom: 'int32_t' });
interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
koffi.struct('POINT', { x: 'int32_t', y: 'int32_t' });
interface Point {
  x: number;
  y: number;
}
koffi.struct('BITMAPINFOHEADER', {
  biSize: 'uint32_t',
  biWidth: 'int32_t',
  biHeight: 'int32_t',
  biPlanes: 'uint16_t',
  biBitCount: 'uint16_t',
  biCompression: 'uint32_t',
  biSizeImage: 'uint32_t',
  biXPelsPerMeter: 'int32_t',
  biYPelsPerMeter: 'int32_t',
  biClrUsed: 'uint32_t',
  biClrImportant: 'uint32_t',
});
interface BitmapInfo {
  biSize: number;
  biWidth: number;
  biHeight: number;
  biPlanes: number;
  biBitCount: number;
  biCompression: number;
  biSizeImage: number;
  biXPelsPerMeter: number;
  biYPelsPerMeter: number;
  biClrUsed: number;
  biClrImportant: number;
}

// Handles are plain numbers here: size_t. Functions that answer int say 0 when they fail.
const getForegroundWindow = declare<() => Handle>(user32, 'size_t __stdcall GetForegroundWindow()');
const isIconic = declare<(w: Handle) => number>(user32, 'int __stdcall IsIconic(size_t w)');
const getProcessId = declare<(w: Handle, pid: [number]) => number>(
  user32,
  'uint32_t __stdcall GetWindowThreadProcessId(size_t w, _Out_ uint32_t *pid)',
);
const getClientRect = declare<(w: Handle, r: Rect) => number>(
  user32,
  'int __stdcall GetClientRect(size_t w, _Out_ RECT *r)',
);
const clientToScreen = declare<(w: Handle, p: Point) => number>(
  user32,
  'int __stdcall ClientToScreen(size_t w, _Inout_ POINT *p)',
);
const getDC = declare<(w: Handle) => Handle>(user32, 'size_t __stdcall GetDC(size_t w)');
const releaseDC = declare<(w: Handle, dc: Handle) => number>(
  user32,
  'int __stdcall ReleaseDC(size_t w, size_t dc)',
);
const openProcess = declare<(access: number, inherit: number, pid: number) => Handle>(
  kernel32,
  'size_t __stdcall OpenProcess(uint32_t access, int inherit, uint32_t pid)',
);
const closeHandle = declare<(h: Handle) => number>(kernel32, 'int __stdcall CloseHandle(size_t h)');
const getProgram = declare<(h: Handle, flags: number, name: Buffer, size: [number]) => number>(
  kernel32,
  'int __stdcall QueryFullProcessImageNameW(size_t h, uint32_t flags, _Out_ uint8_t *name, _Inout_ uint32_t *size)',
);
const createMemoryDC = declare<(dc: Handle) => Handle>(
  gdi32,
  'size_t __stdcall CreateCompatibleDC(size_t dc)',
);
const createBitmap = declare<(dc: Handle, w: number, h: number) => Handle>(
  gdi32,
  'size_t __stdcall CreateCompatibleBitmap(size_t dc, int w, int h)',
);
const selectObject = declare<(dc: Handle, o: Handle) => Handle>(
  gdi32,
  'size_t __stdcall SelectObject(size_t dc, size_t o)',
);
const bitBlt = declare<
  (
    dc: Handle,
    x: number,
    y: number,
    w: number,
    h: number,
    from: Handle,
    fromX: number,
    fromY: number,
    how: number,
  ) => number
>(
  gdi32,
  'int __stdcall BitBlt(size_t dc, int x, int y, int w, int h, size_t src, int sx, int sy, uint32_t op)',
);
const getBits = declare<
  (
    dc: Handle,
    bitmap: Handle,
    start: number,
    lines: number,
    bits: Buffer,
    info: BitmapInfo,
    usage: number,
  ) => number
>(
  gdi32,
  'int __stdcall GetDIBits(size_t dc, size_t bmp, uint32_t start, uint32_t lines, _Out_ uint8_t *bits, _Inout_ BITMAPINFOHEADER *info, uint32_t usage)',
);
const deleteObject = declare<(o: Handle) => number>(gdi32, 'int __stdcall DeleteObject(size_t o)');
const deleteDC = declare<(dc: Handle) => number>(gdi32, 'int __stdcall DeleteDC(size_t dc)');

try {
  // Real pixels on scaled displays (per-monitor aware, v2)
  declare<(context: number) => number>(
    user32,
    'int __stdcall SetProcessDpiAwarenessContext(intptr_t c)',
  )(-4);
} catch {
  // older Windows 10 builds don't have it: keep the default
}

const SRCCOPY = 0x00cc0020;
const QUERY_LIMITED = 0x1000;

let known = { pid: 0, name: '' };
function programName(pid: number): string {
  if (pid === known.pid) return known.name;
  let name = '';
  const process = openProcess(QUERY_LIMITED, 0, pid);
  if (Number(process)) {
    const buffer = Buffer.alloc(2048);
    const size: [number] = [buffer.length / 2];
    if (getProgram(process, 0, buffer, size))
      name = path.win32.basename(buffer.toString('utf16le', 0, size[0] * 2));
    closeHandle(process);
  }
  known = { pid, name };
  return name;
}

export function findGame(match: RegExp): GameWindow | null {
  const id = getForegroundWindow();
  if (!Number(id) || isIconic(id)) return null;
  const pid: [number] = [0];
  getProcessId(id, pid);
  if (!match.test(programName(pid[0]))) return null;
  const r: Rect = { left: 0, top: 0, right: 0, bottom: 0 };
  const p: Point = { x: 0, y: 0 };
  if (!getClientRect(id, r) || !clientToScreen(id, p) || r.right < 1 || r.bottom < 1) return null;
  return { id: Number(id), x: p.x, y: p.y, w: r.right, h: r.bottom };
}

export function grab(game: GameWindow, x: number, y: number, w: number, h: number): Pixels | null {
  const screen = getDC(0);
  const memory = createMemoryDC(screen);
  const bitmap = createBitmap(screen, w, h);
  const before = selectObject(memory, bitmap);
  try {
    if (!bitBlt(memory, 0, 0, w, h, screen, game.x + x, game.y + y, SRCCOPY)) return null;
    selectObject(memory, before); // a bitmap can't be read while it is in use
    const bits = Buffer.allocUnsafe(w * h * 4);
    const info: BitmapInfo = {
      biSize: 40,
      biWidth: w,
      biHeight: -h, // top row first
      biPlanes: 1,
      biBitCount: 32,
      biCompression: 0,
      biSizeImage: 0,
      biXPelsPerMeter: 0,
      biYPelsPerMeter: 0,
      biClrUsed: 0,
      biClrImportant: 0,
    };
    if (getBits(memory, bitmap, 0, h, bits, info, 0) !== h) return null;
    const d = Buffer.allocUnsafe(w * h * 3);
    for (let from = 0, to = 0; from < bits.length; from += 4) {
      d[to++] = byteAt(bits, from + 2);
      d[to++] = byteAt(bits, from + 1);
      d[to++] = byteAt(bits, from);
    }
    return { w, h, d };
  } finally {
    selectObject(memory, before);
    deleteObject(bitmap);
    deleteDC(memory);
    releaseDC(0, screen);
  }
}

export function prepareOverlay(): void {
  // always-on-top is enough here
}
