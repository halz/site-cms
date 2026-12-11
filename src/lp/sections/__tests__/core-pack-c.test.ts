// 段階 1B(後半)で足した 3 種類(人・スタッフ / お知らせ / 予約・問い合わせ)と、連絡手段・固定ボタンのテスト。
// 正規化(上限・空・壊れた値)、個数ごとの表示(1・2・3・4・8)、空の項目の扱い、安全なリンク、AI が事実を変えないこと、登録の足し忘れ
import { withLegacyFallback } from "./legacy-fallback";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { applyProposal, currentFields, textParts } from "@/lp/core/ai";
import { defaultProps, type LpData, type LpSection, type LpSectionOf, newSection, normalizeLpDoc, normalizeLpSettings, starterDoc, variantUsesImage, LP_HEADER_LINK_LABELS, LP_SECTION_TYPES, LP_SECTIONS } from "@/lp/core/doc";
import { EMPTY_DATA, FULL_DATA, NEW_TYPES_B } from "@/lp/core/__tests__/fixtures";
import { clampText, getSectionProp, setSectionProp, textLimit } from "@/lp/core/edit";
import { LP_LIST_MAX } from "@/lp/core/kit";
import { plainText } from "@/lp/ui/section-kit";
import { LpView } from "@/lp/ui/lp-view";
import { LpSectionView } from "../views";
import { proposalSchema, SECTION_AI_FIELDS } from "../ai-schemas";
import { LP_SECTION_ORDER, SECTION_DEFS } from "../defs";
import { CONTACT_SECTION_LIMITS } from "../core/contact/def";
import { daysBetween, newNewsItem, NEWS_LIMITS, newsDate, visibleNews } from "../core/news/def";
import { newPeopleItem, PEOPLE_LIMITS, snsUrl } from "../core/people/def";

type NewType = "people" | "news" | "contact";
const IMG = "/site-assets/00000000000000000000000000000001";
const x = (n: number, s = "あ") => s.repeat(n);

function sec<T extends NewType>(type: T, variant: string, props: Record<string, unknown>): LpSectionOf<T> {
  const s = newSection(type, "t1");
  return { ...s, variant, props: { ...s.props, ...props } } as unknown as LpSectionOf<T>;
}
const html = (s: LpSection, opts: { editing?: boolean; data?: LpData } = {}) =>
  renderToStaticMarkup(createElement(LpSectionView, { section: s, data: opts.data ?? FULL_DATA, text: plainText, editing: opts.editing ?? false }));
function norm<T extends NewType>(type: T, props: unknown, variant = LP_SECTIONS[type].variants[0].id): LpSectionOf<T> {
  return normalizeLpDoc({ v: 1, sections: [{ id: "a1", type, variant, hidden: false, props }] }).sections[0] as LpSectionOf<T>;
}
const person = (name: string, extra: Record<string, unknown> = {}) => ({ ...newPeopleItem(), name, role: "肩書", ...extra });
const newsItem = (title: string, date = "", extra: Record<string, unknown> = {}) => ({ ...newNewsItem(), title, date, ...extra });

describe("登録", () => {
  it("3 種類が登録され、並び順・ヘッダーの名前・AI・入力欄がそろっている", () => {
    for (const t of NEW_TYPES_B) {
      expect(LP_SECTION_TYPES).toContain(t);
      expect(LP_SECTION_ORDER).toContain(t);
      expect(SECTION_DEFS[t as NewType].type).toBe(t);
      expect(LP_HEADER_LINK_LABELS[t].trim()).not.toBe("");
      expect(Object.keys(SECTION_AI_FIELDS)).toContain(t);
      expect(LP_SECTIONS[t].variants).toHaveLength(3);
    }
  });
  it("種類の ID はサロン時代の staff と別(staff は DB のスタッフを使い、非表示のまま)", () => {
    expect(SECTION_DEFS.people.type).toBe("people");
    expect(SECTION_DEFS.people.needs).toEqual([]);
    expect(SECTION_DEFS.staff.needs).toContain("staff");
  });
  it("写真を使うデザイン案だけが写真の欄を持つ(一覧・ボタン・お知らせの一覧とカードは写真なしで成り立つ)", () => {
    expect(LP_SECTIONS.people.variants.map((v) => [v.id, variantUsesImage("people", v.id)])).toEqual([["cards", true], ["feature", true], ["list", false]]);
    expect(LP_SECTIONS.news.variants.map((v) => [v.id, variantUsesImage("news", v.id)])).toEqual([["list", false], ["cards", false], ["latest", true]]);
    expect(LP_SECTIONS.contact.variants.map((v) => [v.id, variantUsesImage("contact", v.id)])).toEqual([["buttons", false], ["cards", false], ["split", true]]);
  });
  it("既定の内容は、数字・名前・時間を「◯」で伏せている(そのまま公開されても本当の情報と誤解されない)", () => {
    for (const t of NEW_TYPES_B) {
      const j = JSON.stringify(defaultProps(t));
      expect(j.includes("◯") || t === "news", t).toBe(true);
    }
    expect(JSON.stringify(defaultProps("news"))).not.toMatch(/\d{4}-\d{2}-\d{2}/); // 日付は入れない(古くなって隠れたり、嘘の日付が出たりしない)
  });
  it("新しいページ(starterDoc)には、3 種類は入らない(固定ボタンははじめから「下の帯」)", () => {
    const d = starterDoc(() => "s");
    for (const t of NEW_TYPES_B) expect(d.sections.map((s) => s.type)).not.toContain(t);
    expect(d.fixedCta).toEqual({ mode: "bottom", items: [] });
  });
});

describe("正規化と文字数の上限(画面の入力・保存で同じ)", () => {
  it("人・スタッフ: 上限ちょうど・+1・人数の上限・札と SNS は固定の個数", () => {
    const item = { name: x(PEOPLE_LIMITS.name + 1), role: x(PEOPLE_LIMITS.role + 1), bio: x(PEOPLE_LIMITS.bio + 1), facts: [x(13), x(13), x(13), x(13)], photo: IMG, links: [{ kind: "x", url: "https://x.com/a" }, { kind: "evil", url: "javascript:alert(1)" }, { kind: "url", url: "https://example.com/" }] };
    const s = norm("people", { eyebrow: x(50), heading: x(50), lead: x(200), items: Array.from({ length: 20 }, () => item) });
    const p = s.props;
    expect(p.items).toHaveLength(LP_LIST_MAX.people);
    expect(p.heading).toHaveLength(24);
    expect(p.items[0].name).toHaveLength(PEOPLE_LIMITS.name);
    expect(p.items[0].role).toHaveLength(PEOPLE_LIMITS.role);
    expect(p.items[0].bio).toHaveLength(PEOPLE_LIMITS.bio);
    expect(p.items[0].facts).toEqual([x(12), x(12), x(12)]);
    expect(p.items[0].links).toEqual([{ kind: "x", url: "https://x.com/a" }, { kind: "instagram", url: "" }]); // 2 つだけ。危ない URL は空、知らない種類は Instagram
  });
  it("SNS のリンクは http(s) だけ(javascript:・data:・サイト内の相対パスは空)", () => {
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "/relative", "#a", "//evil.example", " ", "ftp://x"]) expect(snsUrl(bad), bad).toBe("");
    expect(snsUrl(" https://www.instagram.com/a/ ")).toBe("https://www.instagram.com/a/");
  });
  it("お知らせ: 日付は実在する YYYY-MM-DD だけ。件数・日数は範囲に収まる。URL は安全なものだけ", () => {
    expect(newsDate("2026-02-28")).toBe("2026-02-28");
    for (const bad of ["2026-02-30", "2026-13-01", "2026/02/01", "20260201", "", 5, null]) expect(newsDate(bad), String(bad)).toBe("");
    const s = norm("news", { limit: 99, staleDays: -5, items: [{ date: "2026-02-30", title: x(50), body: x(200), tag: x(20), url: "javascript:alert(1)", image: "javascript:x" }] });
    expect(s.props.limit).toBe(5);
    expect(s.props.staleDays).toBe(0);
    expect(s.props.items[0]).toEqual({ date: "", title: x(NEWS_LIMITS.title), body: x(NEWS_LIMITS.body), tag: x(NEWS_LIMITS.tag), url: "", image: null, imageAlt: "" });
    expect(norm("news", { limit: 0, staleDays: 99999 }).props).toMatchObject({ limit: 1, staleDays: 3650 });
    expect(norm("news", { limit: "3", staleDays: null }).props).toMatchObject({ limit: 3, staleDays: 180 }); // 数でない値は既定
    expect(norm("news", { items: Array.from({ length: 30 }, () => newsItem("t")) }).props.items).toHaveLength(LP_LIST_MAX.news);
  });
  it("予約・問い合わせ: 上限・手段の数・ref は安全な文字だけ(電話番号・URL は持たない)", () => {
    const s = norm("contact", { methods: Array.from({ length: 10 }, () => ({ ref: "auto:tel<>", label: x(30), note: x(100), primary: "yes", href: "javascript:alert(1)", value: "03" })), image: "javascript:x" });
    expect(s.props.methods).toHaveLength(LP_LIST_MAX.contactMethods);
    expect(s.props.methods[0]).toEqual({ ref: "auto:tel", label: x(CONTACT_SECTION_LIMITS.label), note: x(CONTACT_SECTION_LIMITS.note), primary: false });
    expect(s.props.image).toBeNull();
    expect(JSON.stringify(s.props)).not.toContain("javascript");
  });
  it("壊れた値・足りない値は、既定の内容や空の値に直る(落ちない)", () => {
    for (const t of NEW_TYPES_B as NewType[]) {
      expect(norm(t, {}).props).toEqual(withLegacyFallback(t, defaultProps(t)));
      expect(norm(t, null).props).toEqual(withLegacyFallback(t, defaultProps(t)));
      const junk = norm(t, { heading: 5, lead: ["x"], items: { a: 1 }, methods: "x", image: 7, limit: {}, staleDays: [] });
      expect(junk.props).toEqual(withLegacyFallback(t, defaultProps(t)));
      const bad = norm(t, { items: [null, 1, {}, { facts: "x", links: 3 }], methods: [null, 1, {}] });
      expect(JSON.parse(JSON.stringify(bad.props))).toEqual(bad.props);
    }
  });
  it("知らないデザイン案は、先頭の案になる", () => {
    for (const t of NEW_TYPES_B as NewType[]) expect(norm(t, {}, "nope").variant).toBe(LP_SECTIONS[t].variants[0].id);
  });

  // 画面で入れられる長さ(textLimit = 保存の正規化が切る長さ)と、サイドバー・保存の上限が同じであること。
  // 画面(直接入力)で上限を超える文字は入らない = 保存したあとも同じ値(黙って切られない)
  const at = (type: NewType, path: string, variant?: string) => {
    const s = sec(type, variant ?? LP_SECTIONS[type].variants[0].id, {});
    const rich = { ...s, props: normalizeLpDoc({ v: 1, sections: [{ id: "t1", type, variant: s.variant, props: richProps(type) }] }).sections[0].props } as LpSection;
    return textLimit(rich, path);
  };
  const richProps = (type: NewType) =>
    type === "people" ? { items: [person("a", { bio: "b", facts: ["f", "g", "h"] })] } : type === "news" ? { items: [newsItem("t", "2026-03-01", { body: "b", tag: "z" })] } : { methods: [{ ref: "auto:tel", label: "l", note: "n", primary: false }] };
  it("textLimit は定義の上限と同じ値を返す(人・お知らせ・予約・問い合わせの全文字欄)", () => {
    expect(at("people", "heading")).toBe(PEOPLE_LIMITS.heading);
    expect(at("people", "lead")).toBe(PEOPLE_LIMITS.lead);
    expect(at("people", "items.0.name")).toBe(PEOPLE_LIMITS.name);
    expect(at("people", "items.0.role")).toBe(PEOPLE_LIMITS.role);
    expect(at("people", "items.0.bio")).toBe(PEOPLE_LIMITS.bio);
    expect(at("people", "items.0.facts.2")).toBe(PEOPLE_LIMITS.fact);
    expect(at("news", "items.0.title")).toBe(NEWS_LIMITS.title);
    expect(at("news", "items.0.body")).toBe(NEWS_LIMITS.body);
    expect(at("news", "items.0.tag")).toBe(NEWS_LIMITS.tag);
    expect(at("contact", "methods.0.note")).toBe(CONTACT_SECTION_LIMITS.note);
    expect(at("contact", "methods.0.label")).toBe(CONTACT_SECTION_LIMITS.label);
    // 日付・URL・連絡手段の ID は、文字数で切る欄ではない
    expect(at("news", "items.0.date")).toBeNull();
    expect(at("news", "items.0.url")).toBeNull();
    expect(at("contact", "methods.0.ref")).toBeNull();
    expect(at("people", "items.0.links.0.url")).toBeNull();
  });
  it("上限ちょうど・+1・途中に入力・複数行の貼り付け: 画面で切った値は、保存しても同じ", () => {
    const s = norm("news", { items: [newsItem("あ", "2026-03-01", { body: "x" })] }) as unknown as LpSection;
    const run = (path: string, value: string) => {
      const limit = textLimit(s, path)!;
      const screen = clampText(value, limit);
      const doc = setSectionProp({ sections: [s] } as never, s.id, path, screen).sections[0];
      const savedDoc = normalizeLpDoc({ v: 1, sections: [doc] }).sections[0];
      expect(getSectionProp(savedDoc, path), `${path} ${value.length}字`).toBe(screen);
      return { limit, screen };
    };
    const lim = NEWS_LIMITS.body;
    expect(run("items.0.body", "あ".repeat(lim)).screen).toHaveLength(lim);
    expect(run("items.0.body", "あ".repeat(lim + 1)).screen).toHaveLength(lim);
    // 途中に 1 文字入れて上限を超える(末尾が切れる)
    const mid = "あ".repeat(lim - 1) + "い";
    expect(run("items.0.body", mid.slice(0, 5) + "X" + mid.slice(5)).screen).toHaveLength(lim);
    // 複数行の貼り付け(改行は 1 文字と数える)。本文は改行が残る
    const multi = run("items.0.body", `1行目\n2行目\n${"あ".repeat(200)}`);
    expect(multi.screen.startsWith("1行目\n2行目\n")).toBe(true);
    expect(multi.screen).toHaveLength(lim);
  });
});

describe("人・スタッフの表示", () => {
  const people = (n: number) => Array.from({ length: n }, (_, i) => person(`人${i + 1}`, { bio: `紹介${i + 1}` }));
  it.each(["cards", "feature", "list"])("%s: 1・2・3・4・8 人がすべて出る", (variant) => {
    for (const n of [1, 2, 3, 4, 8]) {
      const h = html(sec("people", variant, { items: people(n) }));
      for (let i = 1; i <= n; i++) expect(h, `${variant} ${n} 人`).toContain(`人${i}<`);
      expect(h).not.toContain(`人${n + 1}<`);
    }
  });
  it("カード: 人数ごとの並べ方(1 人 = 横長 1 枚 / 2 人 = 2 列 / 3 人 = 3 列 / 4 人 = 2×2 / 8 人 = PC 4 列)で、少ない数は真ん中にそろう", () => {
    const h = (n: number) => html(sec("people", "cards", { items: people(n) }));
    expect(h(1)).toContain("max-w-[640px]");
    expect(h(2)).toContain("@3xl:w-[calc(50%-8px)]");
    expect(h(3)).toContain("@3xl:w-[calc(33.333%-11px)]");
    expect(h(4)).toContain("@3xl:w-[calc(50%-8px)]");
    expect(h(8)).toContain("@4xl:w-[calc(25%-12px)]");
    for (const n of [1, 2, 3, 4, 8]) expect(h(n)).toContain("justify-center");
    // 5 人以上は、スマホで 2 列の小型
    expect(h(8)).toContain("w-[calc(50%-8px)]");
  });
  it("1 人を大きく: 先頭が大きく、2 人目以降が下の小さなカード。1 人だけなら大きい 1 人だけ", () => {
    const h1 = html(sec("people", "feature", { items: people(1) }));
    expect(h1).toContain("aspect-[4/3]");
    expect(h1).not.toContain("<ul");
    const h4 = html(sec("people", "feature", { items: people(4) }));
    expect(h4).toContain("@3xl:w-[calc(33.333%-11px)]");
    expect(h4.indexOf("人1<")).toBeLessThan(h4.indexOf("人2<"));
  });
  it("一覧: 8 人以上は PC 2 列、それ未満は 1 列(最大 760px)。写真の枠を持たない", () => {
    expect(html(sec("people", "list", { items: people(3), }))).toContain("max-w-[760px]");
    expect(html(sec("people", "list", { items: people(8) }))).toContain("@3xl:grid-cols-2");
    expect(html(sec("people", "list", { items: people(3).map((p) => ({ ...p, photo: IMG })) }))).not.toContain("<img");
  });
  it("写真が無くても成り立つ: 名前の 1 文字目の面になる(写真があれば画像)", () => {
    for (const v of ["cards", "feature"]) {
      expect(html(sec("people", v, { items: [person("山田")] }))).not.toContain("<img");
      expect(html(sec("people", v, { items: [person("山田")] }))).toContain(">山<");
      expect(html(sec("people", v, { items: [person("山田", { photo: IMG })] }))).toContain(IMG);
    }
  });
  it("名前が空の人は公開ページに出ない(肩書だけの人も)。人が 0 人ならセクションごと出ない(編集中は出る)", () => {
    const items = [person("山田"), person("", { role: "肩書だけ" })];
    const h = html(sec("people", "cards", { items }));
    expect(h).toContain("山田");
    expect(h).not.toContain("肩書だけ");
    expect(html(sec("people", "cards", { items }), { editing: true })).toContain("肩書だけ");
    expect(html(sec("people", "cards", { items: [person("")] }))).toBe("");
    expect(html(sec("people", "cards", { items: [] }))).toBe("");
    expect(html(sec("people", "cards", { items: [] }), { editing: true })).not.toBe("");
  });
  it("札は空なら出ない。SNS のリンクは http(s) だけ・別のタブ・noopener noreferrer。URL が空なら出ない", () => {
    const withLinks = person("山田", { facts: ["経験 14 年", "", "国家資格"], links: [{ kind: "instagram", url: "https://www.instagram.com/a/" }, { kind: "x", url: "" }] });
    for (const v of ["cards", "feature", "list"]) {
      const h = html(sec("people", v, { items: [withLinks] }));
      expect(h).toContain("経験 14 年");
      expect(h).toContain("国家資格");
      expect(h).toContain('href="https://www.instagram.com/a/" target="_blank" rel="noopener noreferrer"');
      expect(h).not.toContain(">X →<");
      expect((h.match(/<li[^>]*rounded-full border/g) ?? []).length).toBe(2); // 札は 2 つだけ(空の札は出ない)
    }
    // 危ない URL は、保存の正規化で空になるので、そもそもリンクにならない
    const evil = norm("people", { items: [person("山田", { links: [{ kind: "url", url: "javascript:alert(1)" }, { kind: "url", url: "data:text/html,x" }] })] }).props;
    expect(html(sec("people", "cards", evil as unknown as Record<string, unknown>))).not.toContain("javascript");
    expect(html(sec("people", "cards", evil as unknown as Record<string, unknown>))).not.toContain("<a ");
  });
  it("編集中は、長い文でも省略せず・スマホで畳まず、全部の文字を出す", () => {
    const long = x(140);
    expect(html(sec("people", "cards", { items: people(8).map((p) => ({ ...p, bio: long })) }), { editing: true })).not.toContain("line-clamp");
    expect(html(sec("people", "cards", { items: people(8).map((p) => ({ ...p, bio: long })) }))).toContain("line-clamp");
  });
});

describe("お知らせ: いま出すもの(件数・古いものの自動非表示)", () => {
  const props = (items: ReturnType<typeof newsItem>[], limit = 3, staleDays = 180) => ({ items, limit, staleDays });
  const titles = (p: ReturnType<typeof props>, today: string | undefined, cap?: number) => visibleNews(p, today, cap).map((v) => v.item.title);
  it("日数の計算", () => {
    expect(daysBetween("2026-03-10", "2026-03-10")).toBe(0);
    expect(daysBetween("2026-03-01", "2026-03-10")).toBe(9);
    expect(daysBetween("2026-02-28", "2026-03-01")).toBe(1);
    expect(daysBetween("2024-02-28", "2024-03-01")).toBe(2); // うるう年
    expect(daysBetween("2026-03-11", "2026-03-10")).toBe(-1);
  });
  it("新しい順に limit 件だけ。登録が多くても、残りは出さない", () => {
    const items = ["01", "05", "03", "04", "02", "06"].map((d) => newsItem(`n${d}`, `2026-03-${d}`));
    expect(titles(props(items), "2026-03-10")).toEqual(["n06", "n05", "n04"]);
    expect(titles(props(items, 5), "2026-03-10")).toEqual(["n06", "n05", "n04", "n03", "n02"]);
    expect(titles(props(items, 5), "2026-03-10", 4)).toHaveLength(4); // カードは最大 4 件
    expect(titles(props(items, 1), "2026-03-10")).toEqual(["n06"]);
  });
  it("古いお知らせは自動で隠れる: ちょうど staleDays 日前までは出て、1 日でも過ぎると出ない", () => {
    const items = [newsItem("ちょうど", "2026-03-01"), newsItem("1日過ぎ", "2026-02-28")];
    // 2026-03-10 の 9 日前が 03-01、10 日前が 02-28
    expect(titles(props(items, 5, 9), "2026-03-10")).toEqual(["ちょうど"]);
    expect(titles(props(items, 5, 10), "2026-03-10")).toEqual(["ちょうど", "1日過ぎ"]);
    // 日付が進むと、同じ内容でも隠れる(キャッシュされたデータでも、今日の日付で判定される)
    expect(titles(props(items, 5, 9), "2026-03-11")).toEqual([]);
  });
  it("staleDays = 0 は自動で隠さない。日付が空のお知らせは古さを判定せず出し、件数に数える(日付つきの後ろ)", () => {
    const items = [newsItem("古い", "2000-01-01"), newsItem("日付なし"), newsItem("新しい", "2026-03-09")];
    expect(titles(props(items, 5, 0), "2026-03-10")).toEqual(["新しい", "古い", "日付なし"]);
    expect(titles(props(items, 5, 30), "2026-03-10")).toEqual(["新しい", "日付なし"]);
    expect(titles(props(items, 2, 30), "2026-03-10")).toEqual(["新しい", "日付なし"]);
    expect(titles(props(items, 1, 30), "2026-03-10")).toEqual(["新しい"]);
  });
  it("見出しが空は出さない。今日より先の日付は出す。今日の日付が無いときは、古さを判定しない", () => {
    expect(titles(props([newsItem("", "2026-03-09"), newsItem("予告", "2026-04-01")]), "2026-03-10")).toEqual(["予告"]);
    expect(titles(props([newsItem("古い", "2000-01-01")]), undefined)).toEqual(["古い"]);
  });
  it("同じ日付は、入力の順", () => {
    expect(titles(props([newsItem("a", "2026-03-01"), newsItem("b", "2026-03-01")]), "2026-03-10")).toEqual(["a", "b"]);
  });
});

describe("お知らせの表示", () => {
  const items = (n: number) => Array.from({ length: n }, (_, i) => newsItem(`知${i + 1}`, `2026-03-0${9 - i}`, { body: `本${i + 1}` }));
  const withData = (d: Partial<LpData>): LpData => ({ ...FULL_DATA, ...d });
  it.each([["list", 5], ["cards", 4], ["latest", 5]] as const)("%s: 登録 8 件でも、設定の件数(最大 %s 件)だけ出る", (variant, cap) => {
    const p = { items: items(8), limit: 5 };
    const h = html(sec("news", variant, p));
    for (let i = 1; i <= cap; i++) expect(h).toContain(`知${i}<`);
    expect(h).not.toContain(`知${cap + 1}<`);
  });
  it.each(["list", "cards", "latest"])("%s: 1・2・3・4 件がすべて出る", (variant) => {
    for (const n of [1, 2, 3, 4]) {
      const h = html(sec("news", variant, { items: items(n), limit: 5 }));
      for (let i = 1; i <= n; i++) expect(h, `${variant} ${n} 件`).toContain(`知${i}<`);
    }
  });
  it("カード: 1 件 = 横長 1 枚(最大 560px)/ 2 件 = 2 列 / 3 件 = 3 列 / 4 件 = 2×2", () => {
    const h = (n: number) => html(sec("news", "cards", { items: items(n), limit: 4 }));
    expect(h(1)).toContain("max-w-[560px]");
    expect(h(2)).toContain("@3xl:w-[calc(50%-8px)]");
    expect(h(3)).toContain("@3xl:w-[calc(33.333%-11px)]");
    expect(h(4)).toContain("@3xl:w-[calc(50%-8px)]");
  });
  it("一覧: 1 件だけで Instagram があれば、面に入れて「Instagram で最新情報」のリンクを右に出す。無ければ出さない", () => {
    const one = sec("news", "list", { items: items(1) });
    expect(html(one)).toContain("Instagram で最新情報");
    expect(html(one, { data: withData({ instagram: null }) })).not.toContain("Instagram で最新情報");
    expect(html(sec("news", "list", { items: items(2) }))).not.toContain("Instagram で最新情報");
  });
  it("最新を大きく: 写真が無ければ日付を大きく出す。写真があれば画像", () => {
    const h = html(sec("news", "latest", { items: items(2) }));
    expect(h).toContain("2026.03.09");
    expect(h).not.toContain("<img");
    expect(html(sec("news", "latest", { items: [newsItem("a", "2026-03-01", { image: IMG })] }))).toContain(IMG);
    expect(html(sec("news", "latest", { items: [newsItem("a")] }))).toContain("NEWS");
  });
  it("0 件のとき: Instagram があれば誘導の帯とボタン、無ければセクションごと出ない", () => {
    for (const v of ["list", "cards", "latest"]) {
      const none = sec("news", v, { items: [] });
      expect(html(none)).toContain("最新の情報は Instagram で");
      expect(html(none)).toContain('href="https://www.instagram.com/rota_hair/" target="_blank" rel="noopener noreferrer"');
      expect(html(none, { data: withData({ instagram: null }) })).toBe("");
    }
  });
  it("古くなって全部隠れたときも 0 件と同じ(今日の日付で判定)", () => {
    const old = sec("news", "list", { items: [newsItem("古い", "2025-01-01")], staleDays: 90 });
    expect(html(old)).toContain("最新の情報は Instagram で");
    expect(html(old, { data: withData({ instagram: null }) })).toBe("");
    // 日付を進めると、出ていたものが隠れる
    const fresh = sec("news", "list", { items: [newsItem("出る", "2026-03-01")], staleDays: 30 });
    expect(html(fresh)).toContain("出る<");
    expect(html(fresh, { data: withData({ today: "2026-05-01" }) })).not.toContain("出る<");
  });
  it("見出しが空は出ない。日付が空なら日付の欄を出さない。編集中は、全部を出して、公開されないものに印を付ける", () => {
    const p = { items: [newsItem("出る", ""), newsItem("", "2026-03-01", { body: "見出しなし" }), newsItem("古い", "2000-01-01")], staleDays: 90 };
    const pub = html(sec("news", "list", p));
    expect(pub).toContain("出る<");
    expect(pub).not.toContain("<time");
    expect(pub).not.toContain("見出しなし");
    expect(pub).not.toContain("古い<");
    const ed = html(sec("news", "list", p), { editing: true });
    expect(ed).toContain("古い<");
    expect(ed).toContain("公開ページには出ません");
  });
  it("リンク: URL があれば見出しがリンク(http は別のタブ・noopener noreferrer、サイト内は同じタブ)。編集中はリンクにしない", () => {
    const p = { items: [newsItem("外", "2026-03-01", { url: "https://example.com/a" }), newsItem("内", "2026-03-02", { url: "#menu" })] };
    const h = html(sec("news", "list", p));
    expect(h).toContain('href="https://example.com/a" target="_blank" rel="noopener noreferrer"');
    expect(h).toContain('href="#menu"');
    expect(html(sec("news", "list", p), { editing: true })).not.toContain("<a ");
  });
});

describe("連絡手段(サイトの設定)", async () => {
  const c = await import("@/lp/core/contacts");
  const data = (over: Partial<LpData> = {}): LpData => ({ ...FULL_DATA, ...over });
  it("値の検査: 電話・メール・URL・Instagram。危ない値・形の違う値は使えない", () => {
    expect(c.canonicalContactValue("tel", " 03-1234-5678 ")).toBe("03-1234-5678");
    expect(c.canonicalContactValue("tel", "+81 90 (1234) 5678")).toBe("+81 90 (1234) 5678");
    for (const bad of ["abc", "12345", "03-1234-5678;rm", "javascript:alert(1)", ""]) expect(c.canonicalContactValue("tel", bad), bad).toBeNull();
    expect(c.canonicalContactValue("mail", "info@example.com")).toBe("info@example.com");
    for (const bad of ["a@b", "a b@example.com", "info@example.com?subject=x", "javascript:alert(1)//@a.com", "<a@b.co>"]) expect(c.canonicalContactValue("mail", bad), bad).toBeNull();
    for (const k of ["line", "booking", "url"] as const) {
      expect(c.canonicalContactValue(k, "https://example.com/a")).toBe("https://example.com/a");
      for (const bad of ["javascript:alert(1)", "data:text/html,x", "/relative", "#a", "ftp://x.example", "example.com"]) expect(c.canonicalContactValue(k, bad), `${k} ${bad}`).toBeNull();
    }
    expect(c.canonicalContactValue("instagram", "@sample.shop_1")).toBe("sample.shop_1");
    expect(c.canonicalContactValue("instagram", "https://www.instagram.com/sample_shop/")).toBe("sample_shop");
    for (const bad of ["a b", "@", "x".repeat(31), "https://evil.example/sample", "javascript:alert(1)"]) expect(c.canonicalContactValue("instagram", bad), bad).toBeNull();
    expect(c.contactValueError("tel", "")).toMatch(/入力/);
    expect(c.contactValueError("mail", "x")).toMatch(/メールアドレス/);
    expect(c.contactValueError("line", "x")).toMatch(/https/);
  });
  it("設定の連絡手段: 使えない値の手段・ID の重なり・上限超過は捨てる", () => {
    const s = normalizeLpSettings({ contacts: [{ id: "a", kind: "tel", label: x(30), value: "03-1111-2222" }, { id: "a", kind: "line", value: "https://lin.ee/x" }, { id: "b", kind: "mail", value: "bad" }, { id: "auto:tel", kind: "tel", value: "03-1111-2222" }, { id: "", kind: "tel", value: "03-1111-2222" }, "x", null] });
    expect(s.contacts[0]).toEqual({ id: "a", kind: "tel", label: x(12), value: "03-1111-2222" });
    expect(s.contacts.map((m) => m.id).filter((id) => id === "a")).toHaveLength(1);
    expect(s.contacts.some((m) => m.id.includes(":") || m.id === "")).toBe(false);
    expect(normalizeLpSettings({ contacts: Array.from({ length: 20 }, (_, i) => ({ id: `z${i}`, kind: "url", value: "https://example.com/" })) }).contacts).toHaveLength(LP_LIST_MAX.contactSettings);
    expect(normalizeLpSettings({}).contacts).toEqual([]);
    expect(normalizeLpSettings({ contacts: "x" }).contacts).toEqual([]);
  });
  it("予約ボタンの行き先(bookingUrl)は、いままでどおり動く(設定の予約ボタン・自動で選べるネット予約)", () => {
    expect(normalizeLpSettings({ bookingUrl: "https://reserve.example.com/" }).bookingUrl).toBe("https://reserve.example.com/");
    const d = data({ booking: { enabled: true, url: "https://reserve.example.com/" } });
    expect(c.resolveContacts(d).find((l) => l.id === "auto:booking")).toMatchObject({ href: "https://reserve.example.com/", external: true, kind: "booking" });
    expect(c.resolveContacts(data({ booking: { enabled: false, url: "" } })).some((l) => l.id === "auto:booking")).toBe(false);
  });
  it("自動で入る手段: 電話番号・Instagram は設定済みのときだけ。行き先は tel: / mailto: / http(s) だけ", () => {
    const all = c.resolveContacts(data());
    expect(all.map((l) => l.id)).toEqual(["auto:booking", "auto:tel", "auto:instagram", "line1", "mail1"]);
    expect(all.find((l) => l.id === "auto:tel")).toMatchObject({ href: "tel:0312345678", external: false, display: "03-1234-5678" });
    expect(all.find((l) => l.id === "mail1")).toMatchObject({ href: "mailto:info@example.com", label: "メール", external: false });
    expect(all.find((l) => l.id === "line1")).toMatchObject({ href: "https://lin.ee/sample", label: "LINE で相談", external: true });
    expect(all.every((l) => /^(tel:\+?\d+|mailto:[^\s]+|https?:\/\/[^\s]+)$/.test(l.href))).toBe(true);
    expect(c.resolveContacts(EMPTY_DATA)).toEqual([]);
  });
  it("設定の値が壊れていても、危ない行き先は作らない", () => {
    const bad = data({ contacts: [{ id: "x", kind: "url", label: "", value: "javascript:alert(1)" }, { id: "y", kind: "tel", label: "", value: "abc" }, { id: "z", kind: "mail", label: "", value: "a@b" }] as never });
    expect(c.resolveContacts(bad).filter((l) => !l.auto)).toEqual([]);
  });
  it("選ぶ一覧: 未設定の自動の手段も、その旨つきで並ぶ", () => {
    const ch = c.contactChoices(EMPTY_DATA);
    expect(ch.map((x) => [x.id, x.ok])).toEqual([["auto:booking", false], ["auto:tel", false], ["auto:instagram", false]]);
    expect(c.contactChoices(data()).every((x) => x.ok)).toBe(true);
  });
});

describe("予約・問い合わせの表示", () => {
  const m = (...refs: string[]) => refs.map((ref, i) => ({ ref, label: "", note: "", primary: i === 0 }));
  const REFS = ["auto:booking", "auto:tel", "line1", "mail1", "auto:instagram"];
  it.each(["buttons", "cards", "split"])("%s: 1・2・3・4 つ(と 5 つ)の手段がすべて出る", (variant) => {
    for (const n of [1, 2, 3, 4, 5]) {
      const h = html(sec("contact", variant, { methods: m(...REFS.slice(0, n)) }));
      expect((h.match(/data-lp-btn/g) ?? []).length, `${variant} ${n}`).toBe(n);
    }
  });
  it("8 つ登録しても、並べられるのは 6 つまで(7 つ目以降は保存で捨てる)", () => {
    const s = norm("contact", { methods: Array.from({ length: 8 }, () => ({ ref: "auto:tel", label: "", note: "", primary: false })) });
    expect(s.props.methods).toHaveLength(6);
  });
  it("ボタン: 1 つ = 幅 320 / 4 つ = 2×2。主なボタンだけ塗り、他は枠線", () => {
    expect(html(sec("contact", "buttons", { methods: m("auto:tel") }))).toContain("max-w-[320px]");
    expect(html(sec("contact", "buttons", { methods: m(...REFS.slice(0, 4)) }))).toContain("max-w-[640px]");
    const h = html(sec("contact", "buttons", { methods: m("auto:booking", "auto:tel") }));
    expect((h.match(/bg-\(--lp-accent\) text-\(--lp-accent-fg\)/g) ?? []).length).toBe(1);
    expect((h.match(/border-2 border-\(--lp-accent\)/g) ?? []).length).toBe(1);
  });
  it("主なボタンは 1 つだけ(複数あれば先頭、無ければ先頭)", () => {
    const fill = (methods: ReturnType<typeof m>) => (html(sec("contact", "buttons", { methods })).match(/bg-\(--lp-accent\) text-\(--lp-accent-fg\)/g) ?? []).length;
    expect(fill(m("auto:booking", "auto:tel").map((x) => ({ ...x, primary: true })))).toBe(1);
    expect(fill(m("auto:booking", "auto:tel").map((x) => ({ ...x, primary: false })))).toBe(1);
  });
  it("手段のカード: 電話は番号を大きく出す。1 枚 = 横長 / 2 枚 = 2 列 / 3 枚 = 3 列", () => {
    expect(html(sec("contact", "cards", { methods: m("auto:tel") }))).toContain("max-w-[560px]");
    expect(html(sec("contact", "cards", { methods: m("auto:booking", "auto:tel") }))).toContain("@3xl:w-[calc(50%-8px)]");
    expect(html(sec("contact", "cards", { methods: m(...REFS.slice(0, 3)) }))).toContain("@3xl:w-[calc(33.333%-11px)]");
    expect(html(sec("contact", "cards", { methods: m("auto:tel") }))).toContain("03-1234-5678");
  });
  it("アイコンには必ず文字のラベルが付く(名前は空なら、種類の既定の名前)", () => {
    for (const v of ["buttons", "cards", "split"]) {
      const h = html(sec("contact", v, { methods: m("auto:tel", "auto:booking", "mail1", "line1") }));
      for (const t of ["電話", "ネット予約", "メール", "LINE で相談"]) expect(h, `${v} ${t}`).toContain(t);
    }
    expect(html(sec("contact", "buttons", { methods: [{ ref: "auto:tel", label: "お電話はこちら", note: "", primary: true }] }))).toContain("お電話はこちら");
  });
  it("使えない手段(電話番号が未設定・登録のない手段)は公開ページに出ない。ひとつも出せなければセクションごと出ない(編集中は案内を出す)", () => {
    const s = sec("contact", "buttons", { methods: m("auto:tel", "auto:booking", "missing") });
    const h = html(s, { data: EMPTY_DATA });
    expect(h).toBe("");
    expect(html(s, { data: EMPTY_DATA, editing: true })).toContain("いま使えません");
    expect((html(s, { data: { ...EMPTY_DATA, shop: { ...EMPTY_DATA.shop, phone: "03-1111-2222" } } }).match(/data-lp-btn/g) ?? []).length).toBe(1);
    expect(html(sec("contact", "buttons", { methods: [] }))).toBe("");
  });
  it("リンクは安全なものだけ(tel: / mailto: / http(s))。外のサイトは別のタブ・noopener noreferrer", () => {
    const h = html(sec("contact", "buttons", { methods: m(...REFS) }));
    const hrefs = [...h.matchAll(/href="([^"]*)"/g)].map((x) => x[1]);
    expect(hrefs.length).toBe(5);
    for (const href of hrefs) expect(href).toMatch(/^(tel:\+?\d+|mailto:[^\s]+|https?:\/\/[^\s]+)$/);
    expect(h).not.toContain("javascript:");
    const external = [...h.matchAll(/<a [^>]*>/g)].map((x) => x[0]).filter((a) => /href="https?:/.test(a));
    expect(external.length).toBe(3);
    for (const a of external) expect(a).toContain('target="_blank" rel="noopener noreferrer"');
    for (const a of [...h.matchAll(/<a [^>]*>/g)].map((x) => x[0]).filter((a) => /href="(tel|mailto):/.test(a))) expect(a).not.toContain("target=");
  });
  it("長い英数字(メールアドレス・URL)も折り返す指定が付く(はみ出さない)", () => {
    const long = `${"a".repeat(60)}@example.com`;
    const d: LpData = { ...FULL_DATA, contacts: [{ id: "m", kind: "mail", label: "", value: long }] };
    for (const v of ["buttons", "cards", "split"]) expect(html(sec("contact", v, { methods: m("m") }), { data: d })).toMatch(/\[overflow-wrap:anywhere\][^>]*>a{60}@example\.com/);
  });
});

describe("AI: 事実は書き直さない(電話・メール・URL・日付・SNS・名前・人数・手段の種類と数)", () => {
  const FACT = /03-\d{4}|@example|https?:|2026-|instagram\.com|\+81/;
  it("人・スタッフ: AI に見せるのは、見出し・要約・紹介文だけ", () => {
    const s = norm("people", { items: [person("山田花子", { bio: "紹介文です", facts: ["経験 14 年", "国家資格", ""], links: [{ kind: "instagram", url: "https://www.instagram.com/hanako/" }, { kind: "x", url: "" }] })] }) as LpSection;
    const f = currentFields(s);
    expect(Object.keys(f).sort()).toEqual(["heading", "items", "lead", "variant"]);
    expect(f.items).toEqual([{ bio: "紹介文です" }]);
    const json = JSON.stringify(f);
    for (const fact of ["山田花子", "経験 14 年", "国家資格", "instagram.com", "肩書"]) expect(json).not.toContain(fact);
    expect(textParts(s).map((p) => p.path)).toEqual(["heading", "lead", "items.0.bio"]);
  });
  it("人・スタッフ: 案を反映しても、名前・肩書・札・SNS・写真・人数は変わらない(紹介文だけ変わる)", () => {
    const s = norm("people", { items: [person("山田花子", { bio: "元の紹介", facts: ["経験 14 年", "", ""], photo: IMG, links: [{ kind: "instagram", url: "https://www.instagram.com/hanako/" }, { kind: "x", url: "" }] }), person("佐藤太郎")] }) as LpSection;
    const hostile = { variant: "list", heading: "新見出し", lead: "新要約", items: [{ bio: "新しい紹介", name: "別人", facts: ["経験 99 年"], links: [{ url: "https://evil.example/" }] }, { bio: "2 人目" }, { bio: "3 人目(増やしても使わない)" }] };
    const next = applyProposal(s, hostile, null) as LpSectionOf<"people">;
    expect(next.variant).toBe("list");
    expect(next.props.heading).toBe("新見出し");
    expect(next.props.items).toHaveLength(2);
    expect(next.props.items[0]).toEqual({ ...(s as LpSectionOf<"people">).props.items[0], bio: "新しい紹介" });
    expect(next.props.items[1]).toEqual({ ...(s as LpSectionOf<"people">).props.items[1], bio: "2 人目" });
    expect(JSON.stringify(next.props)).not.toContain("evil.example");
  });
  it("お知らせ: AI に見せるのは見出しと要約だけ。日付・見出し・本文・札・URL は渡さず、案を反映しても変わらない", () => {
    const s = norm("news", { items: [newsItem("休業のお知らせ", "2026-03-01", { body: "3 月 5 日は休みます", tag: "休業", url: "https://example.com/n" })] }) as LpSection;
    const f = currentFields(s);
    expect(Object.keys(f).sort()).toEqual(["heading", "lead", "variant"]);
    expect(JSON.stringify(f)).not.toMatch(FACT);
    expect(JSON.stringify(f)).not.toContain("休業");
    expect(textParts(s).map((p) => p.path)).toEqual(["heading", "lead"]);
    const next = applyProposal(s, { variant: "cards", heading: "新", lead: "要約", items: [{ title: "改ざん", date: "2030-01-01" }], limit: 1, staleDays: 0 }, null) as LpSectionOf<"news">;
    expect(next.props.items).toEqual((s as LpSectionOf<"news">).props.items);
    expect(next.props.limit).toBe(3);
    expect(next.props.staleDays).toBe(180);
    expect(next.props.heading).toBe("新");
  });
  it("予約・問い合わせ: AI に見せるのは見出しと要約だけ。手段の種類・数・受付時間・行き先は変わらない", () => {
    const s = norm("contact", { methods: [{ ref: "auto:tel", label: "電話", note: "受付 10:00〜19:00", primary: true }, { ref: "line1", label: "", note: "", primary: false }] }) as LpSection;
    const f = currentFields(s);
    expect(Object.keys(f).sort()).toEqual(["heading", "lead", "variant"]);
    expect(JSON.stringify(f)).not.toContain("19:00");
    const next = applyProposal(s, { variant: "cards", heading: "新", lead: "要約", methods: [{ ref: "evil", note: "24 時間" }], primary: true }, null) as LpSectionOf<"contact">;
    expect(next.props.methods).toEqual((s as LpSectionOf<"contact">).props.methods);
    expect(next.props.heading).toBe("新");
  });
  it("AI の答えの形(zod)に、事実の項目が無い", () => {
    for (const t of ["people", "news", "contact"] as const) {
      const keys = Object.keys(SECTION_AI_FIELDS[t]);
      for (const bad of ["name", "role", "facts", "links", "photo", "date", "url", "tag", "methods", "limit", "staleDays", "image", "note", "ref"]) expect(keys, `${t}.${bad}`).not.toContain(bad);
      expect(() => proposalSchema(t)).not.toThrow();
    }
    expect(Object.keys(SECTION_AI_FIELDS.people)).toEqual(["heading", "lead", "items"]);
    expect(Object.keys(SECTION_AI_FIELDS.news)).toEqual(["heading", "lead"]);
    expect(Object.keys(SECTION_AI_FIELDS.contact)).toEqual(["heading", "lead"]);
  });
});

describe("画面に固定する予約・連絡ボタン", async () => {
  const c = await import("@/lp/core/contacts");
  const doc = (fixedCta: unknown) => normalizeLpDoc({ v: 1, fixedCta, sections: [] });
  const view = (fixedCta: unknown, data: LpData = FULL_DATA) => renderToStaticMarkup(createElement(LpView, { doc: doc(fixedCta), data }));
  it("保存済みのページ(この設定ができる前)は「出さない」。新しいページは「下の帯」", () => {
    expect(normalizeLpDoc({ v: 1, sections: [] }).fixedCta).toEqual({ mode: "none", items: [] });
    expect(normalizeLpDoc({ v: 1, fixedCta: null, sections: [] }).fixedCta).toEqual({ mode: "none", items: [] });
    expect(starterDoc(() => "s").fixedCta).toEqual({ mode: "bottom", items: [] });
  });
  it("壊れた設定は直る(知らない方式は出さない・手段は 3 つまで・重なりは 1 つに)", () => {
    expect(doc({ mode: "evil" }).fixedCta.mode).toBe("none");
    expect(doc({ mode: "side", items: ["a", "a", "b", "c", "d", 5, ""] }).fixedCta).toEqual({ mode: "side", items: ["a", "b", "c"] });
    expect(doc({ mode: "bottom", items: "x" }).fixedCta.items).toEqual([]);
  });
  it("「出さない」のページの HTML には、固定ボタンのものが何も入らない(既存の公開ページは変わらない)", () => {
    const h = view({ mode: "none" });
    expect(h).not.toContain("lp-fixed");
    expect(view(undefined)).toBe(h);
  });
  it("下の帯: sticky の枠(高さ 0)に重ね、末尾に余白を足す。左から重要度の低い順で、主なボタンがいちばん右", () => {
    const h = view({ mode: "bottom" });
    expect(h).toContain("lp-fixed-spacer");
    expect(h).toContain("lp-fixed-wrap");
    expect(h).not.toContain("lp-fixed-side");
    const labels = [...h.matchAll(/class="lp-fixed-label">([^<]*)</g)].map((m) => m[1]);
    expect(labels).toEqual(["LINE で相談", "電話", "ネット予約"]); // 優先順の逆(左が低い)
    expect(labels).toHaveLength(3);
    expect(labels[labels.length - 1]).toBe("ネット予約");
    expect(h.match(/lp-fixed-btn" data-primary/g)).toHaveLength(1);
    expect(h.indexOf("data-primary")).toBeGreaterThan(h.indexOf("電話"));
  });
  it("右端のタブ: 主なボタン 1 つだけ(パソコン用)。スマホは下の帯", () => {
    const h = view({ mode: "side" });
    expect(h).toContain("lp-fixed-side");
    expect((h.match(/class="lp-fixed-side"/g) ?? []).length).toBe(1);
    expect(h).toContain("lp-fixed-bar");
  });
  it("手段を選べる: 選んだ順に並び、最後が主なボタン。使えない手段は飛ばす", () => {
    const links = c.fixedCtaLinks({ mode: "bottom", items: ["mail1", "missing", "auto:tel"] }, FULL_DATA);
    expect(links.map((l) => l.id)).toEqual(["mail1", "auto:tel"]);
  });
  it("連絡手段がひとつも使えないページでは出さない", () => {
    expect(view({ mode: "bottom" }, EMPTY_DATA)).not.toContain("lp-fixed");
    expect(c.fixedCtaLinks({ mode: "bottom", items: [] }, EMPTY_DATA)).toEqual([]);
  });
  it("自動の選び方: ネット予約 → 電話 → LINE の優先で最大 3 つ(予約が主)。電話だけのお店は電話が主", () => {
    expect(c.fixedCtaLinks({ mode: "bottom", items: [] }, FULL_DATA).map((l) => l.id)).toEqual(["line1", "auto:tel", "auto:booking"]);
    const telOnly = { ...EMPTY_DATA, shop: { ...EMPTY_DATA.shop, phone: "03-1111-2222" } };
    expect(c.fixedCtaLinks({ mode: "bottom", items: [] }, telOnly).map((l) => l.id)).toEqual(["auto:tel"]);
  });
  it("リンクは安全なものだけ(tel: / mailto: / http(s))", () => {
    const h = view({ mode: "side" });
    const hrefs = [...h.matchAll(/<a href="([^"]*)"[^>]*class="lp-fixed/g)].map((m) => m[1]);
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs) expect(href).toMatch(/^(tel:\+?\d+|mailto:[^\s]+|https?:\/\/[^\s]+)$/);
  });
});
