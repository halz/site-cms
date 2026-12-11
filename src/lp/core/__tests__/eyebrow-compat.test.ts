// 英字の小見出し(eyebrow)を必須の文字列(既定は空)にしたことの互換(P6b)。
//  ・main で作ったページ(eyebrow の無い保存値)を読むと、従来の 11 種類に eyebrow: "" が加わる。それ以外は 1 文字も変わらない
//  ・「サンプルのまま」の数え方(sampleLeft)と、保存してある指紋(doc.sample のハッシュ)は変わらない
//  ・開いて何も変えずに保存しても(読んだ値をそのまま書く)、中身は変わらない(2 回読んでも同じ = 変わり続けない)
import { describe, expect, it } from "vitest";
import { buildTemplateDoc, LP_TEMPLATES } from "@/lp/templates";
import { type LpDoc, normalizeLpDoc } from "../doc";
import { sampleLeft } from "../sample";
import { ALT_KEYS } from "./alt-keys";
import legacy from "./fixtures/main-4e0cf49-docs.json";

const EYEBROW_ADDED = new Set(["concept", "reasons", "faq", "access", "gallery", "map", "voices", "menu", "staff", "reviews", "instagram"]);
const docs = legacy as unknown as { starter: LpDoc; defaults: LpDoc; rich: LpDoc };

/** main で作った保存値のつもり: 11 種類から eyebrow(空)を取り除く */
const asSavedByMain = (doc: LpDoc): LpDoc => ({
  ...doc,
  sections: doc.sections.map((s) => {
    if (!EYEBROW_ADDED.has(s.type)) return s;
    // main の見本・既定は eyebrow が空。P8 の 12 見本は英字ラベルを持つので、その値は保存値のまま残す(空のものだけ取り除く)
    const { eyebrow, ...rest } = s.props as Record<string, unknown>;
    if (typeof eyebrow === "string" && eyebrow !== "") return s;
    return { ...s, props: rest } as typeof s;
  }),
});

describe("eyebrow を必須の文字列にした互換", () => {
  const cases: [string, LpDoc][] = [
    ["main の固定文書: starter", docs.starter],
    ["main の固定文書: defaults", docs.defaults],
    ["main の固定文書: rich", docs.rich],
    ...LP_TEMPLATES.map((t): [string, LpDoc] => [`見本から作ったページ(${t.id})`, asSavedByMain(buildTemplateDoc(t))]),
  ];

  it.each(cases)("%s: 読むと従来の 11 種類に eyebrow: \"\" が加わるだけ。「サンプルのまま」の数え方・指紋は変わらない", (_name, saved) => {
    const read = normalizeLpDoc(saved);
    // (1) 加わるのは eyebrow: "" だけ(11 種類。それ以外のセクション・項目は、保存値のまま)
    for (const [i, s] of saved.sections.entries()) {
      const got = read.sections[i];
      const props = s.props as Record<string, unknown>;
      expect(got.props, `${s.type}: 保存値の項目は、そのまま残る`).toMatchObject(props);
      const extra = Object.keys(got.props as object).filter((k) => !(k in props) && !ALT_KEYS.has(k)); // 写真の説明の欄(空)は別
      expect(extra, `${s.type}: 加わる項目`).toEqual(EYEBROW_ADDED.has(s.type) && !("eyebrow" in props) ? ["eyebrow"] : []);
      if (extra.length) expect((got.props as Record<string, unknown>).eyebrow).toBe("");
    }
    // (2) 指紋(doc.sample)は、保存値のまま。数え方の結果(件数・場所・抜き出し)も同じ
    expect(read.sample).toEqual(saved.sample);
    const before = sampleLeft(saved);
    const after = sampleLeft(read);
    expect(after.total).toBe(before.total);
    expect(after.items).toEqual(before.items);
    // (3) 読んだ値をそのまま保存して、もう一度読んでも同じ(開いただけ・何も変えずに保存しても、中身は変わらない)
    expect(normalizeLpDoc(JSON.parse(JSON.stringify(read)))).toEqual(read);
  });

  it("見本から作ったページは、サンプルのまま数える文章がある(空の eyebrow が数に入らない)", () => {
    const t = LP_TEMPLATES[0];
    const built = buildTemplateDoc(t);
    const total = sampleLeft(normalizeLpDoc(asSavedByMain(built))).total;
    expect(total).toBeGreaterThan(0);
    expect(total).toBe(sampleLeft(built).total);
  });
});
