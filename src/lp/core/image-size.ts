// 画像(JPEG・PNG・WebP)の幅と高さを、ファイルの先頭のバイト列から読む(純関数)。読めなければ null。
// シェアしたときの画像の og:image:width / height と、ロゴが 112×112 以上かの判定に使う

export type ImageSize = { width: number; height: number };

const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u32be = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const u16le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u24le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.slice(from, to));
const ok = (width: number, height: number): ImageSize | null => (width > 0 && height > 0 && width <= 65535 && height <= 65535 ? { width, height } : null);

function pngSize(b: Uint8Array): ImageSize | null {
  // 先頭 8 バイトの印のあと、最初のチャンクが IHDR(幅・高さ)
  if (b.length < 24 || ascii(b, 12, 16) !== "IHDR") return null;
  return ok(u32be(b, 16), u32be(b, 20));
}

function jpegSize(b: Uint8Array): ImageSize | null {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) {
      i++;
      continue;
    }
    const m = b[i + 1];
    if (m === 0xff) {
      i++;
      continue;
    }
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
      i += 2;
      continue;
    }
    const len = u16be(b, i + 2);
    // SOF0〜SOF15(DHT・JPG・DAC を除く)に、高さ・幅がある
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return ok(u16be(b, i + 7), u16be(b, i + 5));
    if (len < 2) return null;
    i += 2 + len;
  }
  return null;
}

function webpSize(b: Uint8Array): ImageSize | null {
  if (b.length < 30) return null;
  const kind = ascii(b, 12, 16);
  if (kind === "VP8X") return ok(u24le(b, 24) + 1, u24le(b, 27) + 1);
  if (kind === "VP8 ") return ok(u16le(b, 26) & 0x3fff, u16le(b, 28) & 0x3fff);
  if (kind === "VP8L" && b[20] === 0x2f) {
    const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
    return ok((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
  }
  return null;
}

export function imageSize(b: Uint8Array): ImageSize | null {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50) return pngSize(b);
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) return jpegSize(b);
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP") return webpSize(b);
  return null;
}
