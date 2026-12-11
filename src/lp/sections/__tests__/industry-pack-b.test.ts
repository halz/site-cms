// 段階 2D(後半)で足した 2 種類(施工事例 works / 年表 timeline)のテスト。
// 登録、正規化と上限、空の項目、列数、英字ラベルと章の番号、余白の数え方、「サンプルのまま」、AI が事実を変えないこと、絞り込みの札の作り方、
// 公開ページの HTML(絞り込みの目印・順序つきの一覧・表の見出し)、編集画面は絞り込みを動かさないこと、従来方式でも崩れないこと
import { existsSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { cardCols, timelinePhotoCols, timelineStoryCols, timelineVerticalCols, worksCompareCols, worksGridCols } from "@/lp/core/columns";
import { autoEyebrow, isChapter, planChapters } from "@/lp/core/chapters";
import { type LpData, type LpSection, type LpSectionOf, LP_HEADER_LINK_LABELS, LP_SECTION_TYPES, LP_SECTIONS, defaultProps, newSection, normalizeLpDoc } from "@/lp/core/doc";
import { EMPTY_DATA, NEW_TYPES_D, richSection } from "@/lp/core/__tests__/fixtures";
import { LP_LIST_MAX } from "@/lp/core/kit";
import { sectionCounts, sectionMetrics } from "@/lp/core/rhythm";
import { sampleLeft } from "@/lp/core/sample";
import { plainText } from "@/lp/ui/section-kit";
import { LpSectionView } from "../views";
import { proposalSchema, SECTION_AI_FIELDS } from "../ai-schemas";
import { LP_SECTION_ORDER, SECTION_DEFS } from "../defs";
import { newWorksItem, WORKS_AXIS_MAX, WORKS_FILTER_MIN_ITEMS, WORKS_INITIAL, WORKS_LIMITS, worksAxes, worksAxisNo, worksFilled, worksFilterShown } from "../industry/works/def";
import { TIMELINE_LIMITS, timelineChars, timelineFilled } from "../industry/timeline/def";

type T = "works" | "timeline";
const IMG = "/site-assets/00000000000000000000000000000001";
const x = (n: number, s = "あ") => s.repeat(n);

function norm<K extends T>(type: K, props: unknown, variant = LP_SECTIONS[type].variants[0].id): LpSectionOf<K> {
  return normalizeLpDoc({ v: 1, sections: [{ id: "a1", type, variant, hidden: false, props }] }).sections[0] as LpSectionOf<K>;
}
const html = (s: LpSection, opts: { editing?: boolean; data?: LpData } = {}) => renderToStaticMarkup(createElement(LpSectionView, { section: s, data: opts.data ?? EMPTY_DATA, text: plainText, editing: opts.editing ?? false }));
const make = (type: T, variant: string, props: Record<string, unknown>): LpSection => {
  const s = newSection(type, "t1");
  return { ...s, variant, props: { ...s.props, ...props } } as LpSection;
};
const work = (i: number, over: Record<string, unknown> = {}) => ({ title: `事例${i}`, tagA: "", tagB: "", spec: ["", "", "", ""], image: null, imageBefore: null, no: "", ...over });
const works = (n: number, over: (i: number) => Record<string, unknown> = () => ({})) => Array.from({ length: n }, (_, i) => work(i + 1, over(i)));
const tl = (n: number) => Array.from({ length: n }, (_, i) => ({ year: `${2000 + i}`, title: `出来事${i}`, body: "", image: null }));

describe("登録", () => {
  it("2 種類とも、4 つのファイル(def・view・fields・ai-schema)がそろい、レジストリに入っている", () => {
    for (const t of NEW_TYPES_D) {
      for (const f of ["def.ts", "view.tsx", "fields.tsx", "ai-schema.ts"]) expect(existsSync(join(__dirname, "../industry", t, f)), `${t}/${f}`).toBe(true);
      expect(LP_SECTION_TYPES).toContain(t);
      expect(SECTION_DEFS[t].addGroup).toBe("industry");
    }
  });
  it("デザイン案: 施工事例 = グリッド・一覧表・ビフォーアフター / 年表 = 縦・文章・写真つき", () => {
    expect(LP_SECTIONS.works.variants.map((v) => v.id)).toEqual(["grid", "table", "compare"]);
    expect(LP_SECTIONS.timeline.variants.map((v) => v.id)).toEqual(["vertical", "story", "photo"]);
  });
  it("ヘッダーのリンクの名前・件数の上限・並び順", () => {
    expect(LP_HEADER_LINK_LABELS.works).toBe("施工事例");
    expect(LP_HEADER_LINK_LABELS.timeline).toBe("沿革");
    expect(LP_LIST_MAX.works).toBe(24);
    expect(LP_LIST_MAX.timeline).toBe(16);
    const o = LP_SECTION_ORDER;
    expect(o.indexOf("works")).toBe(o.indexOf("reasons") + 1);
    expect(o.indexOf("timeline")).toBe(o.indexOf("clients") + 1);
    expect(new Set(o).size).toBe(o.length);
  });
  it("写真を使う案: 施工事例は一覧表のほか / 年表は写真つきだけ", () => {
    const u = (t: T, v: string) => SECTION_DEFS[t].usesImage?.(v);
    expect(["grid", "table", "compare"].map((v) => u("works", v))).toEqual([true, false, true]);
    expect(["vertical", "story", "photo"].map((v) => u("timeline", v))).toEqual([false, false, true]);
  });
});

describe("正規化と文字数の上限(画面の入力・保存で同じ)", () => {
  it("施工事例: 上限・件数 24・仕様は 4 行・軸の名前は 2 つ", () => {
    const item = { title: x(40), tagA: x(20), tagB: x(20), spec: [x(40), x(40), x(40), x(40), x(40)], image: IMG, imageBefore: IMG, no: x(20) };
    const p = norm("works", { eyebrow: x(50), heading: x(50), lead: x(200), axisLabels: [x(20), x(20), x(20)], specLabels: [x(20), x(20), x(20), x(20), x(20)], items: Array.from({ length: 40 }, () => item) }).props;
    expect(p.items).toHaveLength(LP_LIST_MAX.works);
    expect(p.eyebrow).toHaveLength(24);
    expect(p.axisLabels).toEqual([x(WORKS_LIMITS.axis), x(WORKS_LIMITS.axis)]);
    expect(p.specLabels).toEqual(Array(4).fill(x(WORKS_LIMITS.specLabel)));
    expect(p.items[0].title).toHaveLength(WORKS_LIMITS.title);
    expect(p.items[0].tagA).toHaveLength(WORKS_LIMITS.tag);
    expect(p.items[0].spec).toEqual(Array(4).fill(x(WORKS_LIMITS.spec)));
    expect(p.items[0].no).toHaveLength(WORKS_LIMITS.no);
    expect(p.items[0].image).toBe(IMG);
    expect(norm("works", { items: [{ title: "a" }] }).props.items[0].spec).toEqual(["", "", "", ""]);
  });
  it("年表: 上限・件数 16・並びは 2 通り", () => {
    const p = norm("timeline", { lead: x(200), order: "desc", items: Array.from({ length: 30 }, () => ({ year: x(30), title: x(40), body: x(300), image: IMG })) }).props;
    expect(p.items).toHaveLength(LP_LIST_MAX.timeline);
    expect(p.order).toBe("desc");
    expect(p.items[0].year).toHaveLength(TIMELINE_LIMITS.year);
    expect(p.items[0].title).toHaveLength(TIMELINE_LIMITS.title);
    expect(p.items[0].body).toHaveLength(TIMELINE_LIMITS.body);
    expect(norm("timeline", { order: "sideways" }).props.order).toBe("asc");
  });
  it("知らないデザイン案は最初の案になる。壊れた値は既定に戻る", () => {
    for (const t of NEW_TYPES_D) {
      expect(norm(t as T, {}, "nope").variant).toBe(LP_SECTIONS[t].variants[0].id);
      expect(norm(t as T, { items: "x", heading: 7 }).props).toEqual(expect.objectContaining({ heading: (defaultProps(t) as { heading: string }).heading }));
    }
  });
  it("安全でない画像は取り除かれる", () => {
    expect(norm("works", { items: [{ title: "a", image: "javascript:alert(1)", imageBefore: "data:text/html,x" }] }).props.items[0]).toEqual(expect.objectContaining({ image: null, imageBefore: null }));
    expect(norm("timeline", { items: [{ title: "a", image: "javascript:alert(1)" }] }).props.items[0].image).toBeNull();
  });
});

describe("空の項目は出さない・0 個ならセクションごと出さない(編集画面は出す)", () => {
  it("施工事例: 題名も写真もない事例は出ない(一覧表は写真を持たないので、題名が無ければ出ない)", () => {
    expect(worksFilled({ title: "", image: null }, "grid")).toBe(false);
    expect(worksFilled({ title: "", image: IMG }, "grid")).toBe(true);
    expect(worksFilled({ title: "", image: IMG }, "table")).toBe(false);
    expect(worksFilled({ title: " ", image: null }, "compare")).toBe(false);
    const s = make("works", "grid", { items: [work(1, { title: "", tagA: "住宅" })] });
    expect(html(s)).toBe("");
    expect(html(s, { editing: true })).not.toBe("");
    expect(html(make("works", "table", { items: [work(1, { title: "", image: IMG })] }))).toBe("");
  });
  it("年表: 題名も本文も空の項目は出ない(年だけの項目も出ない)", () => {
    expect(timelineFilled({ title: "", body: "" })).toBe(false);
    expect(timelineFilled({ title: "", body: "あ" })).toBe(true);
    const s = make("timeline", "vertical", { items: [{ year: "2020", title: "", body: "", image: null }] });
    expect(html(s)).toBe("");
    expect(html(s, { editing: true })).not.toBe("");
  });
  it("仕様の表: 項目名が空の行・値が空の行は出さない。4 行とも出なければ表そのものを出さない", () => {
    const h = html(make("works", "grid", { specLabels: ["場所", "", "内容", "期間"], items: [work(1, { spec: ["渋谷区", "秘密", "", "5 日"] })] }));
    expect(h).toContain("場所");
    expect(h).toContain("5 日");
    expect(h).not.toContain("秘密");
    expect(h).not.toContain("<dt>内容</dt>");
    expect(html(make("works", "grid", { items: [work(1)] }))).not.toContain("lp-ind-wspec");
  });
  it("札は空なら出さない", () => {
    expect(html(make("works", "grid", { items: [work(1)] }))).not.toContain("lp-ind-tags");
  });
  it("空の項目が混じっていても、残りの個数で数え直す(施工事例 3 個のうち 1 個が空 → 2 個 = 2 列)", () => {
    const h = html(make("works", "grid", { items: [work(1), work(2, { title: "" }), work(3)] }));
    expect(h).toContain('data-lp-cols="2"');
    expect(h.match(/lp-ind-wcard/g)).toHaveLength(2);
  });
});

describe("項目の数で変わる列数(core/columns.ts)", () => {
  it("施工事例(グリッド): カードと同じ / ビフォーアフター: 1 個は 1 列・それ以上は 2 列", () => {
    for (const n of [1, 2, 3, 4, 5, 6, 24]) expect(worksGridCols(n)).toBe(cardCols(n));
    expect([0, 1, 2, 3, 24].map(worksCompareCols)).toEqual([1, 1, 2, 2, 2]);
  });
  it("年表(縦): 8 件まで 1 列・9 件から 2 列", () => {
    expect([1, 8, 9, 16].map(timelineVerticalCols)).toEqual([1, 1, 2, 2]);
  });
  it("年表(文章): 6 件以上かつ 320 字以上のときだけ 2 列", () => {
    expect(timelineStoryCols(6, 320)).toBe(2);
    expect(timelineStoryCols(6, 319)).toBe(1);
    expect(timelineStoryCols(5, 900)).toBe(1);
  });
  it("年表(写真つき): 5 件未満は 1 列(左右に割る)・5 件から 3 列", () => {
    expect([1, 4, 5, 16].map(timelinePhotoCols)).toEqual([1, 1, 3, 3]);
  });
  it("どの関数も、0 以下でも 1 以上を返す", () => {
    for (const f of [worksGridCols, worksCompareCols, timelineVerticalCols, timelinePhotoCols]) expect(f(0)).toBeGreaterThanOrEqual(1);
    expect(timelineStoryCols(0, 0)).toBeGreaterThanOrEqual(1);
  });
  it("表示に出る data-lp-cols が、列数の関数と同じ(絞り込み前の件数で決まる)", () => {
    for (const n of [1, 2, 3, 4, 6, 9]) expect(html(make("works", "grid", { items: works(n) })), `works ${n}`).toContain(`data-lp-cols="${worksGridCols(n)}"`);
    for (const n of [1, 2, 5]) expect(html(make("works", "compare", { items: works(n) })), `compare ${n}`).toContain(`data-lp-cols="${worksCompareCols(n)}"`);
    for (const n of [1, 8, 9]) expect(html(make("timeline", "vertical", { items: tl(n) })), `vertical ${n}`).toContain(`data-lp-cols="${timelineVerticalCols(n)}"`);
    for (const n of [4, 5]) expect(html(make("timeline", "photo", { items: tl(n) })), `photo ${n}`).toContain(`data-lp-cols="${timelinePhotoCols(n)}"`);
  });
});

describe("英字ラベル(自動)と章の番号", () => {
  it("2 種類とも英字ラベルを補い、章の番号を振る", () => {
    expect([autoEyebrow("works"), autoEyebrow("timeline")]).toEqual(["WORKS", "HISTORY"]);
    const secs = NEW_TYPES_D.map((t, i) => ({ ...newSection(t, `s${i}`) }) as LpSection);
    for (const s of secs) expect(isChapter(s)).toBe(true);
    expect([...planChapters(secs).values()]).toEqual([1, 2]);
  });
  it("見出し・要約・英字ラベルがすべて空なら、番号は振らない", () => {
    const s = newSection("timeline", "s1");
    expect(isChapter({ ...s, props: { ...s.props, eyebrow: "", heading: "", lead: "" } } as LpSection)).toBe(false);
  });
});

describe("余白の数え方(core/rhythm.ts)", () => {
  it("施工事例: 公開ページに出る件数で数える(空の事例は数えない)。一覧表は写真だけの事例を数えない", () => {
    const s = make("works", "grid", { items: [work(1), work(2, { title: "" }), work(3, { title: "", image: IMG })] });
    expect(sectionMetrics(s, EMPTY_DATA).items).toBe(2);
    expect(sectionMetrics({ ...s, variant: "table" } as LpSection, EMPTY_DATA).items).toBe(1);
    expect(sectionCounts(s, { items: 2 })).toEqual([2]);
  });
  it("年表: 件数と、文章の字数(題名 + 本文)を数える。字数は 2 つめの値(文章の 2 段組の判定に使う)", () => {
    const items = [{ year: "2000", title: "創業", body: "ああああ", image: null }, { year: "2005", title: "", body: "", image: null }, { year: "", title: "移転", body: "", image: null }];
    const s = make("timeline", "story", { items });
    expect(sectionMetrics(s, EMPTY_DATA).items).toBe(2);
    expect(sectionCounts(s, { items: 2 })).toEqual([2, timelineChars(items.filter(timelineFilled))]);
    expect(timelineChars(items.filter(timelineFilled))).toBe(2 + 4 + 2);
  });
  it("全デザイン案を、何も無いお店で数えられる(負の数・NaN が出ない)", () => {
    for (const t of NEW_TYPES_D) {
      for (const v of LP_SECTIONS[t].variants) {
        const m = sectionMetrics(richSection(t, v.id, "x"), EMPTY_DATA);
        expect(Number.isInteger(m.items) && m.items >= 0, `${t}/${v.id}`).toBe(true);
        expect(Number.isInteger(m.chars) && m.chars >= 0, `${t}/${v.id}`).toBe(true);
      }
    }
  });
});

describe("絞り込みの札の作り方(施工事例)", () => {
  it("軸ごとの値: 前後の空白を除き、同じ値は 1 つ・事例の中で最初に出た順・空は作らない", () => {
    const a = worksAxes([{ tagA: " 住宅 ", tagB: "" }, { tagA: "店舗", tagB: "内装" }, { tagA: "住宅", tagB: " 内装" }, { tagA: "", tagB: "外装" }]);
    expect(a).toEqual({ a: ["住宅", "店舗"], b: ["内装", "外装"] });
  });
  it("1 つの軸は 8 種類まで(9 種類目以降を持つ事例は、「すべて」のときだけ見える)", () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ tagA: `業${i}`, tagB: "" }));
    const a = worksAxes(items).a;
    expect(a).toHaveLength(WORKS_AXIS_MAX);
    expect(worksAxisNo(a, "業8")).toBe(0);
    expect(worksAxisNo(a, "業0")).toBe(1);
    expect(worksAxisNo(a, " 業7 ")).toBe(8);
    expect(worksAxisNo(["a"], "")).toBe(0);
  });
  it("札を出すのは、事例が 5 件以上で、値が合計 2 種類以上のとき", () => {
    expect(worksFilterShown(WORKS_FILTER_MIN_ITEMS, { a: ["a"], b: ["b"] })).toBe(true);
    expect(worksFilterShown(WORKS_FILTER_MIN_ITEMS - 1, { a: ["a", "b"], b: [] })).toBe(false);
    expect(worksFilterShown(10, { a: ["a"], b: [] })).toBe(false);
    expect(worksFilterShown(10, { a: [], b: [] })).toBe(false);
  });
});

describe("公開ページの HTML: 絞り込みの目印", () => {
  const items = works(6, (i) => ({ tagA: i % 2 ? "住宅" : "店舗", tagB: i < 3 ? "内装" : "外装" }));
  const h = html(make("works", "grid", { items }));
  it("札は、軸ごとの行(名前つきのグループ)と、1 つのラジオのグループ。「すべて」が最初に選ばれている", () => {
    expect(h).toContain("<fieldset");
    expect(h.match(/type="radio"/g)).toHaveLength(1 + 2 + 2);
    expect(h.match(/name="f-t1"/g)).toHaveLength(5);
    expect(h).toMatch(/<input[^>]*data-f="all"[^>]*>/);
    expect(h.match(/<input[^>]*data-f="all"[^>]*>/)![0]).toContain("checked");
    expect(h).toContain('data-f="a1"');
    expect(h).toContain('data-f="b2"');
    expect(h).not.toContain('data-f="a3"');
  });
  it("事例には、値の番号(data-a・data-b)が付く。値が空の事例は空", () => {
    const g = html(make("works", "grid", { items: works(5, (i) => ({ tagA: i ? "X" : "Y", tagB: i === 2 ? "" : "Z" })) }));
    expect(g.match(/data-a="1"/g)).toHaveLength(1);
    expect(g.match(/data-a="2"/g)).toHaveLength(4);
    expect(g).toContain('data-b=""');
  });
  it("札は、5 件未満・値が 1 種類しかないときは出さない", () => {
    expect(html(make("works", "grid", { items: works(4, (i) => ({ tagA: i ? "A" : "C" })) }))).not.toContain("<fieldset");
    expect(html(make("works", "grid", { items: works(8, () => ({ tagA: "A" })) }))).not.toContain("<fieldset");
  });
  it("初めの件数を超えると「ほかの事例も見る」が付く(件数つき)。超えなければ付かない", () => {
    const many = (n: number, v: string) => html(make("works", v, { items: works(n, (i) => ({ tagA: i % 2 ? "A" : "B" })) }));
    expect(many(WORKS_INITIAL.grid + 1, "grid")).toContain("ほかの事例も見る（1 件）");
    expect(many(WORKS_INITIAL.grid, "grid")).not.toContain("ほかの事例も見る");
    expect(many(WORKS_INITIAL.table + 3, "table")).toContain("ほかの事例も見る（3 件）");
    expect(many(WORKS_INITIAL.compare + 2, "compare")).toContain("ほかの事例も見る（2 件）");
  });
  it("写真の説明は、自分の説明が無ければ事例の名前。事例のカードに、詳しいページへのリンクは無い", () => {
    const g = html(make("works", "compare", { items: works(2, () => ({ image: IMG, imageBefore: IMG })) }));
    expect(g).toContain('alt="事例1"');
    expect(g).not.toContain('alt=""');
    expect(g).not.toContain("<a ");
    expect(g).toContain("BEFORE");
    expect(g).toContain("AFTER");
  });
});

describe("編集画面は絞り込みを動かさない(全事例を出す)", () => {
  const s = make("works", "grid", { items: works(9, (i) => ({ tagA: i % 2 ? "住宅" : "店舗", tagB: "内装" })) });
  const h = html(s, { editing: true });
  it("ラジオは出さない・札は押せない見本(inert)・案内を出す・「ほかの事例」は出さない・事例はすべて出る", () => {
    expect(h).not.toContain('type="radio"');
    expect(h).not.toContain("lp-wf-more");
    expect(h).toContain("inert");
    expect(h).toContain("編集中は動きません");
    expect(h.match(/lp-ind-wcard/g)).toHaveLength(9);
    expect(h).not.toContain("data-a=");
  });
});

describe("一覧表は本物の表: 見出しの行・行の見出し", () => {
  const h = html(make("works", "table", { items: works(3, () => ({ spec: ["渋谷区", "", "", ""] })) }));
  it("table・thead・th scope=col・th scope=row", () => {
    expect(h).toContain("<table");
    expect(h).toContain("<thead");
    expect(h).toContain('scope="col"');
    expect(h.match(/scope="row"/g)).toHaveLength(3);
  });
  it("どの事例にも値が無い列は出さない(お客様の列だけになる)", () => {
    expect(h).toContain("お客様");
    expect(h).not.toContain(">エリア<");
  });
});

describe("年表は順序つきの一覧(ol)。新しい順は DOM も逆", () => {
  const items = [{ year: "2000", title: "創業", body: "", image: null }, { year: "2010", title: "移転", body: "", image: null }, { year: "2020", title: "現在", body: "", image: null }];
  it("昇順・降順", () => {
    const up = html(make("timeline", "vertical", { items }));
    expect(up).toContain("<ol");
    expect(up.indexOf("創業")).toBeLessThan(up.indexOf("現在"));
    const down = html(make("timeline", "vertical", { items, order: "desc" }));
    expect(down.indexOf("現在")).toBeLessThan(down.indexOf("創業"));
    expect(down.match(/<li/g)).toHaveLength(3);
  });
  it("9 件以上の 2 列は、2 つの ol(2 つ目は続きの番号から)", () => {
    const h = html(make("timeline", "vertical", { items: tl(9) }));
    expect(h.match(/<ol/g)).toHaveLength(2);
    expect(h).toContain('start="6"');
  });
  it("写真つき: 写真が無い項目は、面に年を大きく置き、文章側は見えない年を入れる。写真の説明は項目の名前", () => {
    const h = html(make("timeline", "photo", { items: [{ year: "2000", title: "創業", body: "", image: null }, { year: "2010", title: "移転", body: "", image: IMG }] }));
    expect(h).toContain("lp-ind-yface-t");
    expect(h).toContain('class="sr-only">2000<');
    expect(h).toContain('alt="移転"');
  });
  it("年が空の項目は、年なしで出る", () => {
    const h = html(make("timeline", "vertical", { items: [{ year: "", title: "ただの出来事", body: "", image: null }] }));
    expect(h).toContain("ただの出来事");
    expect(h).not.toContain("lp-ind-tyr");
  });
});

describe("従来方式(スタイル無し)でも、番号が出る", () => {
  it("固定の番号は、書いたとおり(「No.」の飾りは付かない目印 data-fixed)。役割の印は付かない", () => {
    const h = html(make("works", "grid", { items: works(2, (i) => ({ no: i ? "A-12" : "" })) }));
    expect(h).toContain("lp-ind-wno-n");
    expect(h).toContain("A-12");
    expect(h).toContain("data-fixed");
    expect(h).not.toContain("data-lp-k");
  });
});

describe("「サンプルのまま」: 見本の「◯」", () => {
  it("既定の文章に「◯」が残っていれば数える(公開は妨げない)。書き換えたら数えない", () => {
    for (const t of NEW_TYPES_D) {
      expect(JSON.stringify(defaultProps(t)).includes("◯"), t).toBe(true);
      expect(sampleLeft({ sections: [newSection(t, "x1") as LpSection], sample: undefined }).total, t).toBeGreaterThan(0);
    }
    const s = make("works", "grid", { items: [{ ...newWorksItem(), title: "実際の事例", spec: ["お客様名", "渋谷区", "壁の張り替え", "3 日"] }], lead: "本当の説明です。", heading: "施工事例" });
    expect(sampleLeft({ sections: [s], sample: undefined }).total).toBe(0);
  });
});

describe("AI は事実を変えない(言い回しの欄だけ)", () => {
  it("施工事例: 見出し・要約・題名だけ / 年表: 見出し・要約・本文だけ。年・出来事・場所・金額・番号は含まない", () => {
    expect(Object.keys(SECTION_AI_FIELDS.works)).toEqual(["heading", "lead", "items"]);
    expect(Object.keys(SECTION_AI_FIELDS.timeline)).toEqual(["heading", "lead", "items"]);
    for (const t of NEW_TYPES_D) expect(() => proposalSchema(t)).not.toThrow();
    const w = JSON.stringify(proposalSchema("works"));
    expect(w).toContain("title");
    expect(w).not.toMatch(/"tagA"|"tagB"|"spec"|"no"|"year"/);
    const t = JSON.stringify(proposalSchema("timeline"));
    expect(t).toContain("body");
    expect(t).not.toMatch(/"year"|"title"|"order"/);
  });
});
