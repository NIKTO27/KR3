/**
 * Генерация PNG-иконок для PWA (минимальный валидный PNG без внешних зависимостей).
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, '..', 'pwa', 'icons');

// Steam-подобная палитра: тёмно-синий + акцент
const COLORS = {
  bg: [27, 40, 56],
  accent: [102, 192, 244],
};

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type);
  const crcBuf = Buffer.alloc(4);
  const crcData = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(crcData));
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createPng(size) {
  const { bg, accent } = COLORS;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.32;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const i = rowStart + 1 + x * 4;
      const dx = x - cx;
      const dy = y - cy;
      const inCircle = dx * dx + dy * dy <= r * r;
      const [r8, g8, b8] = inCircle ? accent : bg;
      raw[i] = r8;
      raw[i + 1] = g8;
      raw[i + 2] = b8;
      raw[i + 3] = 255;
    }
  }

  const compressed = zlib.deflateSync(raw);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const sizes = [16, 32, 48, 64, 128, 152, 192, 256, 512];
fs.mkdirSync(OUT, { recursive: true });

for (const size of sizes) {
  const name = size === 152 ? 'icon-152x152.png' : `favicon-${size}x${size}.png`;
  fs.writeFileSync(path.join(OUT, name), createPng(size));
}

fs.writeFileSync(path.join(OUT, 'favicon.ico'), createPng(32));
console.log('Icons generated in', OUT);
