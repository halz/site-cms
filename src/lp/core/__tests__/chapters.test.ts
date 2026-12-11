// 見出しの型(P6b。core/chapters.ts): 英字ラベルの自動補い(25 種類)と、章の番号の振り方。表: design/style-review-p5.md 5.7
import { describe, expect, it } from "vitest";
import { autoEyebrow, CHAPTERS, headTexts, isChapter, planChapters, showsEyebrow } from "../chapters";
import { LP_SECTION_TYPES, type LpSection, type LpSectionType, newSection } from "../doc";
import { planRhythm } from "../rhythm";
import { EMPTY_DATA, FULL_DATA, richSection } from "./fixtures";

const sec = (type: LpSectionType, id: string, props: Record<string, unknown> = {}, extra: Partial<LpSection> = {}): LpSection => {
  const s = newSection(type, id);
  return { ...s, ...extra, props: { ...s.props, ...props } } as LpSection;
};

describe("28 種類の表(5.7)", () => {
  it("28 種類すべてに行がある。番号を振るのは 21 種類(地図を除く)+ 地図(見出しがあるときだけ)", () => {
    expect(Object.keys(CHAPTERS).sort()).toEqual([...LP_SECTION_TYPES].sort());
    const numbered = LP_SECTION_TYPES.filter((t) => CHAPTERS[t].numbered);
    expect(numbered.filter((t) => t !== "map").sort()).toEqual(["access", "area", "clients", "concept", "faq", "flow", "gallery", "info", "menu", "news", "notes", "people", "price", "reasons", "reviews", "service", "staff", "stats", "timeline", "voices", "works"]);
    expect(numbered.filter((t) => t !== "map")).toHaveLength(21);
    // 振らない: メインビジュアル・予約・CTA・キャンペーン・Instagram・SNS・動画(+ 見出しが空の地図)
    expect(LP_SECTION_TYPES.filter((t) => !CHAPTERS[t].numbered).sort()).toEqual(["campaign", "contact", "cta", "hero", "instagram", "sns"]);
  });

  it.each<[LpSectionType, string | null]>([
    ["concept", "CONCEPT"],
    ["reasons", "REASON"],
    ["flow", "FLOW"],
    ["price", "PRICE"],
    ["menu", "MENU"],
    ["people", "STAFF"],
    ["staff", "STAFF"],
    ["stats", "NUMBERS"],
    ["news", "NEWS"],
    ["faq", "FAQ"],
    ["info", "INFO"],
    ["access", "ACCESS"],
    ["gallery", "GALLERY"],
    ["voices", "VOICE"],
    ["reviews", "REVIEW"],
    ["map", "MAP"],
    ["contact", "CONTACT"],
    ["campaign", "CAMPAIGN"],
    ["instagram", "INSTAGRAM"],
    ["hero", null],
    ["cta", null],
  ])("%s の補う英字ラベル = %s", (type, want) => {
    expect(autoEyebrow(type)).toBe(want);
  });

  it("補う英字ラベルは、仕様どおり 24 字以内・英字大文字・2 語まで", () => {
    for (const t of LP_SECTION_TYPES) {
      const l = autoEyebrow(t);
      if (l === null) continue;
      expect(l, t).toMatch(/^[A-Z]+( [A-Z]+)?$/);
      expect(l.length, t).toBeLessThanOrEqual(24);
    }
  });
});

describe("showsEyebrow / isChapter: 英字ラベルが出るか", () => {
  it("見出し・要約・英字ラベルのどれかがあれば出る。全部空なら出ない(メインビジュアル・予約の帯は出さない)", () => {
    expect(showsEyebrow(sec("concept", "a", { heading: "", body: "あ" }))).toBe(false);
    expect(showsEyebrow(sec("concept", "a", { heading: "見出し" }))).toBe(true);
    expect(showsEyebrow(sec("reasons", "a", { heading: "", lead: "要約" }))).toBe(true);
    expect(showsEyebrow(sec("stats", "a", { eyebrow: "", heading: "", lead: "" }))).toBe(false);
    expect(showsEyebrow(sec("stats", "a", { eyebrow: "", heading: "", lead: "一言" }))).toBe(true);
    expect(showsEyebrow(sec("stats", "a", { eyebrow: "ONLY", heading: "", lead: "" }))).toBe(true);
    expect(showsEyebrow(sec("hero", "a"))).toBe(false);
    expect(showsEyebrow(sec("cta", "a", { heading: "予約", body: "お待ちしています" }))).toBe(false);
  });

  it("地図: 見出しがあるときだけ(ラベル MAP と番号)。見出しが空なら何も出ない", () => {
    expect(isChapter(sec("map", "a", { heading: "アクセス" }))).toBe(true);
    expect(isChapter(sec("map", "a", { heading: "  " }))).toBe(false);
  });

  it("キャンペーンの見出しは title。予約・キャンペーン・Instagram は、ラベルが出ても番号は振らない", () => {
    expect(headTexts(sec("campaign", "a", { title: "冬のキャンペーン" })).heading).toBe("冬のキャンペーン");
    expect(showsEyebrow(sec("campaign", "a", { title: "冬のキャンペーン" }))).toBe(true);
    expect(isChapter(sec("campaign", "a", { title: "冬のキャンペーン" }))).toBe(false);
    expect(isChapter(sec("contact", "a", { heading: "ご予約" }))).toBe(false);
    expect(isChapter(sec("instagram", "a", { heading: "Instagram" }))).toBe(false);
  });
});

describe("planChapters / planRhythm: 番号は 1 から。非表示・何も出ないセクション・番号を振らない種類は数えない", () => {
  const page = (): LpSection[] => [
    sec("hero", "h"),
    sec("concept", "c1"),
    sec("price", "p1", { categories: [{ name: "A", note: "", rows: [{ name: "カット", price: "", from: false, unit: "", duration: "", desc: "", tag: "", photo: null }] }] }),
    sec("cta", "cta1", { heading: "ご予約", body: "お待ちしています" }),
    sec("faq", "f1", { items: [{ q: "質問", a: "答え" }] }),
    sec("reasons", "r1", { items: [] }), // 項目 0 = 公開ページに出ない
    sec("news", "n1", { items: [{ date: "2026-12-01", title: "お知らせ", body: "", tag: "", url: "", image: null }], staleDays: 0 }, { hidden: true }), // 非表示
    sec("map", "m1", { heading: "" }),
    sec("stats", "s1"),
    sec("contact", "ct", { heading: "ご予約" }),
  ];

  it("planChapters: 渡した順に、章のセクションだけへ 1 から", () => {
    const shown = page().filter((s) => !s.hidden);
    const ch = planChapters(shown);
    expect(Object.fromEntries(ch)).toEqual({ c1: 1, p1: 2, f1: 3, r1: 4, s1: 5 }); // r1(reasons)は項目 0 でも、ここでは「出る」前提の入力(出るかは planRhythm が先に除く)
  });

  it("planRhythm: 出ないセクション(項目 0・非表示)は数えず、番号が詰まる", () => {
    const plan = planRhythm(page(), { ...EMPTY_DATA, contacts: FULL_DATA.contacts });
    const nums = Object.fromEntries([...plan].filter(([, r]) => r.chapter !== undefined).map(([id, r]) => [id, r.chapter]));
    expect(nums).toEqual({ c1: 1, p1: 2, f1: 3, s1: 4 });
    expect(plan.has("r1")).toBe(false); // 出ない
    expect(plan.has("n1")).toBe(false); // 非表示
    expect(plan.get("cta1")?.chapter).toBeUndefined();
    expect(plan.get("h")?.chapter).toBeUndefined();
  });

  it("要約が空で見出しも空のセクションは、数えない(ラベルが出ないため)", () => {
    const plan = planRhythm([sec("concept", "c1", { heading: "", body: "あ" }), sec("concept", "c2", { heading: "見出し" }), sec("concept", "c3", { heading: "見出し 2" })], EMPTY_DATA);
    expect([...plan].map(([id, r]) => [id, r.chapter])).toEqual([["c1", undefined], ["c2", 1], ["c3", 2]]);
  });

  it("全種類の既定の内容を 1 つずつ並べると、番号は振る種類にだけ付き、1 から連番になる", () => {
    const all = LP_SECTION_TYPES.map((t) => richSection(t, "x", `t-${t}`));
    const plan = planRhythm(all.map((s, i) => ({ ...s, variant: s.variant, id: `t${i}-${s.type}` })) as LpSection[], FULL_DATA);
    const got = [...plan].filter(([, r]) => r.chapter !== undefined);
    expect(got.map(([, r]) => r.chapter)).toEqual(got.map((_, i) => i + 1));
    for (const [id] of got) expect(CHAPTERS[id.split("-")[1] as LpSectionType].numbered, id).toBe(true);
  });
});
