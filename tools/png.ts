// Writes PNG files without any packages.
import zlib from 'node:zlib';

function chunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const [length, check] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(data.length);
  check.writeUInt32BE(zlib.crc32(body));
  return Buffer.concat([length, body, check]);
}
/** each: bytes per pixel, 3 for RGB or 4 for RGBA. */
export function png(w: number, h: number, each: 3 | 4, pixels: Buffer): Buffer {
  const row = w * each;
  const lines = Buffer.alloc((row + 1) * h); // every line starts with a 0: stored as it is
  for (let y = 0; y < h; y++) pixels.copy(lines, y * (row + 1) + 1, y * row, (y + 1) * row);
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, each === 4 ? 6 : 2], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('IDAT', zlib.deflateSync(lines, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
