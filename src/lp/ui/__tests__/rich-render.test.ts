// 太字とリンクの表示(公開ページ)。記号を使っていない文章の HTML は 1 バイトも変わらないこと、記号を使った文章が安全に描かれることを確かめる
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { defaultProps, type LpDoc, type LpSection, LP_SECTION_TYPES, normalizeLpDoc, sectionDef } from "@/lp/core/doc";
import { ALL_CASES, allTypesDoc, FULL_DATA, richSection } from "@/lp/core/__tests__/fixtures";
import { stringLeaves } from "@/lp/core/sample";
import { isRichPath, richPlain } from "@/lp/core/rich";
import legacy from "@/lp/core/__tests__/fixtures/main-4e0cf49-docs.json";
import { LpSectionView } from "@/lp/sections/views";
import { LpView } from "../lp-view";
import { type LpTextRender, plainText } from "../section-kit";

/** 太字・リンクを描かない(これまでの描き方)。rich の指定を無視して値をそのまま出す */
const before: LpTextRender = (t) => plainText({ ...t, rich: false });
const page = (doc: LpDoc, text: LpTextRender) => renderToStaticMarkup(createElement(LpView, { doc, data: FULL_DATA, text, motion: true }));
const sec = (s: LpSection, text: LpTextRender) => renderToStaticMarkup(createElement(LpSectionView, { section: s, data: FULL_DATA, text, editing: false }));

const legacyDocs = legacy as unknown as { starter: LpDoc; defaults: LpDoc; rich: LpDoc };

describe("記号を使っていない文章の公開 HTML は変わらない", () => {
  it.each(["standard", "parallax"] as const)("14 種類を並べたページ(%s)", (layout) => {
    const doc = allTypesDoc(layout);
    expect(page(doc, plainText)).toBe(page(doc, before));
  });
  it.each(["starter", "defaults", "rich"] as const)("段階 1A より前に保存した文書(%s)", (key) => {
    const doc = normalizeLpDoc(legacyDocs[key]);
    expect(page(doc, plainText)).toBe(page(doc, before));
  });
  it.each(ALL_CASES)("$type / $variant", ({ type, variant }) => {
    const s = richSection(type, variant, "x1");
    expect(sec(s, plainText)).toBe(sec(s, before));
  });
  it("「\\*」「[ ]」「**」が、記号にならない形で入っている文章は、そのまま(文字として)出る", () => {
    for (const body of ["営業時間 *要予約*", "a\\*b \\[c\\]", "** 注 ** 意", "[a] (b)", "**太字", "価格 [税込]"]) {
      const s = { ...richSection("concept", "center", "x1"), props: { heading: "h", body, image: null } } as LpSection;
      expect(sec(s, plainText), body).toBe(sec(s, before));
      expect(sec(s, plainText)).toContain(body.replace(/&/g, "&amp;"));
    }
  });
});

describe("太字とリンクの描き方", () => {
  const withBody = (body: string) => ({ ...richSection("concept", "center", "x1"), props: { heading: "見出し", body, image: null } }) as LpSection;
  it("太字は <strong>、リンクは <a>。HTML は文字として出る", () => {
    const html = sec(withBody("お電話か**ネット**で。<script>alert(1)</script> [予約](/menu)"), plainText);
    expect(html).toContain('<strong class="lp-rich-strong">ネット</strong>');
    expect(html).toContain('<a href="/menu" class="lp-rich-link">予約</a>');
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>");
  });
  it("外部のリンクは新しいタブ + noopener noreferrer + 読み上げの補足。tel・mailto・内部・ページ内は同じタブ", () => {
    const html = sec(withBody("[外部](https://example.com/a) [電話](tel:0312345678) [メール](mailto:info@example.com) [内](/menu) [中](#access)"), plainText);
    expect(html).toContain('<a href="https://example.com/a" class="lp-rich-link" target="_blank" rel="noopener noreferrer">外部<span class="sr-only">（新しいタブで開きます）</span></a>');
    for (const h of ["tel:0312345678", "mailto:info@example.com", "/menu", "#access"]) expect(html).toContain(`<a href="${h}" class="lp-rich-link">`);
    expect(html.match(/target="_blank"/g)).toHaveLength(1);
  });
  it("使えない行き先は、リンクにならない(文字だけ出る)", () => {
    for (const bad of ["javascript:alert1", "data:text/html,x", "//evil.example", "vbscript:x", "JaVaScRiPt:x", "file:///etc/passwd"]) {
      const html = sec(withBody(`[押す](${bad})`), plainText);
      expect(html, bad).not.toContain("<a ");
      expect(html, bad).not.toContain(bad);
      expect(html, bad).toContain(">押す<");
    }
  });
  it("行き先らしい形でない括弧は、リンクにならず、書いた字のまま出る(HTML としては出さない)", () => {
    for (const v of ["[押す](foo)", "[注](備考)", "[昼](11:30-14:00)", "[注](1)", "[店](www.example.com)", "[x](foo/bar)"]) {
      const html = sec(withBody(v), plainText);
      expect(html, v).not.toContain("<a ");
      expect(html, v).toContain(`>${v}<`);
    }
  });
  it("文字のままの形の中に、リンクの形が入っていても、リンクにならない(新しいリンクを作らない)", () => {
    for (const v of ["[x](foo[押す](https://evil.example))", "[x](備考[a](/access))"]) {
      const html = sec(withBody(v), plainText);
      expect(html, v).not.toContain("<a ");
      expect(html, v).not.toContain("href=");
    }
  });
  it("リンクの中の太字・属性の注入", () => {
    const html = sec(withBody('[**予約**](https://example.com/"onmouseover="x)'), plainText);
    expect(html).not.toContain("onmouseover");
    expect(sec(withBody("[**予約**](/menu)"), plainText)).toContain('<a href="/menu" class="lp-rich-link"><strong class="lp-rich-strong">予約</strong></a>');
  });
  it("太字・リンクを使えない欄(見出し・ボタンの文字)では、記号のまま出る", () => {
    const s = { ...richSection("concept", "center", "x1"), props: { heading: "**見出し**", body: "b", image: null } } as LpSection;
    const html = sec(s, plainText);
    expect(html).toContain("**見出し**");
    expect(html).not.toContain("<strong");
  });
  it("使える欄は def.ts の rich で決まる(複数行の文章だけ)", () => {
    expect(isRichPath(sectionDef("concept").rich, "body")).toBe(true);
    expect(isRichPath(sectionDef("concept").rich, "heading")).toBe(false);
    expect(isRichPath(sectionDef("faq").rich, "items.3.a")).toBe(true);
    expect(isRichPath(sectionDef("faq").rich, "items.3.q")).toBe(false);
    expect(sectionDef("hero").rich).toBeUndefined();
  });
});

describe("def.ts の rich の書き方", () => {
  const richDoc = allTypesDoc();
  it("どの指定も、見本の文書の文字の欄に当たる(書き間違いがない)", () => {
    for (const type of LP_SECTION_TYPES) {
      const patterns = sectionDef(type).rich ?? [];
      const sections = richDoc.sections.filter((s) => s.type === type);
      const leaves = [...sections.flatMap((s) => stringLeaves(s.props)), ...stringLeaves(defaultProps(type))].map((l) => l.path);
      for (const pat of patterns) expect(leaves.some((p) => isRichPath([pat], p)), `${type}: ${pat}`).toBe(true);
    }
  });
  it("見出し・ボタン・価格・名前などの 1 行の欄は含まない", () => {
    const oneLine = /(^|\.)(title|heading|eyebrow|label|name|price|value|unit|duration|caption|period|tag|role|attribute|q|button\..*|footnote|desc)$/;
    // サービス一覧(P7a)の説明(items.*.desc)は、1〜2 文の複数行の欄(価格表の desc のような 1 行の欄ではない)
    for (const type of LP_SECTION_TYPES) for (const pat of sectionDef(type).rich ?? []) expect(oneLine.test(pat) && !(type === "service" && pat === "items.*.desc"), `${type}: ${pat}`).toBe(false);
  });
  it("richPlain は、保存値から記号を外した文字を返す", () => {
    expect(richPlain("**a**[b](/c)")).toBe("ab");
  });
});

describe("このサイトのページへのリンク(page:<ID>)の表示", () => {
  const withBody = (body: string) => ({ ...richSection("concept", "center", "x1"), props: { heading: "見出し", body, image: null } }) as LpSection;
  const doc = (body: string): LpDoc => ({ ...allTypesDoc("standard"), sections: [withBody(body)] });
  const view = (body: string, pageLinks: Record<number, string> | undefined) =>
    renderToStaticMarkup(createElement(LpView, { doc: doc(body), data: FULL_DATA, site: { nav: { mode: "anchors", items: [], fit: "md" }, footer: { pages: true, hours: true, sns: true, note: "" }, shared: false, pageLinks } }));
  it("公開中のページは、同じタブのリンク(/ か /<URL 名>)。URL 名を変えたら、リンクも新しい URL", () => {
    expect(view("[予約](page:3)と[ホーム](page:1)", { 1: "/", 3: "/reserve" })).toContain('<a href="/reserve" class="lp-rich-link">予約</a>と<a href="/" class="lp-rich-link">ホーム</a>');
    const html = view("[予約](page:3)", { 3: "/yoyaku" });
    expect(html).toContain('<a href="/yoyaku" class="lp-rich-link">予約</a>');
    expect(html).not.toMatch(/<a href="\/yoyaku"[^>]*target=/); // 同じタブ
  });
  it("未公開・消えたページ・行き先の一覧が無いとき: 文字だけ(page: も出ない)", () => {
    for (const links of [{ 1: "/" }, {}, undefined] as (Record<number, string> | undefined)[]) {
      const html = view("[予約](page:3)です", links);
      expect(html).toContain("予約です");
      expect(html).not.toContain("page:3");
      expect(html).not.toContain('href="page:');
      expect(html).not.toContain(">予約</a>");
    }
  });
  it("プレビューの行き先(/admin/lp-preview/<ID>)", () => {
    expect(view("[予約](page:3)", { 3: "/admin/lp-preview/3" })).toContain('<a href="/admin/lp-preview/3" class="lp-rich-link">予約</a>');
  });
  it("page: を使っていない文章の HTML は、行き先の一覧があってもなくても同じ", () => {
    const body = "お電話か**ネット**で [予約](/menu)";
    expect(view(body, { 3: "/x" })).toBe(view(body, undefined));
    expect(view("ふつうの文章", { 3: "/x" })).toBe(view("ふつうの文章", undefined));
  });
  it("文章を描く部品を直接使っても(行き先を渡さない)、page: のままのリンクは出ない", () => {
    const html = sec(withBody("[予約](page:3)"), plainText);
    expect(html).not.toContain('href="page:3"');
    expect(html).toContain("予約");
  });
});
