// 店名が未設定のお店(設定 → 店舗情報を入れていない)で、公開ページに仮の文字や不自然な区切りが出ないことのテスト
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_LP_HEADER, headerView, LP_SECTIONS, lpMeta, newSection, type LpSection, starterDoc } from "@/lp/core/doc";
import { EMPTY_DATA, FULL_DATA } from "@/lp/core/__tests__/fixtures";
import { LpView } from "../lp-view";
import { LpHeader } from "../lp-header";
import { LpSectionView } from "@/lp/sections/views";
import { LpFooter, plainText } from "../section-kit";

const noName = { ...EMPTY_DATA, shop: { ...EMPTY_DATA.shop, address: "東京都", phone: "03-0000-0000" } };
const header = (data: typeof EMPTY_DATA, editing = false, logo: string | null = null) =>
  renderToStaticMarkup(
    createElement(LpHeader, {
      header: DEFAULT_LP_HEADER,
      view: { ...headerView(DEFAULT_LP_HEADER, data), logo },
      links: [],
      motion: "none",
      editing: editing ? { selected: false, onEdit: () => {}, onJump: () => {} } : undefined,
    }),
  );

describe("店名が未設定の公開ページ", () => {
  it("ヘッダーに、仮の文字(「店名」)を出さない", () => {
    const html = header(EMPTY_DATA);
    expect(html).not.toContain("店名");
    expect(html).not.toContain("lp-header-brand-unset");
    expect(html).toContain("lp-header-brand");
    expect(html).not.toContain('href="#"'); // 中身の無いリンクを出さない
  });

  it("店名があれば、ヘッダーに店名を出す。ロゴがあればロゴを出す", () => {
    expect(header(FULL_DATA)).toContain("Rota Hair");
    expect(header(EMPTY_DATA, false, "/site-assets/00000000000000000000000000000001")).toContain("<img");
  });

  it("編集画面では、未設定だと分かる表示を出す(店舗情報への案内つき)", () => {
    const html = header(EMPTY_DATA, true);
    expect(html).toContain("店名が未設定です");
    expect(html).toContain("店舗情報");
    expect(header(FULL_DATA, true)).not.toContain("店名が未設定です");
  });

  it("フッターに、店名・「©」だけの行を出さない", () => {
    const html = renderToStaticMarkup(createElement(LpFooter, { data: noName }));
    expect(html).not.toContain("©");
    expect(html).toContain("東京都");
    expect(html).toContain("TEL 03-0000-0000");
    expect(renderToStaticMarkup(createElement(LpFooter, { data: EMPTY_DATA }))).not.toContain("©");
  });

  it("フッターに出す内容がひとつも無いときは、フッター(空の帯と線)ごと出さない", () => {
    expect(renderToStaticMarkup(createElement(LpFooter, { data: EMPTY_DATA }))).toBe("");
    const onlyPhone = { ...EMPTY_DATA, shop: { ...EMPTY_DATA.shop, phone: "03-0000-0000" } };
    expect(renderToStaticMarkup(createElement(LpFooter, { data: onlyPhone }))).toContain("<footer");
    const blanks = { ...EMPTY_DATA, shop: { ...EMPTY_DATA.shop, name: "  ", address: " ", phone: "" } };
    expect(renderToStaticMarkup(createElement(LpFooter, { data: blanks }))).toBe("");
    expect(renderToStaticMarkup(createElement(LpFooter, { data: FULL_DATA }))).toContain("© Rota Hair");
  });

  it("アクセス・地図のセクションに、中身の無い店名の行を出さない", () => {
    for (const type of ["access", "map"] as const) {
      const s = newSection(type, "a1");
      for (const { id: v } of LP_SECTIONS[type].variants) {
        const html = renderToStaticMarkup(createElement(LpSectionView, { section: { ...s, variant: v } as LpSection, data: EMPTY_DATA, text: plainText }));
        expect(html).not.toMatch(/<p[^>]*>\s*<\/p>/);
      }
    }
  });

  it("ページ全体に、「店名」「©」「 | 」だけの表示が出ない", () => {
    let n = 0;
    const doc = starterDoc(() => `s${++n}`);
    const html = renderToStaticMarkup(createElement(LpView, { doc, data: EMPTY_DATA }));
    expect(html).not.toContain("店名");
    expect(html).not.toContain("©");
  });

  it("タブの名前に、不自然な区切りを出さない", () => {
    let n = 0;
    const doc = starterDoc(() => `s${++n}`);
    expect(lpMeta(doc, "トップ", "").title).toBe("トップ");
    expect(lpMeta(doc, "トップ", "  ").title).toBe("トップ");
    expect(lpMeta(doc, "トップ", "山田食堂").title).toBe("トップ | 山田食堂");
    expect(lpMeta(doc, "", "山田食堂").title).toBe("山田食堂");
    expect(lpMeta(doc, "", "").title).toBe("");
  });
});
