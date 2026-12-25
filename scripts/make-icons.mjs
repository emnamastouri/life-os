// Draws the icons of the app (public/*.png and favicon.svg) from one list of shapes, without any dependency.
// Run it again only after changing the drawing: npm run icons
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const BACKGROUND = '#cf1b6c';
/** Three blocks of a day planner, on a 100 x 100 grid. */
const BLOCKS = [
  { x: 24, y: 27, w: 34, h: 12, color: '#ffffff' },
  { x: 38, y: 44, w: 38, h: 12, color: '#5c1240' },
  { x: 24, y: 61, w: 24, h: 12, color: '#ffbcd6' },
];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function insideRounded(px, py, { x, y, w, h }, r) {
  const dx = Math.max(x + r - px, px - (x + w - r), 0);
  const dy = Math.max(y + r - py, py - (y + h - r), 0);
  return px >= x && px <= x + w && py >= y && py <= y + h && dx * dx + dy * dy <= r * r;
}

/** `radius` rounds the background; `zoom` shrinks the drawing inside the safe area of maskable icons. */
function draw(size, { radius, zoom }) {
  const samples = 4;
  const pixels = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let [r, g, b, a] = [0, 0, 0, 0];
      for (let s = 0; s < samples * samples; s++) {
        const px = ((x + ((s % samples) + 0.5) / samples) / size) * 100;
        const py = ((y + (Math.floor(s / samples) + 0.5) / samples) / size) * 100;
        if (!insideRounded(px, py, { x: 0, y: 0, w: 100, h: 100 }, radius)) continue;
        const [ix, iy] = [(px - 50) / zoom + 50, (py - 50) / zoom + 50];
        const block = BLOCKS.find((shape) => insideRounded(ix, iy, shape, 4));
        const color = rgb(block?.color ?? BACKGROUND);
        r += color[0];
        g += color[1];
        b += color[2];
        a++;
      }
      const offset = y * (size * 4 + 1) + 1 + x * 4;
      if (a > 0) pixels.set([r / a, g / a, b / a, (a / samples ** 2) * 255].map(Math.round), offset);
    }
  }
  return png(size, pixels);
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  let crc = 0xffffffff;
  for (const byte of body) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, body.length + 4);
  return out;
}

function png(size, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = (name) => new URL(`../public/${name}`, import.meta.url);
writeFileSync(out('icon-192.png'), draw(192, { radius: 22, zoom: 1.15 }));
writeFileSync(out('icon-512.png'), draw(512, { radius: 22, zoom: 1.15 }));
writeFileSync(out('icon-maskable-512.png'), draw(512, { radius: 0, zoom: 0.95 }));
writeFileSync(out('apple-touch-icon.png'), draw(180, { radius: 0, zoom: 1.1 }));

const rects = BLOCKS.map(
  ({ x, y, w, h, color }) => `  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${color}" />`,
).join('\n');
writeFileSync(
  out('favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="22" fill="${BACKGROUND}" />
  <g transform="translate(-10 -10) scale(1.2)">
${rects.replace(/^/gm, '  ')}
  </g>
</svg>
`,
);
