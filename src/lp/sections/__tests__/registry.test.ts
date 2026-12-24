// セクションの登録の決まり(種類を足したときに、足し忘れ・書き間違いに気づくためのテスト)
import { describe, expect, it } from "vitest";
import { availableSectionTypes, LP_SECTION_TYPES, type LpSection, type LpSectionType, neededSources, newSection, normalizeLpDoc, starterDoc } from "@/lp/core/doc";
import type { SectionDef } from "@/lp/core/section-def";
import { EMPTY_DATA, FULL_DATA } from "@/lp/core/__tests__/fixtures";
import type { LpSourceName, LpSources } from "@/lp/core/sources";
import { corePack, industryPack, LP_SECTION_ORDER, LP_STARTER_SECTIONS, salonPack, SECTION_DEFS, socialPack } from "../defs";

type AnyDef = SectionDef<string, Record<string, unknown>, LpSourceName>;
const defs = Object.entries(SECTION_DEFS) as unknown as [string, AnyDef][];
const SOURCES: LpSourceName[] = ["shop", "menus", "staff", "booking", "map", "instagram", "googleReviews", "promotions", "sns"];

describe("セクションの登録", () => {
  it("登録の名前と、定義の type が同じ", () => {
    for (const [key, def] of defs) expect(def.type).toBe(key);
  });

  it("並び順(LP_SECTION_ORDER)は、登録した種類を 1 回ずつすべて含む", () => {
    expect([...LP_SECTION_ORDER].sort()).toEqual(Object.keys(SECTION_DEFS).sort());
    expect(new Set(LP_SECTION_ORDER).size).toBe(LP_SECTION_ORDER.length);
  });

  it("パックは重ならない(同じ種類を 2 つのパックに入れない)", () => {
    const keys = [corePack, salonPack, socialPack, industryPack].flatMap((p) => Object.keys(p));
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.length).toBe(defs.length);
  });

  it("新しいページに置く種類は、登録されている", () => {
    for (const t of LP_STARTER_SECTIONS) expect(Object.keys(SECTION_DEFS)).toContain(t);
  });

  it.each(defs)("%s: 定義の中身がそろっている", (_, def) => {
    expect(def.label.trim()).not.toBe("");
    expect(def.description.trim()).not.toBe("");
    expect(def.headerLinkLabel.trim()).not.toBe("");
    // デザイン案は 1 つ以上で、ID が重ならない(先頭が既定)
    expect(def.variants.length).toBeGreaterThanOrEqual(1);
    expect(new Set(def.variants.map((v) => v.id)).size).toBe(def.variants.length);
    // 使うデータの名前は、決まっている名前だけ
    for (const n of def.needs) expect(SOURCES).toContain(n);
  });

  it.each(defs)("%s: 既定の内容は、正規化しても変わらない(毎回新しい値を返す)", (_, def) => {
    const d = def.defaults();
    expect(def.normalize(structuredClone(d), def.defaults())).toEqual(d);
    expect(def.defaults()).not.toBe(d);
  });

  it.each(defs)("%s: 壊れた値を入れても落ちず、既定の内容と同じ項目になる", (_, def) => {
    const d = def.defaults();
    for (const junk of [{}, { heading: 1, items: "x", images: null, members: {}, button: 5 }]) {
      expect(Object.keys(def.normalize(junk, def.defaults())).sort()).toEqual(Object.keys(d).sort());
    }
  });

  it.each(defs)("%s: ボタンを持つ種類(hasButton)は内容に button がある。AI の「今の内容」は直せる文章を含む", (_, def) => {
    const d = def.defaults();
    if (def.hasButton) expect(d.button).toMatchObject({ label: expect.any(String), kind: expect.any(String), url: expect.any(String) });
    const current = def.ai.current(d);
    expect(current).not.toHaveProperty("variant"); // デザイン案は共通の処理で足す
    for (const part of def.ai.text) expect(Object.keys(current)).toContain(part.path === "button.label" ? "buttonLabel" : part.path);
    if (def.ai.list) expect(Array.isArray(d[def.ai.list.key])).toBe(true);
  });

  it("知らない種類のセクションは捨てる(登録した種類だけが残る)", () => {
    const doc = normalizeLpDoc({ sections: [{ type: "hero" }, { type: "not-registered" }, { type: "cta" }] });
    expect(doc.sections.map((s) => s.type)).toEqual(["hero", "cta"]);
  });
});

describe("使うデータの状態(セクションの追加・内容の欄に出す案内)", () => {
  const status = (type: "instagram" | "reviews" | "map", data: LpSources) => (SECTION_DEFS[type] as unknown as AnyDef).status?.(data);

  it("連携が済んでいるお店: 使える", () => {
    expect(status("instagram", FULL_DATA)).toEqual({ ok: true, text: "@rota_hair の投稿 12 件を使えます", fix: "instagram" });
    expect(status("reviews", FULL_DATA)).toEqual({ ok: true, text: "本文のある口コミ 4 件から並べます（平均 ★4.6）", fix: "google" });
    expect(status("map", FULL_DATA)).toEqual({ ok: true, text: "お店の地図と経路のボタンを使えます" });
  });

  it("何も設定していないお店: 使えない理由と、直す場所", () => {
    expect(status("instagram", EMPTY_DATA)).toEqual({ ok: false, text: "Instagram が未設定です。アカウント名を入れるか接続すると使えます", fix: "instagram" });
    expect(status("reviews", EMPTY_DATA)).toEqual({ ok: false, text: "口コミを出すには、お店の場所と提供側の Places API キーが必要です（Google ビジネスプロフィールを接続しても出せます）", fix: "google" });
    // 足りないものだけを言う
    expect(status("reviews", { ...EMPTY_DATA, googleReviewsMissing: ["key"] })).toMatchObject({ ok: false, text: expect.stringContaining("口コミを出すには、提供側の Places API キーが必要です") });
    // 地図は、住所を入れる場所を文面で案内する(リンクは出さない)
    expect(status("map", EMPTY_DATA)).toEqual({ ok: false, text: "住所が未設定です（設定 → 店舗情報）" });
  });

  it("途中の状態: アカウント名だけの Instagram・本文のある口コミが無い・経路だけ", () => {
    const ig = { username: "rota_hair", profileUrl: "https://www.instagram.com/rota_hair/", connected: false, posts: [] };
    expect(status("instagram", { ...EMPTY_DATA, instagram: ig })).toMatchObject({ ok: true, text: "@rota_hair へのリンク・フォローのボタンを使えます（投稿を並べるには接続が必要）" });
    expect(status("reviews", { ...EMPTY_DATA, googleReviews: { average: null, total: 0, url: null, items: [] } })).toMatchObject({ ok: false, text: "本文のある口コミがまだありません" });
    // 未接続でも、Places API の道が使えれば OK
    expect(status("reviews", { ...EMPTY_DATA, googleReviews: { via: "places", average: null, total: null, url: null, items: [] } })).toEqual({ ok: true, text: "公開ページで、Google マップの口コミが最大 5 件入ります", fix: "google" });
    expect(status("map", { ...EMPTY_DATA, map: { embedUrl: null, directionsUrl: "https://example.com/dir", live: true } })).toMatchObject({ ok: true, text: "経路のボタンを使えます（地図の埋め込みは提供側の設定がまだです）" });
  });

  it("状態を持つのは、追加画面で「Instagram・Google の情報」にまとめる種類だけ", () => {
    for (const [, def] of defs) expect(Boolean(def.status)).toBe(def.addGroup === "integration");
  });
});

describe("ページが使っているお店のデータ(neededSources)", () => {
  const sec = (type: LpSectionType, hidden = false) => ({ ...newSection(type, type), hidden }) as LpSection;

  it("店舗情報と予約は、フッターとボタンのためにいつも入る", () => {
    expect(neededSources({ sections: [] })).toEqual(["shop", "booking"]);
    expect(neededSources({ sections: [sec("hero"), sec("faq")] })).toEqual(["shop", "booking"]);
  });

  it("表示しているセクションが使うデータを合わせる(重なりは 1 つに)", () => {
    expect(neededSources({ sections: [sec("menu"), sec("staff"), sec("campaign"), sec("map"), sec("access")] }).sort()).toEqual(["booking", "map", "menus", "promotions", "shop", "staff"]);
    expect(neededSources({ sections: [sec("instagram"), sec("reviews")] })).toEqual(["shop", "booking", "instagram", "googleReviews"]);
  });

  it("非表示のセクションのデータは入れない", () => {
    expect(neededSources({ sections: [sec("instagram", true), sec("menu")] })).toEqual(["shop", "booking", "menus"]);
  });
});

describe("このアプリで使えるセクション(availableSectionTypes)", () => {
  const ALL: LpSourceName[] = ["shop", "booking", "map", "instagram", "googleReviews", "menus", "staff", "promotions", "sns"];
  const CMS: LpSourceName[] = ["shop", "booking", "map", "instagram", "googleReviews", "sns"];

  it("お店のデータがすべてそろうアプリ(サロンの管理画面)では、すべての種類を並び順のまま使える", () => {
    expect(availableSectionTypes(ALL)).toEqual(LP_SECTION_TYPES);
  });

  it("メニュー・スタッフ・プロモーションの無いアプリ(CMS モード)では、それを使う種類を外す", () => {
    const types = availableSectionTypes(CMS);
    expect(types).not.toContain("menu");
    expect(types).not.toContain("staff");
    expect(types).not.toContain("campaign");
    expect(types).toEqual(LP_SECTION_TYPES.filter((t) => !["menu", "staff", "campaign"].includes(t)));
  });

  it("新しいページの最初の内容も、使える種類だけにする(既定はこれまでどおり)", () => {
    const ids = () => {
      let n = 0;
      return () => `s${++n}`;
    };
    expect(starterDoc(ids()).sections.map((s) => s.type)).toEqual(["hero", "concept", "reasons", "faq", "access", "cta"]);
    const cms = starterDoc(ids(), availableSectionTypes(CMS));
    expect(cms.sections.map((s) => s.type)).toEqual(["hero", "concept", "reasons", "faq", "access", "cta"]); // 最初の内容は汎用の種類だけなので、このアプリでも減らない
    expect(starterDoc(ids(), ["hero", "access", "cta"]).sections.map((s) => s.type)).toEqual(["hero", "access", "cta"]); // 使えない種類は置かない
    // ヘッダーのリンクも、置いたセクションの中から
    expect(cms.header.links.map((l) => cms.sections.find((s) => s.id === l.sectionId)?.type)).toEqual(["access"]);
  });
});
