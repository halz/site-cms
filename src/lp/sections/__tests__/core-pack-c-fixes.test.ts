// PR #7 のレビュー・QA の指摘への修正のテスト。
// 0 件の描画(3 種 × 3 案 × 公開・編集)・お知らせ「最新を大きく」の編集画面・連絡手段の長さと全角の電話番号・固定ボタンの自動選択・右端のタブの作り・追加の一覧の名前
import { readFileSync } from "node:fs";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LP_SECTIONS, type LpData, type LpSection, newSection, normalizeLpDoc } from "@/lp/core/doc";
import { CONTACT_LIMITS, canonicalContactValue, contactValueError, fixedCtaLinks, normalizeContacts, resolveContacts, telDigits } from "@/lp/core/contacts";
import { EMPTY_DATA, FULL_DATA } from "@/lp/core/__tests__/fixtures";
import { type LpTextRender, plainText } from "@/lp/ui/section-kit";
import { LpView } from "@/lp/ui/lp-view";
import { LpSectionView } from "../views";
import { newNewsItem } from "../core/news/def";

type T = "people" | "news" | "contact";
function sec(type: T, variant: string, props: Record<string, unknown>): LpSection {
  const s = newSection(type, "t1");
  return { ...s, variant, props: { ...s.props, ...props } } as unknown as LpSection;
}
/** 場所(path)を data-path に出す文字の描画(編集画面で、直接編集の行き先がどの項目かを見る) */
const pathText: LpTextRender = ({ path, value, as }) => createElement(as, { "data-path": path }, value as ReactNode);
const html = (s: LpSection, o: { editing?: boolean; data?: LpData; text?: LpTextRender } = {}) =>
  renderToStaticMarkup(createElement(LpSectionView, { section: s, data: o.data ?? FULL_DATA, text: o.text ?? plainText, editing: o.editing ?? false }));
const NO_IG: LpData = { ...FULL_DATA, instagram: null };

describe("0 件: 3 種類 × 3 案 × 公開・編集", () => {
  const EMPTY_PROPS: Record<T, Record<string, unknown>> = { people: { items: [] }, news: { items: [] }, contact: { methods: [] } };
  const HINT: Record<T, string> = { people: "人はまだありません", news: "お知らせはまだありません", contact: "連絡手段はまだありません" };
  const cases = (["people", "news", "contact"] as const).flatMap((t) => LP_SECTIONS[t].variants.map((v) => [t, v.id] as const));
  it.each(cases)("%s / %s: 公開ページは出さない(お知らせは Instagram が無いとき)", (t, v) => {
    expect(html(sec(t, v, EMPTY_PROPS[t]), { data: NO_IG })).toBe("");
  });
  it.each(cases)("%s / %s: 編集画面は落ちずに、見出しと追加の案内を出す", (t, v) => {
    const h = html(sec(t, v, EMPTY_PROPS[t]), { editing: true, data: NO_IG });
    expect(h).toContain("<section");
    expect(h).toContain(HINT[t]);
    expect(h).toContain("<h2");
  });
  it("人・スタッフ「1 人を大きく」: 編集画面で 0 人にしても落ちない(以前は people[0] を先に読んで落ちた)", () => {
    expect(() => html(sec("people", "feature", { items: [] }), { editing: true })).not.toThrow();
  });
  it("お知らせ: 0 件でも、Instagram があれば公開ページには誘導の帯が出る(3 案とも)", () => {
    for (const v of ["list", "cards", "latest"]) expect(html(sec("news", v, { items: [] }))).toContain("最新の情報は Instagram で");
  });
  it("使えない手段だけの予約・問い合わせは、公開は出さず、編集画面は落ちない", () => {
    for (const v of ["buttons", "cards", "split"]) {
      const s = sec("contact", v, { methods: [{ ref: "missing", label: "", note: "", primary: true }] });
      expect(html(s, { data: EMPTY_DATA })).toBe("");
      expect(() => html(s, { editing: true, data: EMPTY_DATA })).not.toThrow();
    }
  });
});

describe("お知らせ「最新を大きく」: 編集画面も公開ページと同じ 1 件を大きく出す", () => {
  const n = (title: string, date: string) => ({ ...newNewsItem(), title, date });
  // 入力順: 0 = 古い(181 日前 = 公開されない)/ 1 = 先月 / 2 = いちばん新しい / 3 = 今月
  const items = [n("古い", "2026-06-10"), n("先月", "2026-11-01"), n("最新", "2026-12-05"), n("今月", "2026-12-01")];
  const data = { ...FULL_DATA, today: "2026-12-08" };
  const s = sec("news", "latest", { items, limit: 3, staleDays: 180 });
  const titles = (h: string) => [...h.matchAll(/data-path="items\.(\d+)\.title"/g)].map((m) => Number(m[1]));
  it("公開ページ: いちばん新しい(公開される)1 件が先頭。古いものは出ない", () => {
    expect(titles(html(s, { data, text: pathText }))).toEqual([2, 3, 1]);
  });
  it("編集画面: 大きな枠は公開ページと同じ 1 件(項目 2)。残りは入力順で、公開されないものも薄く出る。行き先は項目の番号のまま", () => {
    const h = html(s, { data, text: pathText, editing: true });
    expect(titles(h)).toEqual([2, 0, 1, 3]);
    expect(h).toContain("公開ページには出ません");
  });
  it("公開されるものが 1 件も無いとき(編集画面だけ): 入力順の先頭を薄く出す", () => {
    const old = sec("news", "latest", { items: [n("古い 1", "2025-01-01"), n("古い 2", "2025-02-01")], staleDays: 180 });
    expect(titles(html(old, { data, text: pathText, editing: true }))).toEqual([0, 1]);
  });
});

describe("連絡手段の値: 長さはサーバーでも確かめる(切らずにエラー)", () => {
  const mailOf = (len: number) => `${"a".repeat(len - "@example.com".length)}@example.com`;
  it("上限ちょうど(500 字)は使え、+1 は使えない。切って別の宛先にはしない", () => {
    expect(CONTACT_LIMITS.value).toBe(500);
    expect(canonicalContactValue("mail", mailOf(500))).toBe(mailOf(500));
    expect(canonicalContactValue("mail", mailOf(501))).toBeNull();
    expect(canonicalContactValue("mail", mailOf(612))).toBeNull();
    const url = (len: number) => `https://example.com/${"a".repeat(len - "https://example.com/".length)}`;
    expect(canonicalContactValue("url", url(500))).toBe(url(500));
    expect(canonicalContactValue("url", url(501))).toBeNull();
    expect(canonicalContactValue("tel", `03${"1".repeat(499)}`)).toBeNull();
  });
  it("エラーの文言は、種類の検査より先に長さを言う(どの種類でも)", () => {
    for (const k of ["tel", "mail", "line", "booking", "url", "instagram"] as const) {
      expect(contactValueError(k, "x".repeat(501)), k).toMatch(/500 字までです/);
      expect(contactValueError(k, "x".repeat(500)), k).not.toMatch(/500 字までです/);
    }
  });
  it("設定の読み込み(normalizeContacts)も、長すぎる値の手段は残さない", () => {
    const rows = [{ id: "m1", kind: "mail", label: "", value: mailOf(612) }, { id: "m2", kind: "mail", label: "", value: mailOf(500) }];
    expect(normalizeContacts(rows).map((c) => c.id)).toEqual(["m2"]);
  });
});

describe("電話番号: 全角の数字・ハイフン・括弧・空白は半角に直してから検査する", () => {
  it.each([
    ["０３−１２３４−５６７８", "03-1234-5678"],
    ["０３－１２３４－５６７８", "03-1234-5678"],
    ["０３ー１２３４ー５６７８", "03-1234-5678"],
    ["（０３）１２３４−５６７８", "(03)1234-5678"],
    ["＋８１　９０　１２３４　５６７８", "+81 90 1234 5678"],
    ["03－1234−５６７８", "03-1234-5678"],
    ["03-1234-5678", "03-1234-5678"],
  ])("%s → %s", (raw, saved) => {
    expect(canonicalContactValue("tel", raw)).toBe(saved);
    expect(telDigits(raw)).toBe(saved.replace(/[^\d+]/g, ""));
  });
  it("tel: のリンクは数字と + だけ(全角で入れても同じ形)", () => {
    const l = resolveContacts({ ...FULL_DATA, shop: { ...FULL_DATA.shop, phone: "０３−１２３４−５６７８" }, contacts: [{ id: "t2", kind: "tel", label: "", value: "０９０－１２３４－５６７８" }] });
    expect(l.find((x) => x.id === "auto:tel")?.href).toBe("tel:0312345678");
    expect(l.find((x) => x.id === "t2")?.href).toBe("tel:09012345678");
  });
  it("電話でないもの(文字だけ・桁が足りない・記号の混ざり)は、引き続き使えない", () => {
    for (const bad of ["あいうえお", "１２３", "０３−１２３４−５６７８；rm", "電話番号", "ｊａｖａｓｃｒｉｐｔ：１２３４５６"]) expect(canonicalContactValue("tel", bad), bad).toBeNull();
  });
  it("電話以外の種類には影響しない(メール・URL・Instagram の全角は、これまでどおり使えない)", () => {
    expect(canonicalContactValue("mail", "ｉｎｆｏ＠example.com")).toBeNull();
    expect(canonicalContactValue("url", "ｈｔｔｐｓ：／／example.com")).toBeNull();
    expect(canonicalContactValue("instagram", "＠sample")).toBeNull();
    expect(canonicalContactValue("mail", "info@example.com")).toBe("info@example.com");
  });
});

describe("固定ボタン「自動で選ぶ」: 同じ種類は 1 つだけ", () => {
  const data: LpData = {
    ...FULL_DATA,
    contacts: [
      { id: "hp", kind: "booking", label: "ホットペッパー", value: "https://example.com/hp" },
      { id: "rk", kind: "booking", label: "楽天ビューティ", value: "https://example.com/rk" },
      { id: "ln", kind: "line", label: "", value: "https://lin.ee/x" },
    ],
  };
  it("外部予約を 2 件登録しても、ネット予約は 1 つ(自動で入る予約ボタンが先)", () => {
    const ids = fixedCtaLinks({ mode: "bottom", items: [] }, data).map((l) => l.id);
    expect(ids).toEqual(["ln", "auto:tel", "auto:booking"]);
    expect(ids.filter((i) => i === "hp" || i === "rk" || i === "auto:booking")).toHaveLength(1);
  });
  it("予約ボタンの行き先が無いときは、登録した予約サイトの先頭が残る", () => {
    const d = { ...data, booking: { enabled: false, url: "" } };
    const ids = fixedCtaLinks({ mode: "bottom", items: [] }, d).map((l) => l.id);
    expect(ids).toEqual(["ln", "auto:tel", "hp"]);
  });
  it("同じ種類が多くても、残りの種類で埋まる(最大 3 つ・種類は重ならない)", () => {
    const d: LpData = { ...data, contacts: [...data.contacts!, { id: "m1", kind: "mail", label: "", value: "a@example.com" }, { id: "u1", kind: "url", label: "", value: "https://example.com/u" }] };
    const kinds = fixedCtaLinks({ mode: "bottom", items: [] }, d).map((l) => l.kind);
    expect(kinds).toHaveLength(3);
    expect(new Set(kinds).size).toBe(3);
  });
  it("手段を自分で選んだとき(items)は、同じ種類でもそのまま並べる", () => {
    expect(fixedCtaLinks({ mode: "bottom", items: ["hp", "rk"] }, data).map((l) => l.id)).toEqual(["hp", "rk"]);
  });
});

describe("固定ボタン「右端のタブ」: 幅 48px の縦書き。名前が長くてもはみ出さない", () => {
  const css = readFileSync(new URL("../../ui/lp-fixed-cta.css", import.meta.url), "utf8");
  const block = (sel: string) => css.match(new RegExp(`${sel.replace(/[.]/g, "\\.")}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
  it("外側(a)は横書きの 48px の箱。縦書きは中の文字(span)だけ", () => {
    const outer = block(".lp-fixed-side");
    expect(outer).toMatch(/(?:^|\s)width:\s*48px/);
    expect(outer).toMatch(/max-width:\s*48px/);
    expect(outer).not.toMatch(/writing-mode/);
    const inner = block(".lp-fixed-side-text");
    expect(inner).toMatch(/writing-mode:\s*vertical-rl/);
    expect(inner).toMatch(/max-height:/);
    expect(inner).toMatch(/overflow:\s*hidden/);
  });
  it("HTML: タブの中に、縦書きの文字の span が 1 つ", () => {
    const doc = normalizeLpDoc({ v: 1, fixedCta: { mode: "side" }, sections: [] });
    const h = renderToStaticMarkup(createElement(LpView, { doc, data: FULL_DATA }));
    expect(h).toMatch(/class="lp-fixed-side"[^>]*><span class="lp-fixed-side-text">/);
  });
});

describe("追加の一覧の名前: 新しい「予約・問い合わせ」と、既存の予約ボタンの帯を見分けられる", () => {
  it("名前は重ならず、既存の種類の ID は変わらない", () => {
    expect(LP_SECTIONS.cta.label).toBe("予約ボタンの帯");
    expect(LP_SECTIONS.contact.label).toBe("予約・問い合わせ");
    const labels = Object.values(LP_SECTIONS).map((d) => d.label);
    expect(new Set(labels).size).toBe(labels.length);
    expect(Object.keys(LP_SECTIONS)).toEqual(expect.arrayContaining(["cta", "contact"]));
    expect(LP_SECTIONS.cta.description).toContain("ボタン 1 つ");
    expect(LP_SECTIONS.contact.description).toContain("連絡手段を並べる");
  });
  it("公開ページの HTML は変わらない(表示名は管理画面だけ)", () => {
    const s = newSection("cta", "t1");
    expect(html(s as unknown as LpSection)).not.toContain("予約ボタンの帯");
  });
});
