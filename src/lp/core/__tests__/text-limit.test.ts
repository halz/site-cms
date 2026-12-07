// 文字の直接入力の上限: 画面で入れられる長さと、保存で残る長さを同じにする(黙って切り捨てない)。
// 上限は保存のときの正規化(def.ts)が切る長さを、そのまま調べて使う(数字を二重に持たない)
import { describe, expect, it } from "vitest";
import { LP_SECTION_TYPES, type LpSection, normalizeProps, sectionDef } from "../doc";
import { clampText, getSectionProp, setSectionProp, textLimit } from "../edit";
import { ALL_CASES, richSection } from "./fixtures";

const walk = (o: unknown, p: string, out: string[]) => {
  if (typeof o === "string") out.push(p);
  else if (Array.isArray(o)) o.forEach((x, i) => walk(x, `${p}.${i}`, out));
  else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) walk(v, p ? `${p}.${k}` : k, out);
};
const stringPaths = (s: LpSection) => {
  const out: string[] = [];
  walk(s.props, "", out);
  return out;
};
const withValue = (s: LpSection, path: string, v: string): LpSection => setSectionProp({ sections: [s] } as never, s.id, path, v).sections[0];
const saved = (s: LpSection): LpSection => ({ ...s, props: normalizeProps(s.type, s.props) }) as LpSection;

describe("clampText", () => {
  it("上限ちょうどはそのまま、1 文字多いと上限で切る", () => {
    expect(clampText("あ".repeat(6), 6)).toBe("あ".repeat(6));
    expect(clampText("あ".repeat(7), 6)).toBe("あ".repeat(6));
    expect(clampText("abc", null)).toBe("abc");
  });
  it("絵文字(2 つで 1 文字)の途中では切らない", () => {
    const out = clampText("ab😀cd", 3);
    expect(out).toBe("ab");
    expect(out.length).toBeLessThanOrEqual(3);
  });
});

describe("textLimit(定義の上限を調べる)", () => {
  it("統計・料金・基本情報・流れの上限は、定義の上限と同じ", () => {
    const at = (type: (typeof LP_SECTION_TYPES)[number], path: string) => textLimit(richSection(type, sectionDef(type).variants[0].id, "t1"), path);
    expect(at("stats", "items.0.value")).toBe(6);
    expect(at("stats", "items.1.caption")).toBe(20);
    expect(at("stats", "lead")).toBe(60);
    expect(at("price", "categories.0.rows.0.desc")).toBe(60);
    expect(at("price", "categories.0.rows.0.price")).toBe(12);
    expect(at("info", "rows.0.value")).toBe(120);
    expect(at("flow", "steps.0.body")).toBe(100);
    expect(at("hero", "title")).toBe(120);
    expect(at("concept", "body")).toBe(2000);
  });
  it("文字でない場所・無い場所は null", () => {
    const s = richSection("hero", "full", "t1");
    expect(textLimit(s, "nothing")).toBeNull();
    expect(textLimit(s, "button")).toBeNull();
  });
});

describe("すべての文章の場所: 画面の値 = 保存される値(14 種類 + 新しい 4 種類、全デザイン案)", () => {
  for (const { type, variant } of ALL_CASES) {
    it(`${type} / ${variant}`, () => {
      const base = richSection(type, variant, "t1");
      // AI・サイドバーで直せる文章の場所には、必ず上限がある(上限なしの場所があれば、ここで気づく)
      for (const p of sectionDef(type).ai.text) expect(textLimit(base, p.path), `${type}.${p.path}`).not.toBeNull();
      for (const path of stringPaths(base)) {
        const limit = textLimit(base, path);
        if (limit === null) continue; // 種類・URL など、文字数で切らない場所
        // 上限ちょうど: 保存しても同じ
        const exact = withValue(base, path, "あ".repeat(limit));
        expect(getSectionProp(saved(exact), path), `${path} 上限ちょうど`).toBe("あ".repeat(limit));
        // 上限 + 1: 保存すると切られる(= 画面で止めないと、黙って切り捨てになる場所)。画面で切った値は、保存しても同じ
        const over = "あ".repeat(limit + 1);
        expect((getSectionProp(saved(withValue(base, path, over)), path) as string).length, `${path} 上限 + 1`).toBe(limit);
        const clamped = clampText(over, limit);
        expect(getSectionProp(saved(withValue(base, path, clamped)), path), `${path} 切った値`).toBe(clamped);
      }
    });
  }
});
