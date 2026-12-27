// Custom Malaysia SST Invoice icon (clean invoice sheet with % badge on deep botanical green).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}

function distSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = (x + 0.5) / n;
      const v = (y + 0.5) / n;
      let color = 0x245443; // deep green background

      // Rounded paper invoice card inside
      const inDoc = u >= 0.25 && u <= 0.75 && v >= 0.18 && v <= 0.82;
      const foldCut = u > 0.61 && v < 0.32 && (u - 0.61) > (v - 0.18);
      if (inDoc && !foldCut) {
        color = 0xf5f3ec;
        // Fold corner flap
        if (u >= 0.61 && v <= 0.32 && Math.abs((u - 0.61) - (v - 0.18)) < 0.025) {
          color = 0xd6d2c4;
        }
        // Invoice lines
        const onLine1 = v >= 0.32 && v <= 0.365 && u >= 0.33 && u <= 0.55;
        const onLine2 = v >= 0.42 && v <= 0.465 && u >= 0.33 && u <= 0.67;
        // Percent mark (%) in bottom half
        const dSlash = distSegment(u, v, 0.39, 0.72, 0.61, 0.54);
        const dDot1 = Math.hypot(u - 0.42, v - 0.57);
        const dDot2 = Math.hypot(u - 0.58, v - 0.69);
        if (onLine1 || onLine2) {
          color = 0x245443;
        } else if (dSlash < 0.026 || dDot1 < 0.042 || dDot2 < 0.042) {
          color = 0xb8862d; // warm gold % accent
        }
      }

      data.writeUIntBE(color, y * (n * 3 + 1) + 1 + x * 3, 3);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
