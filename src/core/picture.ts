// Pictures of the screen. Coordinates in the readers are for a 2000x1125 screen ("layout units") and get scaled.
import { byteAt } from './util.ts';

/** Raw RGB bytes, row by row. */
export interface Pixels {
  readonly w: number;
  readonly h: number;
  readonly d: Buffer;
}
export interface Picture extends Pixels {
  /** Screen pixels per layout unit. */
  readonly s: number;
}
export type Rgb = readonly [r: number, g: number, b: number];

export const image = (w: number, h: number, d: Buffer): Picture => ({ w, h, d, s: w / 2000 });

/** The colour at a place; NaN outside the picture. */
export function colourAt(im: Pixels, x: number, y: number): Rgb {
  const i = 3 * (Math.trunc(y) * im.w + Math.trunc(x));
  return [byteAt(im.d, i), byteAt(im.d, i + 1), byteAt(im.d, i + 2)];
}
export function isNear(im: Pixels, x: number, y: number, [r, g, b]: Rgb, by: number): boolean {
  const i = 3 * (Math.trunc(y) * im.w + Math.trunc(x));
  return (
    Math.abs(byteAt(im.d, i) - r) <= by &&
    Math.abs(byteAt(im.d, i + 1) - g) <= by &&
    Math.abs(byteAt(im.d, i + 2) - b) <= by
  );
}

/** The green of the bar with a panel's title. */
export const HEADER: Rgb = [42, 73, 61];
export const isHeader = (im: Pixels, x: number, y: number) => isNear(im, x, y, HEADER, 6);

export interface Bar {
  top: number;
  bottom: number;
  mid: number;
}
/** Where a vertical line crosses the bar with a panel's title, in pixels. */
export function headerAt(im: Picture, xRef: number, y0: number, y1: number): Bar | null {
  const x = xRef * im.s;
  let start = -1;
  for (let y = Math.trunc(y0 * im.s); y <= y1 * im.s; y++) {
    const on = isHeader(im, x, y);
    if (on && start < 0) start = y;
    if (on || start < 0) continue;
    if (y - start > 40 * im.s) return { top: start, bottom: y, mid: (start + y) / 2 };
    start = -1;
  }
  return null;
}
