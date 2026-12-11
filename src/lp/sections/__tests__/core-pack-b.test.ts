// 段階 1B(前半)で足した 4 種類(料金・メニュー表 / 基本情報の表 / 数字で見る / 流れ)のテスト。
// 正規化(上限・空・壊れた値)、個数ごとの表示、空の項目の扱い、AI の答えの形、登録の足し忘れ
import { withLegacyFallback } from "./legacy-fallback";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { applyProposal, currentFields, textParts } from "@/lp/core/ai";
import { defaultHeaderLinks, defaultProps, headerLinks, LP_HEADER_LINK_LABELS, LP_SECTION_TYPES, LP_SECTIONS, type LpData, type LpSection, type LpSectionOf, newSection, normalizeLpDoc, starterDoc, variantUsesImage } from "@/lp/core/doc";
import { EMPTY_DATA, FULL_DATA, NEW_TYPES } from "@/lp/core/__tests__/fixtures";
import { LP_LIST_MAX } from "@/lp/core/kit";
import { plainText } from "@/lp/ui/section-kit";
import { LpSectionView } from "../views";
import { proposalSchema, SECTION_AI_FIELDS } from "../ai-schemas";
import { LP_SECTION_ORDER, SECTION_DEFS } from "../defs";
import { FLOW_LIMITS } from "../core/flow/def";
import { INFO_LIMITS } from "../core/info/def";
import { newPriceRow, PRICE_LIMITS } from "../core/price/def";
import { STATS_LIMITS } from "../core/stats/def";

type NewType = "price" | "info" | "stats" | "flow";
const TYPES = NEW_TYPES as NewType[];
const IMG = "/site-assets/00000000000000000000000000000001";
const x = (n: number, s = "あ") => s.repeat(n);

/** 新しいセクションに、内容を上書きしたもの(正規化は通さない) */
function sec<T extends NewType>(type: T, variant: string, props: Record<string, unknown>): LpSectionOf<T> {
  const s = newSection(type, "t1");
  return { ...s, variant, props: { ...s.props, ...props } } as unknown as LpSectionOf<T>;
}
const html = (s: LpSection, opts: { editing?: boolean; data?: LpData } = {}) =>
  renderToStaticMarkup(createElement(LpSectionView, { section: s, data: opts.data ?? FULL_DATA, text: plainText, editing: opts.editing ?? false }));
/** 保存・読み込みの正規化を通す */
function norm<T extends NewType>(type: T, props: unknown, variant = LP_SECTIONS[type].variants[0].id): LpSectionOf<T> {
  const doc = normalizeLpDoc({ v: 1, sections: [{ id: "a1", type, variant, hidden: false, props }] });
  return doc.sections[0] as LpSectionOf<T>;
}

describe("登録", () => {
  it("4 種類が登録され、並び順・パック・ヘッダーの名前・AI・入力欄がそろっている", () => {
    for (const t of NEW_TYPES) {
      expect(LP_SECTION_TYPES).toContain(t);
      expect(LP_SECTION_ORDER).toContain(t);
      expect(SECTION_DEFS[t].type).toBe(t);
      expect(LP_HEADER_LINK_LABELS[t].trim()).not.toBe("");
      expect(Object.keys(SECTION_AI_FIELDS)).toContain(t);
      expect(LP_SECTIONS[t].variants).toHaveLength(3);
    }
  });

  it("写真を使うデザイン案だけが写真の欄を持つ", () => {
    expect(LP_SECTIONS.price.variants.map((v) => [v.id, variantUsesImage("price", v.id)])).toEqual([["list", false], ["columns", false], ["photo", true]]);
    expect(LP_SECTIONS.stats.variants.map((v) => [v.id, variantUsesImage("stats", v.id)])).toEqual([["row", false], ["band", false], ["photo", true]]);
    expect(LP_SECTIONS.flow.variants.map((v) => [v.id, variantUsesImage("flow", v.id)])).toEqual([["vertical", false], ["horizontal", false], ["photo", true]]);
    expect(LP_SECTIONS.info.variants.some((v) => variantUsesImage("info", v.id))).toBe(false);
  });

  it("既定の内容は、数字・条件を「◯」で伏せている(そのまま公開されても本当の値と誤解されない)", () => {
    for (const t of NEW_TYPES) expect(JSON.stringify(defaultProps(t))).toContain("◯");
  });

  it("新しいページ(starterDoc)には入らない", () => {
    expect(starterDoc(() => "s").sections.map((s) => s.type)).not.toContain("price");
  });

  it("ヘッダーのリンクは、名前が空なら種類ごとの既定の名前になる", () => {
    const sections = NEW_TYPES.map((t, i) => newSection(t, `n${i}`)) as LpSection[];
    // リンクにするかどうかは自分で選ぶ(自動では足さない)。名前が空なら種類ごとの既定の名前になる
    expect(defaultHeaderLinks(sections)).toEqual([]);
    const doc = { ...starterDoc(() => "s"), sections, header: { ...starterDoc(() => "s").header, links: sections.map((s) => ({ sectionId: s.id, label: "" })) } };
    expect(headerLinks(doc).map((l) => l.label)).toEqual(["料金", "基本情報", "数字", "ご利用の流れ"]);
  });
});

describe("正規化(上限・空・壊れた値)", () => {
  it("価格表: 文字数の上限と、行・カテゴリの数の上限", () => {
    const row = { name: x(50), price: x(50, "1"), from: true, unit: x(50), duration: x(50), desc: x(200), tag: x(50), photo: IMG };
    const s = norm("price", {
      eyebrow: x(50),
      heading: x(50),
      lead: x(200),
      footnote: x(500),
      taxLabel: "excl",
      categories: Array.from({ length: 20 }, () => ({ name: x(50), note: x(200), rows: Array.from({ length: 30 }, () => row) })),
    });
    const p = s.props;
    expect(p.eyebrow).toHaveLength(PRICE_LIMITS.eyebrow);
    expect(p.heading).toHaveLength(PRICE_LIMITS.heading);
    expect(p.lead).toHaveLength(PRICE_LIMITS.lead);
    expect(p.footnote).toHaveLength(PRICE_LIMITS.footnote);
    expect(p.taxLabel).toBe("excl");
    expect(p.categories).toHaveLength(LP_LIST_MAX.priceCategories);
    const c = p.categories[0];
    expect(c.name).toHaveLength(PRICE_LIMITS.categoryName);
    expect(c.note).toHaveLength(PRICE_LIMITS.categoryNote);
    expect(c.rows).toHaveLength(LP_LIST_MAX.priceRows);
    expect(c.rows[0]).toEqual({
      name: x(PRICE_LIMITS.name),
      price: x(PRICE_LIMITS.price, "1"),
      from: true,
      unit: x(PRICE_LIMITS.unit),
      duration: x(PRICE_LIMITS.duration),
      desc: x(PRICE_LIMITS.desc),
      tag: x(PRICE_LIMITS.tag),
      photo: IMG,
      photoAlt: "",
    });
  });

  it("基本情報: 上限・値の種類・行の数", () => {
    const s = norm("info", { label: 1, rows: Array.from({ length: 40 }, (_, i) => ({ label: x(30), value: x(500), kind: i === 0 ? "evil" : "tel" })), shopRows: false, note: x(300) });
    expect(s.props.rows).toHaveLength(LP_LIST_MAX.infoRows);
    expect(s.props.rows[0]).toEqual({ label: x(INFO_LIMITS.label), value: x(INFO_LIMITS.value), kind: "text" });
    expect(s.props.rows[1].kind).toBe("tel");
    expect(s.props.shopRows).toBe(false);
    expect(s.props.note).toHaveLength(INFO_LIMITS.note);
  });

  it("数字: 上限・項目の数・写真", () => {
    const s = norm("stats", { items: Array.from({ length: 20 }, () => ({ value: x(20, "9"), unit: x(10), label: x(40), caption: x(60) })), image: "javascript:alert(1)" }, "photo");
    expect(s.props.items).toHaveLength(LP_LIST_MAX.stats);
    expect(s.props.items[0]).toEqual({ value: x(STATS_LIMITS.value, "9"), unit: x(STATS_LIMITS.unit), label: x(STATS_LIMITS.label), caption: x(STATS_LIMITS.caption) });
    expect(s.props.image).toBeNull();
    expect(norm("stats", { image: IMG }, "photo").props.image).toBe(IMG);
    // 「3,000+」「¥8,888」のような 6 字の数字は、そのまま入る。7 字目からは切る
    expect(STATS_LIMITS.value).toBe(6);
    const v = norm("stats", { items: [{ value: "3,000+", unit: "件", label: "", caption: "" }, { value: "¥8,888", unit: "", label: "", caption: "" }, { value: "1,234,567", unit: "", label: "", caption: "" }] });
    expect(v.props.items.map((i) => i.value)).toEqual(["3,000+", "¥8,888", "1,234,"]);
  });

  it("流れ: 上限・ステップの数・写真", () => {
    const s = norm("flow", { steps: Array.from({ length: 20 }, () => ({ title: x(50), body: x(300), duration: x(30), image: IMG })) }, "photo");
    expect(s.props.steps).toHaveLength(LP_LIST_MAX.flowSteps);
    expect(s.props.steps[0]).toEqual({ title: x(FLOW_LIMITS.title), body: x(FLOW_LIMITS.body), duration: x(FLOW_LIMITS.duration), image: IMG, imageAlt: "" });
  });

  it.each(TYPES)("%s: 壊れた値・足りない値は、既定の内容や空の値に直る", (type) => {
    const def = defaultProps(type);
    // 何も無い → 既定の内容
    expect(norm(type, {}).props).toEqual(withLegacyFallback(type, def));
    expect(norm(type, null).props).toEqual(withLegacyFallback(type, def));
    // 型の違う値(一覧が配列でない・文字が数値)
    const junk = norm(type, { heading: 5, lead: ["x"], categories: "x", rows: 3, items: { a: 1 }, steps: "x", taxLabel: "free", shopRows: "yes", note: null, footnote: {}, image: 7 });
    expect(junk.props).toEqual(withLegacyFallback(type, def));
    // 一覧の中身が壊れていても落ちない(空の項目になる)
    const bad = norm(type, { categories: [null, "x", { rows: [1, null, {}] }], rows: [null, 1, {}], items: [null, 1, {}], steps: [null, 1, {}] });
    expect(bad.type).toBe(type);
    expect(JSON.parse(JSON.stringify(bad.props))).toEqual(bad.props);
  });

  it("保存済みページは、そのまま読める(v は 1 のまま)", () => {
    const doc = normalizeLpDoc({ v: 1, sections: NEW_TYPES.map((t, i) => ({ id: `n${i}`, type: t, variant: LP_SECTIONS[t].variants[0].id, hidden: false, props: defaultProps(t) })) });
    expect(doc.v).toBe(1);
    expect(doc.sections.map((s) => s.type)).toEqual(NEW_TYPES);
    expect(normalizeLpDoc(doc)).toEqual(doc);
  });

  it("知らないデザイン案は、先頭の案になる", () => {
    for (const t of TYPES) expect(norm(t, {}, "nope").variant).toBe(LP_SECTIONS[t].variants[0].id);
  });
});

describe("料金・メニュー表の表示", () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ ...newPriceRow(), name: `品${i + 1}`, price: `¥${i + 1}00` }));
  const one = (n: number) => [{ name: "カット", note: "", rows: rows(n) }];

  it.each(["list", "columns", "photo"])("%s: 1・4・8 行がすべて出る(価格も)", (variant) => {
    for (const n of [1, 4, 8]) {
      const h = html(sec("price", variant, { categories: one(n) }));
      for (let i = 1; i <= n; i++) expect(h).toContain(`品${i}<`);
      expect(h).not.toContain(`品${n + 1}<`);
      expect(h).toContain(`¥${n}00`);
    }
  });

  it("2 段組: 行が少ないうちは 1 列、多いと 2 列(PC)", () => {
    expect(html(sec("price", "columns", { categories: one(3) }))).not.toContain("@3xl:columns-2");
    expect(html(sec("price", "columns", { categories: one(8) }))).toMatch(/@3xl:(columns-2|grid-cols-2)/);
  });

  it("写真つき: 行の数で列数が変わる(1 行は中央の幅 560px、2 行は 2 列、3 行は 3 列、4 行以上は 2 列)", () => {
    const grid = (n: number) => html(sec("price", "photo", { categories: one(n) }));
    expect(grid(1)).toContain("max-w-[560px]");
    expect(grid(2)).toContain("@3xl:grid-cols-2");
    expect(grid(3)).toContain("@3xl:grid-cols-3");
    expect(grid(6)).toContain("@3xl:grid-cols-2");
  });

  it("写真つき: 列の数はカテゴリごとの行の数で決まる(1 行だけのカテゴリは、行の総数が多くても細いカードにならない)", () => {
    const cat = (name: string, n: number) => ({ name, note: "", rows: rows(n) });
    const h = html(sec("price", "photo", { categories: [cat("A", 1), cat("B", 3), cat("C", 2), cat("D", 5)] }));
    const count = (re: RegExp) => (h.match(re) ?? []).length;
    expect(count(/max-w-\[560px\]/g)).toBe(1); // 1 行のカテゴリ(見出しも含めて中央の幅 560px)
    expect(count(/@3xl:grid-cols-3/g)).toBe(1); // 3 行のカテゴリ
    expect(count(/@3xl:grid-cols-2/g)).toBe(2); // 2 行・5 行のカテゴリ
    // 総数は 11 行でも、1 行のカテゴリを 2 列の格子に入れない
    const single = html(sec("price", "photo", { categories: [cat("A", 1), cat("B", 8)] }));
    expect(single).toContain("max-w-[560px]");
  });

  it("写真つき: 注記は中央寄せ(見出し・1 行だけのカテゴリの中央寄せとそろえる)", () => {
    const cat = [{ name: "A", note: "", rows: rows(1) }, { name: "B", note: "", rows: rows(3) }];
    const h = html(sec("price", "photo", { categories: cat, footnote: "注記です" }));
    expect(h).toMatch(/text-center[^>]*>(<p[^>]*>)?注記です|<div class="[^"]*text-center">[^]*注記です/);
  });

  it("写真が無い行でも崩れずに出る。写真があれば画像になる", () => {
    const withPhoto = html(sec("price", "photo", { categories: [{ name: "", note: "", rows: [{ ...newPriceRow(), name: "A", price: "¥1", photo: IMG }] }] }));
    expect(withPhoto).toContain(IMG);
    const without = html(sec("price", "photo", { categories: [{ name: "", note: "", rows: [{ ...newPriceRow(), name: "A", price: "¥1" }] }] }));
    expect(without).not.toContain("<img");
  });

  it("品名が空の行は公開ページに出ない(編集中は出る)。行が 0 件ならセクションごと出ない", () => {
    const cat = [{ name: "", note: "", rows: [{ ...newPriceRow(), name: "A", price: "¥1" }, { ...newPriceRow(), price: "¥999" }] }];
    const pub = html(sec("price", "list", { categories: cat }));
    expect(pub).toContain("A<");
    expect(pub).not.toContain("¥999");
    expect(html(sec("price", "list", { categories: cat }), { editing: true })).toContain("¥999");
    const none = sec("price", "list", { categories: [{ name: "空", note: "", rows: [{ ...newPriceRow(), price: "¥1" }] }] });
    expect(html(none)).toBe("");
    expect(html(sec("price", "list", { categories: [] }))).toBe("");
    expect(html(sec("price", "list", { categories: [] }), { editing: true })).not.toBe("");
  });

  it("「〜」「単位」「税込」「札」が出る", () => {
    const r = { ...newPriceRow(), name: "リタッチ", price: "¥6,600", from: true, unit: "1 回", tag: "人気", duration: "約 60 分" };
    const h = html(sec("price", "list", { categories: [{ name: "", note: "", rows: [r] }], taxLabel: "incl" }));
    expect(h).toContain("¥6,600");
    expect(h).toContain("〜");
    expect(h).toContain("1 回");
    expect(h).toContain("人気");
    expect(h).toContain("約 60 分");
    expect(h).toContain("税込");
    expect(html(sec("price", "list", { categories: [{ name: "", note: "", rows: [r] }], taxLabel: "excl" }))).toContain("税別");
    expect(html(sec("price", "list", { categories: [{ name: "", note: "", rows: [r] }], taxLabel: "none" }))).not.toContain("表示価格");
  });

  it("注記が空なら出ない", () => {
    expect(html(sec("price", "list", { categories: one(2), footnote: "" }))).not.toContain("キャンセル");
  });
});

describe("基本情報の表の表示", () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ label: `項${i + 1}`, value: `値${i + 1}`, kind: "text" as const }));

  it.each(["table", "columns", "panel"])("%s: 1・4・8 行がすべて出る", (variant) => {
    for (const n of [1, 4, 8]) {
      const h = html(sec("info", variant, { rows: rows(n), shopRows: false }));
      for (let i = 1; i <= n; i++) expect(h).toContain(`値${i}<`);
    }
  });

  it("値の種類で、リンクになる(電話・メール・URL)。ただの文章はリンクにしない。危ない URL はリンクにしない", () => {
    const h = html(sec("info", "table", { rows: [
      { label: "電話", value: "03-1111-2222", kind: "tel" },
      { label: "メール", value: "a@example.com", kind: "mail" },
      { label: "サイト", value: "https://example.com/", kind: "url" },
      { label: "備考", value: "03-0000-0000", kind: "text" },
    ], shopRows: false }));
    expect(h).toContain('href="tel:0311112222"');
    expect(h).toContain('href="mailto:a@example.com"');
    expect(h).toContain('href="https://example.com/"');
    expect(h).not.toContain('href="tel:0300000000"');
    const evil = html(sec("info", "table", { rows: [{ label: "サイト", value: "javascript:alert(1)", kind: "url" }], shopRows: false }));
    expect(evil).not.toContain('href="javascript');
  });

  it("店舗情報の自動表示: ON なら住所・電話・営業時間が入り、OFF なら入らない。空のお店では何も足さない", () => {
    const on = html(sec("info", "table", { rows: rows(1), shopRows: true }));
    expect(on).toContain("東京都渋谷区神南");
    expect(on).toContain("03-1234-5678");
    const off = html(sec("info", "table", { rows: rows(1), shopRows: false }));
    expect(off).not.toContain("東京都渋谷区神南");
    const emptyShop = html(sec("info", "table", { rows: rows(1), shopRows: true }), { data: EMPTY_DATA });
    expect(emptyShop).toContain("値1<");
    expect(emptyShop).not.toContain("tel:");
  });

  it("値が空の行は公開ページに出ない。表が 0 行ならセクションごと出ない(編集中は出る)", () => {
    const r = [{ label: "駐車場", value: "", kind: "text" as const }];
    expect(html(sec("info", "table", { rows: r, shopRows: false }))).toBe("");
    expect(html(sec("info", "table", { rows: r, shopRows: false }), { editing: true })).not.toBe("");
    expect(html(sec("info", "table", { rows: [], shopRows: false }), { data: EMPTY_DATA })).toBe("");
  });

  it("地図つきのデザイン: 地図の面は設定の地図を使う", () => {
    const h = html(sec("info", "panel", { rows: rows(4), shopRows: false }));
    expect(h).toContain("google.com/maps");
  });
});

describe("数字で見るの表示", () => {
  const items = (n: number) => Array.from({ length: n }, (_, i) => ({ value: `${i + 1}0`, unit: "件", label: `名${i + 1}`, caption: "" }));

  it.each(["row", "band", "photo"])("%s: 1・4・8 個がすべて出る", (variant) => {
    for (const n of [1, 4, 8]) {
      const h = html(sec("stats", variant, { items: items(n) }));
      for (let i = 1; i <= n; i++) expect(h).toContain(`名${i}<`);
    }
  });

  it("個数ごとの列数(PC): 1=全幅 / 2=半分 / 3=3 分の 1 / 4=4 分の 1 / 5=5 分の 1 / 6=3 列 / 8=4 列", () => {
    const w = (n: number) => (html(sec("stats", "row", { items: items(n) })).match(/@3xl:w-(?:full|[0-9/]+)/g) ?? [])[0];
    expect(w(1)).toBe("@3xl:w-full");
    expect(w(2)).toBe("@3xl:w-1/2");
    expect(w(3)).toBe("@3xl:w-1/3");
    expect(w(4)).toBe("@3xl:w-1/4");
    expect(w(5)).toBe("@3xl:w-1/5");
    expect(w(6)).toBe("@3xl:w-1/3");
    expect(w(7)).toBe("@3xl:w-1/4");
    expect(w(8)).toBe("@3xl:w-1/4");
  });

  it("スマホ(2 列): 奇数個のときは、最後の項目が全幅(3 個なら 3 つめ)。PC の列数は変わらない", () => {
    const lis = (n: number) => [...html(sec("stats", "row", { items: items(n) })).matchAll(/<li class="([^"]*)"/g)].map((m) => m[1]);
    for (const n of [1, 3, 5, 7]) {
      const c = lis(n);
      expect(c).toHaveLength(n);
      expect(c[n - 1]).toMatch(/(^| )w-full( |$)/);
      for (const other of c.slice(0, -1)) expect(other).toMatch(/(^| )w-1\/2( |$)/);
    }
    for (const n of [2, 4, 6, 8]) for (const c of lis(n)) expect(c).toMatch(/(^| )w-1\/2( |$)/);
  });

  it("4 列以上(PC): 数字と単位は折り返さず、数字の大きさは全部の列で同じ(列の幅から決める)", () => {
    const h = html(sec("stats", "row", { items: [{ value: "8,888+", unit: "都道", label: "a", caption: "" }, { value: "¥8,888", unit: "分", label: "b", caption: "" }, { value: "88,888", unit: "日", label: "c", caption: "" }, { value: "3,000+", unit: "席", label: "d", caption: "" }] }));
    expect(h).toContain("@3xl:flex-nowrap");
    expect(h.match(/whitespace-nowrap/g)?.length).toBeGreaterThanOrEqual(8); // 数字 4 + 単位 4
    // 大きさは <p>(1 つずつ)に同じ指定で、中の数字は 1em
    const sizes = new Set([...h.matchAll(/<p class="flex flex-wrap[^"]*?(text-\[clamp\([^ ]*)/g)].map((m) => m[1]));
    expect(sizes.size).toBe(1);
  });

  it("数字が空の項目は公開ページに出ない(列数は出る項目の数で決まる)。編集中は出る", () => {
    const list = [{ value: "12", unit: "年", label: "営業", caption: "" }, { value: "", unit: "", label: "空の項目", caption: "" }, { value: "3", unit: "席", label: "座席", caption: "" }];
    const pub = html(sec("stats", "row", { items: list }));
    expect(pub).not.toContain("空の項目");
    expect(pub).toContain("@3xl:w-1/2");
    expect(html(sec("stats", "row", { items: list }), { editing: true })).toContain("空の項目");
  });

  it("項目が 0 件ならセクションごと出ない(編集中は出る)", () => {
    expect(html(sec("stats", "row", { items: [] }))).toBe("");
    expect(html(sec("stats", "row", { items: [{ value: "", unit: "", label: "x", caption: "" }] }))).toBe("");
    expect(html(sec("stats", "row", { items: [] }), { editing: true })).not.toBe("");
  });

  it("ラベルが空でも、数字だけで出る", () => {
    const h = html(sec("stats", "row", { items: [{ value: "98", unit: "%", label: "", caption: "" }] }));
    expect(h).toContain("98");
  });

  it("写真の上: 写真があれば画像を背景にする。無ければ色の帯", () => {
    expect(html(sec("stats", "photo", { items: items(3), image: IMG }))).toContain(IMG);
    expect(html(sec("stats", "photo", { items: items(3), image: null }))).not.toContain("/site-assets/");
  });
});

describe("流れの表示", () => {
  const steps = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `手${i + 1}`, body: `説明${i + 1}`, duration: "", image: null }));

  it.each(["vertical", "horizontal", "photo"])("%s: 1・4・8 ステップがすべて順番に出る", (variant) => {
    for (const n of [1, 4, 8]) {
      const h = html(sec("flow", variant, { steps: steps(n) }));
      let at = -1;
      for (let i = 1; i <= n; i++) {
        const next = h.indexOf(`手${i}<`);
        expect(next).toBeGreaterThan(at);
        at = next;
      }
    }
  });

  it("横・写真つき: 個数ごとの列数(1 つは中央の幅 560px、2・3 は 2・3 列、4 以上は枠が広ければ 4 列)", () => {
    const c = (variant: string, n: number) => html(sec("flow", variant, { steps: steps(n) }));
    expect(c("horizontal", 1)).toContain("max-w-[560px]");
    expect(c("horizontal", 2)).toContain("@3xl:grid-cols-2");
    expect(c("horizontal", 3)).toContain("@3xl:grid-cols-3");
    expect(c("horizontal", 4)).toContain("@4xl:grid-cols-4");
    expect(c("horizontal", 8)).toContain("@4xl:grid-cols-4");
    expect(c("photo", 4)).not.toContain("@4xl:grid-cols-4");
    expect(c("photo", 8)).toContain("@4xl:grid-cols-4");
  });

  it("1 ステップだけのときは、どのデザイン案にも番号を出さない(2 つ以上のときは出す)", () => {
    for (const variant of ["vertical", "horizontal", "photo"]) {
      const one = html(sec("flow", variant, { steps: steps(1) }));
      expect(one, `${variant} 1 つ`).not.toContain("STEP");
      expect(one, `${variant} 1 つ`).not.toMatch(/>0?1</);
      expect(one).toContain("手1<");
      const two = html(sec("flow", variant, { steps: steps(2) }));
      expect(two, `${variant} 2 つ`).toMatch(variant === "vertical" ? />2</ : />(02|STEP 02)</);
    }
  });

  it("写真つき: 写真があるステップにも番号を出す(写真の角に重ねる)。写真が無いステップは番号の面", () => {
    const list = [{ title: "写真あり", body: "", duration: "", image: IMG }, { title: "写真なし", body: "", duration: "", image: null }, { title: "三", body: "", duration: "", image: IMG }];
    const h = html(sec("flow", "photo", { steps: list }));
    expect(h).toContain(IMG);
    for (const n of ["01", "02", "03"]) expect(h).toContain(`>${n}<`);
    expect(h).toContain("absolute top-3 left-3"); // 写真の上の番号
    expect(h.match(/aspect-\[4\/3\]/g)?.length).toBe(3); // 写真が 1 つでもあれば、どのカードも同じ高さの面
  });

  it("写真つきで、どのステップにも写真が無いときは、番号の面を低くする(縦に間延びしない)", () => {
    const none = html(sec("flow", "photo", { steps: steps(4) }));
    expect(none).toContain("h-20");
    expect(none).not.toContain("aspect-[4/3]");
    for (const n of ["01", "02", "03", "04"]) expect(none).toContain(`>${n}<`);
    const some = html(sec("flow", "photo", { steps: steps(4).map((st, i) => (i === 0 ? { ...st, image: IMG } : st)) }));
    expect(some).toContain("aspect-[4/3]");
    expect(some).not.toContain("h-20");
  });

  it("写真つき: 番号は二重に出さない(5 個以上でスマホが小さな番号の面になっても「STEP 01」は付けない)。横は「STEP」を出す", () => {
    for (const n of [4, 5, 8]) {
      const h = html(sec("flow", "photo", { steps: steps(n) }));
      expect(h, `photo ${n}`).not.toContain("STEP");
      // 番号 01 は、画像の面に 1 回 + (5 個以上だけ)スマホ用の小さな面に 1 回。「STEP 01」は無い
      expect((h.match(/>01</g) ?? []).length, `photo ${n}`).toBe(n >= 5 ? 2 : 1);
    }
    expect(html(sec("flow", "horizontal", { steps: steps(5) }))).toContain("STEP 01");
  });

  it("タイトルも説明も空のステップは公開ページに出ない(番号は出る分で振り直す)。編集中は出る", () => {
    const list = [{ title: "一", body: "", duration: "", image: null }, { title: "", body: "", duration: "約 1 日", image: null }, { title: "三", body: "", duration: "", image: null }];
    const pub = html(sec("flow", "horizontal", { steps: list }));
    expect(pub).toContain("STEP 02");
    expect(pub).not.toContain("STEP 03");
    expect(pub).not.toContain("約 1 日");
    expect(html(sec("flow", "horizontal", { steps: list }), { editing: true })).toContain("約 1 日");
  });

  it("ステップが 0 件ならセクションごと出ない(編集中は出る)", () => {
    expect(html(sec("flow", "vertical", { steps: [] }))).toBe("");
    expect(html(sec("flow", "vertical", { steps: [{ title: "", body: "", duration: "約 1 日", image: null }] }))).toBe("");
    expect(html(sec("flow", "vertical", { steps: [] }), { editing: true })).not.toBe("");
  });

  it("所要時間が空なら札を出さない", () => {
    const h = html(sec("flow", "vertical", { steps: steps(2) }));
    expect(h).not.toContain("rounded-full border");
  });
});

describe("AI 編集", () => {
  it.each(TYPES)("%s: 答えの形(JSON スキーマ)が作れ、バリアントは選択肢になる", (type) => {
    const schema = z.toJSONSchema(proposalSchema(type)) as unknown as { properties: { proposals: { items: { properties: { fields: { properties: Record<string, { enum?: string[] }> } } } } } };
    expect(schema.properties.proposals.items.properties.fields.properties.variant.enum).toEqual(LP_SECTIONS[type].variants.map((v) => v.id));
  });

  it("価格表: 直せる場所にカテゴリ・品名・説明が入る。価格・所要時間・札は入らない", () => {
    const s = sec("price", "list", { categories: [{ name: "カット", note: "", rows: [{ ...newPriceRow(), name: "A", price: "¥1" }, { ...newPriceRow(), name: "B", price: "¥2" }] }] });
    const paths = textParts(s).map((p) => p.path);
    expect(paths).toContain("categories.0.name");
    expect(paths).toContain("categories.0.rows.1.name");
    expect(paths).toContain("categories.0.rows.1.desc");
    expect(paths.some((p) => /price|duration|tag|unit|photo/.test(p))).toBe(false);
    const cur = JSON.stringify(currentFields(s));
    expect(cur).not.toContain("¥1");
  });

  it("価格表: AI が書き直しても、価格・所要時間・札・写真は今のまま(行の数が違っても壊れない)", () => {
    const row = { ...newPriceRow(), name: "A", price: "¥1,100", from: true, duration: "約 30 分", tag: "人気", photo: IMG };
    const s = sec("price", "photo", { categories: [{ name: "カット", note: "", rows: [row, { ...row, name: "B", price: "¥2,200", photo: null }] }] });
    const next = applyProposal(s, { categories: [{ name: "ヘア", note: "込み", rows: [{ name: "カット新", desc: "新しい説明" }, { name: "B新" }, { name: "多すぎる行" }] }, { name: "余計" }] }, null) as LpSectionOf<"price">;
    const c = next.props.categories[0];
    expect(next.props.categories).toHaveLength(1);
    expect(c.name).toBe("ヘア");
    expect(c.rows).toHaveLength(2);
    expect(c.rows[0]).toEqual({ ...row, name: "カット新", desc: "新しい説明" });
    expect(c.rows[1].price).toBe("¥2,200");
    expect(c.rows[1].name).toBe("B新");
  });

  it("価格表: 1 か所だけ指定すると、その 1 か所だけ変わる", () => {
    const s = sec("price", "list", { categories: [{ name: "カット", note: "", rows: [{ ...newPriceRow(), name: "A", price: "¥1" }] }] });
    const next = applyProposal(s, { categories: [{ name: "X", rows: [{ name: "新しい品名" }] }], heading: "変えない" }, "categories.0.rows.0.name") as LpSectionOf<"price">;
    expect(next.props.categories[0].rows[0].name).toBe("新しい品名");
    expect(next.props.categories[0].name).toBe("カット");
    expect(next.props.heading).toBe(s.props.heading);
  });

  it("数字・流れ: 事実(数字・単位・所要時間)は AI が変えない", () => {
    const st = sec("stats", "row", { items: [{ value: "12", unit: "年", label: "営業", caption: "開業" }] });
    const st2 = applyProposal(st, { items: [{ value: "999", unit: "日", label: "新ラベル", caption: "新補足" }] }, null) as LpSectionOf<"stats">;
    expect(st2.props.items[0]).toEqual({ value: "12", unit: "年", label: "新ラベル", caption: "新補足" });
    const fl = sec("flow", "vertical", { steps: [{ title: "一", body: "b", duration: "約 5 分", image: IMG }] });
    const fl2 = applyProposal(fl, { steps: [{ title: "新", body: "新説明", duration: "9 日", image: "x" }] }, null) as LpSectionOf<"flow">;
    expect(fl2.props.steps[0]).toEqual({ title: "新", body: "新説明", duration: "約 5 分", image: IMG, imageAlt: "" });
  });

  it("基本情報: 電話・メール・URL の行の内容は AI に見せず、書き直させない(文章の行の内容と、全部の行の項目名だけが対象)", () => {
    const rows = [
      { label: "電話", value: "03-1111-2222", kind: "tel" },
      { label: "メール", value: "info@example.com", kind: "mail" },
      { label: "サイト", value: "https://example.com/a", kind: "url" },
      { label: "支払い", value: "現金のみ", kind: "text" },
    ];
    const inf = sec("info", "table", { rows });
    // 直せる場所: 項目名は 4 行すべて、内容は文章の行(4 行目)だけ
    const paths = textParts(inf).map((p) => p.path);
    for (let i = 0; i < 4; i++) expect(paths).toContain(`rows.${i}.label`);
    expect(paths).toContain("rows.3.value");
    for (const i of [0, 1, 2]) expect(paths).not.toContain(`rows.${i}.value`);
    // AI に見せる今の内容にも、電話・メール・URL の内容は入らない
    const shown = JSON.stringify(currentFields(inf));
    for (const v of ["03-1111-2222", "info@example.com", "https://example.com/a"]) expect(shown).not.toContain(v);
    expect(shown).toContain("現金のみ");
    // AI が内容・種類を書き換えて返しても、電話・メール・URL の行は今のまま。文章の行の内容と項目名は変わる
    const answer = { rows: [{ label: "TEL", value: "090-0000-0000", kind: "url" }, { label: "MAIL", value: "evil@example.com" }, { label: "WEB", value: "https://evil.example" }, { label: "お支払い", value: "現金・カード" }] };
    const next = applyProposal(inf, answer, null) as LpSectionOf<"info">;
    expect(next.props.rows.map((r) => [r.value, r.kind])).toEqual([["03-1111-2222", "tel"], ["info@example.com", "mail"], ["https://example.com/a", "url"], ["現金・カード", "text"]]);
    expect(next.props.rows.map((r) => r.label)).toEqual(["TEL", "MAIL", "WEB", "お支払い"]);
    // 1 か所だけ指定したときも、電話の内容は変えない
    const part = applyProposal(inf, answer, "rows.0.value") as LpSectionOf<"info">;
    expect(part.props.rows[0].value).toBe("03-1111-2222");
  });

  it("AI の答えが壊れていても、保存のときと同じ検査で直る(上限を超えた文字・知らないデザイン案)", () => {
    const s = sec("stats", "row", { items: [{ value: "1", unit: "年", label: "a", caption: "" }] });
    const next = applyProposal(s, { variant: "nope", heading: x(100), items: [{ label: x(100) }] }, null) as LpSectionOf<"stats">;
    expect(next.variant).toBe("row");
    expect(next.props.heading).toHaveLength(STATS_LIMITS.heading);
    expect(next.props.items[0].label).toHaveLength(STATS_LIMITS.label);
  });
});
