// 電話の行: 番号と補足の分け方(core/phone.ts)と、公開ページの情報の表の電話の行(補足が無い電話は HTML を変えない)
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_LP_HEADER, DEFAULT_LP_THEME, type LpDoc, type LpSection } from "@/lp/core/doc";
import { phoneDigits, phoneNumberPart, splitPhone } from "@/lp/core/phone";
import { headerView, resolveButton } from "@/lp/core/doc";
import { buildShopJsonLd, type ShopLdInput } from "@/lp/core/seo-jsonld";
import { LpSiteFooter } from "@/lp/ui/lp-footer";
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

  it("tel: の行き先は番号の部分だけ(補足の数字は入れない)", () => {
    expect(render("03-1234-5678(受付 10〜18 時)")).toContain('href="tel:0312345678"');
    expect(render("+81 (0)3-1234-5678（受付）")).toContain('href="tel:+810312345678"');
  });
});

describe("tel: に使う数字は番号の部分だけ(phoneDigits)", () => {
  it.each([
    ["03-1234-5678", "0312345678"],
    ["03-1234-5678(受付 10 時〜)", "0312345678"],
    ["03-1234-5678 (受付は 10:00〜19:00)", "0312345678"],
    ["03-1234-5678 受付 10 時〜", "0312345678"],
    ["03(1234)5678", "0312345678"],
    ["+81 (0)3-1234-5678", "+810312345678"],
    ["+81 (0)3-1234-5678(内線 12)", "+810312345678"],
    ["03-1234-5678 / 090-1234-5678", "0312345678"],
    ["TEL 03-1234-5678", "0312345678"],
    // 全角の数字は、これまでどおり取り出さない(この PR では変えない)
    ["０３−１２３４−５６７８", ""],
    ["０３-１２３４-５６７８（受付 １０ 時〜）", ""],
    ["", ""],
    ["   ", ""],
    ["受付のみ", ""],
  ])("「%s」→「%s」", (input, out) => {
    expect(phoneDigits(input)).toBe(out);
  });

  it("番号のうしろに文字が無い電話は、これまでの取り出し方(数字と + だけ残す)のまま", () => {
    for (const v of ["03-1234-5678", "(03)1234-5678", "+81 (0)3-1234-5678", "TEL 03-1234-5678", "0", "(", ""]) expect(phoneDigits(v)).toBe(v.replace(/[^\d+]/g, ""));
  });

  it("phoneNumberPart: 番号のうしろに文字があるときだけ番号の部分(前後の空白なし)を返す", () => {
    expect(phoneNumberPart("03-1234-5678 (受付)")).toBe("03-1234-5678");
    expect(phoneNumberPart("03-1234-5678 受付 10 時〜")).toBe("03-1234-5678");
    expect(phoneNumberPart("  +81 (0)3-1234-5678（内線 12）")).toBe("+81 (0)3-1234-5678");
    expect(phoneNumberPart("03-1234-5678")).toBeNull();
    expect(phoneNumberPart("03-1234-5678  ")).toBeNull();
    expect(phoneNumberPart("TEL 03-1234-5678")).toBeNull();
    expect(phoneNumberPart("")).toBeNull();
  });

  it("phoneNumberPart: 末尾がハイフン・空白だけ(番号として読める文字だけ)は補足ではない。補足つきはこれまでどおり", () => {
    for (const v of ["03-1234-5678-", "03-1234-5678 −", "03-1234-5678 - ", "03-1234-5678－", "+81 3-1234-5678‐ "]) expect(phoneNumberPart(v)).toBeNull();
    expect(phoneNumberPart("03-1234-5678(受付 10 時〜)")).toBe("03-1234-5678");
    expect(phoneNumberPart("03-1234-5678 / 090-1234-5678")).toBe("03-1234-5678");
    expect(phoneNumberPart("03-1234-5678-(受付)")).toBe("03-1234-5678");
    expect(phoneNumberPart("03-1234-5678 -x")).toBe("03-1234-5678");
  });

  it("末尾がハイフンの電話: 電話のリンクの数字は変わらない", () => {
    for (const v of ["03-1234-5678-", "03-1234-5678 −", "03-1234-5678 - "]) expect(phoneDigits(v)).toBe("0312345678");
  });

  it("長い入力でも遅くならない(1 文字ずつ前へ進むだけ)", () => {
    const t0 = performance.now();
    for (const s of ["(".repeat(200000), "0(".repeat(100000), `03${"-".repeat(200000)}x`, `03-1234-5678${" ".repeat(200000)}x`, `03-1234-5678(${"(".repeat(200000)}`, "0".repeat(200000) + "x"]) {
      phoneDigits(s);
      phoneNumberPart(s);
    }
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});

describe("補足つきの電話: 電話の行き先(tel:)は番号だけ。補足なしの電話は今までと同じ", () => {
  const WITH = "03-1234-5678(受付 10 時〜)";
  const data = (phone: string) => ({ ...FULL_DATA, shop: { ...FULL_DATA.shop, phone } });
  const headerOf = () => ({ ...DEFAULT_LP_HEADER, phone: true });

  it("ヘッダーの電話: 行き先は番号だけ、表示の文字はそのまま", () => {
    const v = headerView(headerOf(), data(WITH));
    expect(v.tel).toEqual({ href: "tel:0312345678", number: WITH });
    expect(headerView(headerOf(), data("03-1234-5678")).tel).toEqual({ href: "tel:0312345678", number: "03-1234-5678" });
  });

  it("電話のボタンと予約のボタン(予約先が無いとき電話): 行き先は番号だけ", () => {
    const d = { ...data(WITH), booking: { enabled: false, url: "" } };
    expect(resolveButton({ label: "電話", kind: "tel", url: "" }, d)?.href).toBe("tel:0312345678");
    expect(resolveButton({ label: "予約", kind: "booking", url: "" }, d)?.href).toBe("tel:0312345678");
  });

  it("フッターの電話: 行き先は番号だけ、表示の文字はそのまま", () => {
    const html = renderToStaticMarkup(createElement(LpSiteFooter, { content: { name: "店", note: "", address: "", phone: WITH, hours: null, pages: null, sns: [] } }));
    expect(html).toContain('href="tel:0312345678"');
    expect(html).not.toContain("tel:031234567810");
    expect(html).toContain(WITH.replace("(", "(").replace(/&/g, "&amp;"));
  });

  const ld: ShopLdInput = { type: "LocalBusiness", name: "店", address: "東京都", phone: "03-1234-5678", url: "https://example.com/", shop: { openMin: 600, closeMin: 1140, closedWeekdays: [] }, sameAs: [], logo: null, menuUrl: null };
  it("構造化データの telephone: 補足つきは番号の部分だけ、補足なしは今までどおり", () => {
    const tel = (phone: string) => (buildShopJsonLd({ ...ld, phone }) as { telephone?: string }).telephone;
    expect(tel(WITH)).toBe("03-1234-5678");
    expect(tel("+81 (0)3-1234-5678（内線 12）")).toBe("+81 (0)3-1234-5678");
    expect(tel("03-1234-5678 受付 10 時〜")).toBe("03-1234-5678");
    expect(tel("03-1234-5678")).toBe("03-1234-5678");
    expect(tel("  03-1234-5678  ")).toBe("03-1234-5678");
    expect(tel("TEL 03-1234-5678")).toBe("TEL 03-1234-5678");
    expect(tel("")).toBeUndefined();
  });

  it("構造化データの telephone: 末尾がハイフン・空白だけの入力は、補足なしと同じ(入力のまま。前後の空白だけ除く)", () => {
    const tel = (phone: string) => (buildShopJsonLd({ ...ld, phone }) as { telephone?: string }).telephone;
    expect(tel("03-1234-5678-")).toBe("03-1234-5678-");
    expect(tel("03-1234-5678 −")).toBe("03-1234-5678 −");
    expect(tel("03-1234-5678 - ")).toBe("03-1234-5678 -");
    // 補足つきは今のまま
    expect(tel("03-1234-5678 / 090-1234-5678")).toBe("03-1234-5678");
    expect(tel("03-1234-5678(受付 10 時〜)")).toBe("03-1234-5678");
  });
});

describe("「面」の大きな電話と地図のカードの電話: 補足の見た目(番号を折り返さず、補足は半角 1 つのあと)", () => {
  const render = (type: "info" | "access", variant: string, phone: string) => {
    const sec = richSection(type, variant, "s1");
    const doc: LpDoc = { v: 1, meta: { title: "", description: "" }, theme: { ...DEFAULT_LP_THEME }, fixedCta: { mode: "none", items: [] }, header: { ...DEFAULT_LP_HEADER, enabled: false }, sections: [type === "info" ? ({ ...sec, props: { ...sec.props, rows: [], shopRows: true } } as LpSection) : sec] };
    return renderToStaticMarkup(createElement(LpView, { doc, data: { ...FULL_DATA, shop: { ...FULL_DATA.shop, phone } } }));
  };
  const links = (html: string) => [...html.matchAll(/<a [^>]*href="tel:([^"]*)"[^>]*>(.*?)<\/a>/g)].map((m) => [m[1], m[2]]);

  it.each([["info", "panel"], ["access", "card"]] as const)("%s/%s: 補足つき", (type, variant) => {
    const l = links(render(type, variant, "03-1234-5678(受付 10 時〜)"));
    expect(l.length).toBeGreaterThan(0);
    for (const [href, inner] of l) {
      expect(href).toBe("0312345678");
      expect(inner).toBe('<span><span class="whitespace-nowrap">03-1234-5678</span> (受付 10 時〜)</span>');
    }
  });

  it.each([["info", "panel"], ["access", "card"]] as const)("%s/%s: 補足が無い電話は文字のまま(番号を包む span も足さない)", (type, variant) => {
    const l = links(render(type, variant, "03-1234-5678"));
    expect(l.length).toBeGreaterThan(0);
    for (const [href, inner] of l) {
      expect(href).toBe("0312345678");
      expect(inner).toBe("03-1234-5678");
    }
  });
});
