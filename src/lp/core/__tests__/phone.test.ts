// 電話の行: 番号と補足の分け方(core/phone.ts)と、公開ページの情報の表の電話の行(補足が無い電話は HTML を変えない)
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_LP_HEADER, DEFAULT_LP_THEME, type LpDoc, type LpSection } from "@/lp/core/doc";
import { splitPhone } from "@/lp/core/phone";
import { FULL_DATA, richSection } from "@/lp/core/__tests__/fixtures";
import { LpView } from "@/lp/ui/lp-view";

describe("電話の番号と補足を分ける(splitPhone)", () => {
  // [入力, 番号, 補足](補足なし = 分けない = null)
  const SPLIT: [string, string, string][] = [
    ["03-1234-5678(受付は 10〜18 時)", "03-1234-5678", "(受付は 10〜18 時)"],
    ["03-1234-5678 (受付は 10〜18 時)", "03-1234-5678", " (受付は 10〜18 時)"],
    ["03-1234-5678（平日のみ・祝日はお休みです）", "03-1234-5678", "（平日のみ・祝日はお休みです）"],
    ["03(1234)5678（受付 10 時〜）", "03(1234)5678", "（受付 10 時〜）"],
    ["+81 (0)3-1234-5678（受付）", "+81 (0)3-1234-5678", "（受付）"],
    ["+81 (0) 3-1234-5678 (受付)", "+81 (0) 3-1234-5678", " (受付)"],
    ["(03)1234-5678（受付）", "(03)1234-5678", "（受付）"],
    ["０３－１２３４－５６７８（受付は午前 10 時から）", "０３－１２３４－５６７８", "（受付は午前 10 時から）"],
    ["０３（１２３４）５６７８(受付)", "０３（１２３４）５６７８", "(受付)"],
    ["090-1234-5678(店長直通)(留守電あり)", "090-1234-5678", "(店長直通)(留守電あり)"],
  ];
  it.each(SPLIT)("%s → 番号「%s」・補足「%s」", (input, head, rest) => {
    expect(splitPhone(input)).toEqual({ head, rest });
  });

  const PLAIN = [
    "03-1234-5678",
    "03(1234)5678",
    "(03)1234-5678",
    "+81 (0)3-1234-5678",
    "+81 (0) 3-1234-5678",
    "０３（１２３４）５６７８",
    "03-1234-5678 受付 10 時〜",
    "03-1234-5678 / 090-1234-5678",
    "電話 03-1234-5678(受付)",
    "(受付)03-1234-5678",
    "03-1234-5678(12)",
    "",
    "(",
    "03",
  ];
  it.each(PLAIN)("補足が無い(分けない): 「%s」", (input) => {
    expect(splitPhone(input)).toBeNull();
  });

  it("長い入力でも遅くならない(1 文字ずつ前へ進むだけ)", () => {
    const t0 = performance.now();
    for (const s of ["(".repeat(200000), "0(".repeat(100000), `03${"-".repeat(200000)}x`, `03-1234-5678${" ".repeat(200000)}x`, `03-1234-5678(${"(".repeat(200000)}`]) splitPhone(s);
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});

describe("公開ページの情報の表: 電話の行", () => {
  const info = (): LpSection[] => [{ ...richSection("info", "table", "i1"), props: { ...richSection("info", "table", "i1").props, rows: [], shopRows: true } } as LpSection];
  const doc = (): LpDoc => ({ v: 1, meta: { title: "", description: "" }, theme: { ...DEFAULT_LP_THEME }, fixedCta: { mode: "none", items: [] }, header: { ...DEFAULT_LP_HEADER, enabled: false }, sections: info() });
  const render = (phone: string) => renderToStaticMarkup(createElement(LpView, { doc: doc(), data: { ...FULL_DATA, shop: { ...FULL_DATA.shop, phone } } }));
  const tel = (html: string) => /<a [^>]*href="tel:[^"]*"[^>]*>(.*?)<\/a>/.exec(html)?.[1] ?? "";

  it.each(["03-1234-5678", "03(1234)5678", "(03)1234-5678", "+81 (0)3-1234-5678", "03-1234-5678 受付 10 時〜"])("補足が無い電話「%s」: 文字のまま(番号を包む span も、空白も足さない)", (phone) => {
    expect(tel(render(phone))).toBe(phone.replace(/&/g, "&amp;"));
  });

  it.each([
    ["03-1234-5678(受付は 10〜18 時)", '<span><span class="whitespace-nowrap">03-1234-5678</span> (受付は 10〜18 時)</span>'],
    ["03(1234)5678（受付 10 時〜）", '<span><span class="whitespace-nowrap">03(1234)5678</span> （受付 10 時〜）</span>'],
    ["+81 (0)3-1234-5678（受付）", '<span><span class="whitespace-nowrap">+81</span> <span class="whitespace-nowrap">(0)3-1234-5678</span> （受付）</span>'],
    ["03-1234-5678 (受付)", '<span><span class="whitespace-nowrap">03-1234-5678</span> (受付)</span>'],
  ])("補足つき「%s」: 番号は(空白で区切った一つ一つを)折り返さず、補足は 1 つの箱の中で番号のうしろに流れる(番号と補足の間は半角 1 つ)", (phone, inner) => {
    expect(tel(render(phone))).toBe(inner);
  });

  it("tel: の行き先は、これまでどおり(補足の数字も入る。次の PR で直す)", () => {
    expect(render("03-1234-5678(受付 10〜18 時)")).toContain('href="tel:031234567810');
    expect(render("+81 (0)3-1234-5678（受付）")).toContain('href="tel:+810312345678"');
  });
});
