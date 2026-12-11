import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { ogCoveredCode } from "@/lp/core/seo-og";
import { OG_FONT_GLYPH_COUNT } from "@/lp/core/seo-og-coverage";
import { parseWoff } from "../og/woff";

const OG_FONT_FILE = "src/lp/server/og/NotoSansJP-Bold-subset.woff";

const file = readFileSync(path.join(process.cwd(), OG_FONT_FILE));
const font = parseWoff(file);

describe("同梱の書体と「描ける字」の判定", () => {
  it("書体の cmap の字の数が、判定の表の字の数と同じ", () => {
    expect(font.cmap.size).toBe(OG_FONT_GLYPH_COUNT);
  });
  it("全コードポイント(U+0000〜10FFFF)で、判定と書体の cmap が 1 字ずつ一致する", () => {
    const wrong: string[] = [];
    for (let c = 0; c <= 0x10ffff; c++) if (ogCoveredCode(c) !== font.cmap.has(c)) wrong.push(c.toString(16));
    expect(wrong).toEqual([]);
  });
  it("ラテン文字(é)・人名の異体字(𠮷・髙・﨑)・一般の記号が入っている。制御文字は入っていない", () => {
    for (const ch of "éÉñüßÿ𠮷髙﨑’“”–•™©®€♪★…ー〜") expect(font.cmap.has(ch.codePointAt(0)!), ch).toBe(true);
    expect(font.cmap.has(0x0a)).toBe(false);
    expect(font.cmap.has(0x1f370)).toBe(false); // 絵文字
  });
  it("字の幅: 全角は 1 倍、英数字は 1 倍より狭い", () => {
    expect(font.widthOf("あ".codePointAt(0)!)).toBeCloseTo(1, 1);
    expect(font.widthOf("i".codePointAt(0)!)).toBeLessThan(0.5);
    expect(font.widthOf("W".codePointAt(0)!)).toBeLessThan(1.1);
  });
  it("README の書体の大きさ・sha256 が、同梱の書体と合っている", () => {
    const readme = readFileSync(path.join(process.cwd(), "src/lp/server/og/README.md"), "utf8");
    expect(readme).toContain(createHash("sha256").update(file).digest("hex"));
    expect(readme).toContain(`${file.length.toLocaleString("en-US")} バイト`);
    expect(readme).toContain(`${OG_FONT_GLYPH_COUNT.toLocaleString("en-US")} 字`);
    expect(file.length).toBeLessThan(6 * 1024 * 1024);
  });
});
