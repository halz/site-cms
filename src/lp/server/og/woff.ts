import { inflateSync } from "node:zlib";

// WOFF の書体を読む(外へは通信しない)。WOFF の表を zlib で展開し、head・hhea・hmtx・cmap(形式 4・12)だけを読む。
// server-only を付けないのは、書体の cmap と判定を照らすテスト(Vitest・Playwright)からも読むため(読むだけで、描かない)。

export type OgFontMetrics = { cmap: Map<number, number>; widthOf: (codePoint: number) => number };

/** WOFF のバイト列から、字の一覧(コードポイント → グリフ番号)と、字の幅(倍率)を読む */
export function parseWoff(data: Uint8Array): OgFontMetrics {
  const buf = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  if (buf.toString("latin1", 0, 4) !== "wOFF") throw new Error("WOFF ではありません");
  const num = buf.readUInt16BE(12);
  const tables = new Map<string, Buffer>();
  for (let i = 0; i < num; i++) {
    const o = 44 + i * 20;
    const tag = buf.toString("latin1", o, o + 4);
    const off = buf.readUInt32BE(o + 4);
    const comp = buf.readUInt32BE(o + 8);
    const orig = buf.readUInt32BE(o + 12);
    const raw = buf.subarray(off, off + comp);
    tables.set(tag, comp < orig ? inflateSync(raw) : raw);
  }
  const need = (t: string) => {
    const v = tables.get(t);
    if (!v) throw new Error(`書体に ${t} がありません`);
    return v;
  };
  const upm = need("head").readUInt16BE(18);
  const hhea = need("hhea");
  const nh = hhea.readUInt16BE(34);
  const hmtx = need("hmtx");
  const advance = (gid: number) => hmtx.readUInt16BE(Math.min(gid, nh - 1) * 4);

  const cmapTable = need("cmap");
  const count = cmapTable.readUInt16BE(2);
  const subs: { platform: number; enc: number; off: number }[] = [];
  for (let i = 0; i < count; i++) subs.push({ platform: cmapTable.readUInt16BE(4 + i * 8), enc: cmapTable.readUInt16BE(6 + i * 8), off: cmapTable.readUInt32BE(8 + i * 8) });
  // 全部の Unicode の字が入る形式 12(Windows 3,10 か Unicode 0,4・0,6)を使う。無ければ BMP の形式 4(3,1)
  const sub = subs.find((s) => (s.platform === 3 && s.enc === 10) || (s.platform === 0 && (s.enc === 4 || s.enc === 6))) ?? subs.find((s) => s.platform === 3 && s.enc === 1) ?? subs.find((s) => s.platform === 0);
  if (!sub) throw new Error("書体に Unicode の cmap がありません");
  const t = cmapTable.subarray(sub.off);
  const format = t.readUInt16BE(0);
  const cmap = new Map<number, number>();
  if (format === 12) {
    const groups = t.readUInt32BE(12);
    for (let g = 0; g < groups; g++) {
      const o = 16 + g * 12;
      const start = t.readUInt32BE(o);
      const end = t.readUInt32BE(o + 4);
      const gid = t.readUInt32BE(o + 8);
      for (let c = start; c <= end; c++) cmap.set(c, gid + (c - start));
    }
  } else if (format === 4) {
    const segX2 = t.readUInt16BE(6);
    const seg = segX2 / 2;
    const endO = 14;
    const startO = endO + segX2 + 2;
    const deltaO = startO + segX2;
    const rangeO = deltaO + segX2;
    for (let s = 0; s < seg; s++) {
      const end = t.readUInt16BE(endO + s * 2);
      const start = t.readUInt16BE(startO + s * 2);
      const delta = t.readInt16BE(deltaO + s * 2);
      const ro = t.readUInt16BE(rangeO + s * 2);
      for (let c = start; c <= end && c !== 0xffff; c++) {
        let gid: number;
        if (ro === 0) gid = (c + delta) & 0xffff;
        else {
          const g = t.readUInt16BE(rangeO + s * 2 + ro + (c - start) * 2);
          gid = g === 0 ? 0 : (g + delta) & 0xffff;
        }
        if (gid) cmap.set(c, gid);
      }
    }
  } else throw new Error(`cmap の形式 ${format} は読めません`);

  const widthOf = (cp: number) => {
    const gid = cmap.get(cp);
    return gid === undefined ? 1 : advance(gid) / upm; // 書体にない字は 1 倍(広めに見積もる)
  };
  return { cmap, widthOf };
}

