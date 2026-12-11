import { describe, expect, it } from "vitest";
import { layoutOg, OG_CATCH_MAX, OG_LINE_WIDTH, OG_MAX_TEXT_HEIGHT, OG_NAME_MAX, ogText, type OgWidthOf, wrapLines } from "../seo-og";

// 書体の幅の見積もり(本物の書体の幅での確かめは、ブラウザのテスト tests/browser/seo-og.spec.ts が画像のインクの範囲を測る)
// 全角は 1 倍、半角カナは 0.5、英数字は 0.62(広め。W・M のような広い字は 0.95)
const wide = (c: number) => c >= 0x2e80;
const widthOf: OgWidthOf = (c) => (c === 0x20 ? 0.25 : "WM@".includes(String.fromCodePoint(c)) ? 0.95 : wide(c) ? 1 : 0.62);
const NAMES = {
  n1: "Beauty Salon Lumiere Omotesando Aoyama Store",
  n2: "Hair Salon Lumiere Omotesando Main Store QA fictional shop long name test",
  n3: "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんアイウエオカキクケ",
  n4: "漢字かな交じりの店名".repeat(6),
  n5: "ヘアサロン・ルミエール表参道 本店 Hair&Spa 2nd Avenue QA架空ストア長い名前のテスト用",
  n6: "ab12cd34ef".repeat(6),
  n11: "ビューティーサロン ルミエール 表参道青山店",
};

const lineWidth = (line: string, size: number) => Array.from(line).reduce((s, ch) => s + widthOf(ch.codePointAt(0)!) * size, 0);
const joined = (lines: string[]) => lines.join(" ").replace(/\s+/g, " ");

describe("行に割る", () => {
  it("どの行も幅に収まり、字を 1 字も落とさない(店名 60 字・キャッチコピー 90 字まで)", () => {
    for (const [k, v] of Object.entries(NAMES)) {
      const t = ogText(v, "")!;
      for (const size of [88, 70, 56, 46, 40]) {
        const lines = wrapLines(t.name, size, widthOf);
        for (const l of lines) expect(lineWidth(l, size), `${k} ${size}px`).toBeLessThanOrEqual(OG_LINE_WIDTH);
        expect(lines.join("").replace(/ /g, "")).toBe(t.name.replace(/ /g, ""));
      }
    }
  });
  it("欧文は語の途中で折らない。1 行に入らない長い語だけ字の途中で折る", () => {
    const lines = wrapLines("alpha beta gamma delta", 100, widthOf);
    expect(lines.every((l) => !/^\s|\s$/.test(l))).toBe(true);
    expect(joined(lines)).toBe("alpha beta gamma delta");
    for (const l of lines) for (const w of l.split(" ")) expect(["alpha", "beta", "gamma", "delta"]).toContain(w);
    const long = wrapLines("x".repeat(60), 40, widthOf);
    expect(long.length).toBeGreaterThan(1);
    expect(long.join("")).toBe("x".repeat(60));
  });
  it("行の頭に句読点・閉じかっこが来ない。行の終わりに開きかっこが来ない", () => {
    const text = "あ".repeat(24) + "、いう" + "え".repeat(30) + "「" + "お".repeat(30);
    const lines = wrapLines(text, 40, widthOf);
    for (const l of lines.slice(1)) expect("、。」）").not.toContain(l[0]);
    for (const l of lines) expect("「（").not.toContain(Array.from(l).pop()!);
    expect(lines.join("")).toBe(text);
  });
  it("短い名前は 1 行・今までと同じ大きさ(88・70・56 → 46)", () => {
    expect(layoutOg(ogText("ロタ美容室", "")!, widthOf)).toMatchObject({ nameLines: ["ロタ美容室"], nameSize: 88, catchLines: [] });
    expect(layoutOg(ogText("ロタ美容室", "髪も心も、ほどける場所。")!, widthOf)).toMatchObject({ nameSize: 88, catchSize: 44 });
  });
});

describe("全体の配置", () => {
  const name60 = (c: string) => c.repeat(60);
  const catch90 = (c: string) => c.repeat(90);
  it("店名 60 字 + キャッチコピー 90 字の、どの組み合わせでも、字は全部入り、画像の高さに収まる(下限 店名 40px・キャッチコピー 28px)", () => {
    const names = [...Object.values(NAMES), name60("あ"), name60("W"), name60("a"), "W".repeat(13) + (" " + "W".repeat(13)).repeat(3) + "W".repeat(5), name60("𠮷")];
    const catches = ["", "短い", catch90("い"), catch90("W"), catch90("a"), ("W".repeat(19) + " ").repeat(5).trim(), catch90("Ａ")];
    for (const n of names) {
      for (const c of catches) {
        const t = ogText(n, c)!;
        const lay = layoutOg(t, widthOf);
        expect(lay.nameSize).toBeGreaterThanOrEqual(40);
        expect(lay.catchSize).toBeGreaterThanOrEqual(28);
        expect(lay.height, `${n.slice(0, 12)}/${c.slice(0, 6)}`).toBeLessThanOrEqual(OG_MAX_TEXT_HEIGHT);
        expect(lay.nameLines.join("").replace(/ /g, "")).toBe(t.name.replace(/ /g, ""));
        expect(lay.catchLines.join("").replace(/ /g, "")).toBe(t.catchphrase.replace(/ /g, ""));
        for (const l of lay.nameLines) expect(lineWidth(l, lay.nameSize)).toBeLessThanOrEqual(OG_LINE_WIDTH);
        for (const l of lay.catchLines) expect(lineWidth(l, lay.catchSize)).toBeLessThanOrEqual(OG_LINE_WIDTH);
      }
    }
  });
  it("上限ちょうど(60 字・90 字)は「…」が付かない。超えると、上限の字数で「…」", () => {
    expect(ogText("あ".repeat(OG_NAME_MAX), "い".repeat(OG_CATCH_MAX))).toEqual({ name: "あ".repeat(60), catchphrase: "い".repeat(90) });
    const over = ogText("あ".repeat(61), "い".repeat(91))!;
    expect(Array.from(over.name)).toHaveLength(60);
    expect(over.name.endsWith("…")).toBe(true);
    expect(Array.from(over.catchphrase)).toHaveLength(90);
    expect(over.catchphrase.endsWith("…")).toBe(true);
  });
  it("73 字の英語は 60 字で「…」。全部の語が行に出る", () => {
    const t = ogText(NAMES.n2, "")!;
    expect(Array.from(t.name)).toHaveLength(60);
    const lay = layoutOg(t, widthOf);
    expect(lay.nameLines.join(" ").endsWith("…")).toBe(true);
    expect(lay.nameLines.join(" ")).toBe(t.name);
  });
});
