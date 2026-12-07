/**
 * Minimal Radiance (.hdr, RGBE) decoder for the asset pipeline.
 * Supports the "new" run-length encoded scanlines used by virtually every
 * modern HDRI as well as flat (uncompressed) scanlines.
 */
import { readFileSync } from 'node:fs';

export function readHdr(path) {
  const buf = readFileSync(path);
  let pos = 0;
  const line = () => {
    let s = '';
    while (pos < buf.length && buf[pos] !== 0x0a) s += String.fromCharCode(buf[pos++]);
    pos++;
    return s;
  };
  const first = line();
  if (!first.startsWith('#?')) throw new Error(`${path}: not a Radiance file`);
  for (let l = line(); l.trim() !== ''; l = line()) {
    if (l.startsWith('FORMAT=') && !l.includes('32-bit_rle_rgbe')) throw new Error(`${path}: unsupported ${l}`);
  }
  const dims = line().trim().split(/\s+/);
  if (dims[0] !== '-Y' || dims[2] !== '+X') throw new Error(`${path}: unsupported orientation ${dims.join(' ')}`);
  const height = Number(dims[1]);
  const width = Number(dims[3]);
  const data = new Float32Array(width * height * 3);
  const scan = new Uint8Array(width * 4);
  for (let y = 0; y < height; y++) {
    if (buf[pos] === 2 && buf[pos + 1] === 2 && ((buf[pos + 2] << 8) | buf[pos + 3]) === width && width >= 8 && width < 32768) {
      pos += 4;
      for (let c = 0; c < 4; c++) {
        let x = 0;
        while (x < width) {
          let count = buf[pos++];
          if (count > 128) {
            count -= 128;
            const v = buf[pos++];
            for (let i = 0; i < count; i++) scan[(x++) * 4 + c] = v;
          } else {
            for (let i = 0; i < count; i++) scan[(x++) * 4 + c] = buf[pos++];
          }
        }
      }
    } else {
      for (let x = 0; x < width; x++) for (let c = 0; c < 4; c++) scan[x * 4 + c] = buf[pos++];
    }
    for (let x = 0; x < width; x++) {
      const e = scan[x * 4 + 3];
      const f = e ? Math.pow(2, e - 136) : 0;
      const o = (y * width + x) * 3;
      data[o] = scan[x * 4] * f;
      data[o + 1] = scan[x * 4 + 1] * f;
      data[o + 2] = scan[x * 4 + 2] * f;
    }
  }
  return { width, height, data };
}

export const luminance = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
