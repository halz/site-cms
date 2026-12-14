// 電話の行: 番号と補足の分け方(core/phone.ts)と、公開ページの情報の表の電話の行(補足が無い電話は HTML を変えない)
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_LP_HEADER, DEFAULT_LP_THEME, type LpDoc, type LpSection } from "@/lp/core/doc";
import { phoneCallPart, phoneCutByLength, phoneDigits, phoneForData, phoneNumberPart, splitPhone } from "@/lp/core/phone";
import { contactChoices, resolveContacts, shopTelValue, telDigits } from "@/lp/core/contacts";
import { EMPTY_DATA } from "@/lp/core/__tests__/fixtures";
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

  // 「03-1234-5678 受付 10 時〜」(かっこでない補足つき)は、決め 8(D その 3 の B)で番号の塊を包む形になった。包む側は src/lp/ui/__tests__/phone-text.test.ts が持つ
  it.each(["03-1234-5678", "03(1234)5678", "(03)1234-5678", "+81 (0)3-1234-5678"])("補足が無い電話「%s」: 文字のまま(番号を包む span も、空白も足さない)", (phone) => {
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
    // 全角の数字と「＋」は、番号が読めるとき半角にして取り出す(半角で書いたときと同じ数字)
    ["０３−１２３４−５６７８", "0312345678"],
    ["０３-１２３４-５６７８（受付 １０ 時〜）", "0312345678"],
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
    // 番号が読めるときは、前の言葉(「TEL 」)も入れず、番号の部分だけ
    expect(tel("TEL 03-1234-5678")).toBe("03-1234-5678");
    expect(tel("")).toBeUndefined();
  });

  it("構造化データの telephone: 末尾がハイフン・空白だけの入力は、末尾を入れず番号の部分だけ", () => {
    const tel = (phone: string) => (buildShopJsonLd({ ...ld, phone }) as { telephone?: string }).telephone;
    expect(tel("03-1234-5678-")).toBe("03-1234-5678");
    expect(tel("03-1234-5678 −")).toBe("03-1234-5678");
    expect(tel("03-1234-5678 - ")).toBe("03-1234-5678");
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

// ---- 番号の終わりの決まり(T7 B: R1 前に付いた言葉 / R2 国内の番号の桁 / R3 そのほかは今までどおり) ----
describe("番号の終わりの決まり: 表の 17 行(tel: のリンクの数字と JSON-LD の telephone)", () => {
  // [入力, リンクの数字, JSON-LD の telephone(番号が読めるときは番号の部分だけ・半角。読めないときは入力のまま)]
  const ROWS: [string, string, string][] = [
    ["03-1234-5678", "0312345678", "03-1234-5678"],
    ["03-1234-5678(受付 10 時〜19 時)", "0312345678", "03-1234-5678"],
    ["03-1234-5678 10時〜19時", "0312345678", "03-1234-5678"],
    ["TEL 03-1234-5678(受付 10 時〜)", "0312345678", "03-1234-5678"],
    ["090-1234-5678 9-17時", "09012345678", "090-1234-5678"],
    ["0120-123-456 24時間", "0120123456", "0120-123-456"],
    ["03-1234-5678 090-1234-5678", "0312345678", "03-1234-5678"],
    ["電話 03-1234-5678 / FAX 03-1234-5679", "0312345678", "03-1234-5678"],
    ["０３−１２３４−５６７８　１０時〜", "0312345678", "03-1234-5678"],
    ["10時〜19時 03-1234-5678", "0312345678", "03-1234-5678"],
    ["03 1234 5678", "0312345678", "03 1234 5678"],
    ["+81 3-1234-5678", "+81312345678", "+81 3-1234-5678"],
    ["03-1234-56789", "03123456789", "03-1234-56789"],
    ["03-1234-567", "031234567", "03-1234-567"],
    ["110(緊急)", "110", "110"],
    ["03-1234-5678 内線 12", "0312345678", "03-1234-5678"],
    ["お問い合わせください", "", "お問い合わせください"],
  ];
  const ld = (phone: string) => (buildShopJsonLd({ type: "LocalBusiness", name: "店", address: "東京都", phone, url: "https://example.com/", shop: { openMin: 600, closeMin: 1140, closedWeekdays: [] }, sameAs: [], logo: null, menuUrl: null }) as { telephone?: string }).telephone;
  it.each(ROWS)("「%s」→ リンク %s・telephone %s", (input, digits, telephone) => {
    expect(phoneDigits(input)).toBe(digits);
    expect(ld(input)).toBe(telephone);
  });

  it("tel: のリンクと telephone は、同じ番号の部分から作る(telephone の数字 = リンクの数字)", () => {
    for (const [input, digits] of ROWS) {
      if (!digits) continue;
      expect((ld(input) ?? "").normalize("NFKC").replace(/[^\d+]/g, "")).toBe(digits);
    }
  });

  it("R2: 桁数は先頭 3 桁で決まる(020・050・060・070・080・090 は 11 桁、ほかの 0 始まりは 10 桁)", () => {
    for (const p of ["020-1234-5678", "050-1234-5678", "060-1234-5678", "070-1234-5678", "080-1234-5678", "090-1234-5678"]) expect(phoneDigits(`${p} 9時〜`)).toBe(p.replace(/-/g, ""));
    for (const p of ["03-1234-5678", "06-1234-5678", "0120-123-456", "0570-123-456", "011-123-4567"]) expect(phoneDigits(`${p} 10時〜`)).toBe(p.replace(/-/g, ""));
    // 区切りがかっこ・空白でも、数字の数で決まる
    expect(phoneDigits("(03)1234-5678 10時〜")).toBe("0312345678");
    expect(phoneDigits("03(1234)5678 10時〜")).toBe("0312345678");
    expect(phoneDigits("090 1234 5678 9-17時")).toBe("09012345678");
  });

  it("R3: 「+」で始まる・0 以外で始まる・桁に達しない・達したあとに数字・ハイフン・かっこがすぐ続く番号は、今までどおり", () => {
    // 今までは、空白のあとの数字も番号に入る(この読み方は変えない)
    expect(phoneDigits("+81 3-1234-5678 10時")).toBe("+81312345678" + "10");
    expect(phoneDigits("1234-5678 10時")).toBe("123456781" + "0");
    expect(phoneDigits("03-1234-567 10時")).toBe("031234567" + "10");
    expect(phoneDigits("03-1234-56789 10時")).toBe("03123456789" + "10");
    expect(phoneDigits("03-1234-5678-9 10時")).toBe("03123456789" + "10");
    expect(phoneDigits("03-1234-5678(9)")).toBe("03123456789");
    expect(phoneNumberPart("03-1234-567 10時")).toBe("03-1234-567 10");
  });

  it("番号のうしろがハイフン・空白だけのときは、補足なし(今までどおり)。桁に達した所で切らない", () => {
    for (const v of ["03-1234-5678 ", "03-1234-5678  -", "03-1234-5678 − ", "03-1234-5678-"]) {
      expect(phoneNumberPart(v)).toBeNull();
      expect(phoneDigits(v)).toBe("0312345678");
    }
  });

  it("R1: 前に付いた言葉。数字が 6 個に満たないかたまりは飛ばし、6 個以上ある最初のかたまりを番号にする", () => {
    expect(phoneDigits("TEL: 03-1234-5678 受付 10 時〜")).toBe("0312345678");
    expect(phoneDigits("お電話は 090-1234-5678 まで(10 時〜)")).toBe("09012345678");
    expect(phoneDigits("(受付 10 時〜) 03-1234-5678")).toBe("0312345678");
    expect(phoneDigits("TEL +81 3-1234-5678(受付 10 時〜)")).toBe("+81312345678");
    expect(phoneDigits("ＴＥＬ ０３−１２３４−５６７８(受付 １０ 時〜)")).toBe("0312345678");
    // 6 個以上のかたまりが無いときは、今までどおり(文字の中の数字を全部つなげる)
    expect(phoneDigits("TEL 110 番 / 119 番")).toBe("110119");
    expect(phoneDigits("受付 10 時〜19 時")).toBe("1019");
    expect(phoneNumberPart("TEL 03-1234-5678")).toBeNull(); // 前の言葉に数字が無く、うしろにも何も無い: 補足なしと同じ(telephone は入力のまま)
    expect(phoneCallPart("TEL 03-1234-5678")).toBe("03-1234-5678");
    expect(phoneCallPart("110(緊急)")).toBeNull();
  });

  it("全角: 番号が読めるときは半角の数字にして取り出す(半角で書いたときと同じ)。番号として読めない入力は、全角の数字を取り出さない", () => {
    expect(phoneDigits("０９０−１２３４−５６７８　９時〜")).toBe("09012345678");
    expect(phoneDigits("０３−１２３４−５６７８")).toBe("0312345678");
    expect(phoneDigits("０３-１２３４-５６７８（受付 １０ 時〜）")).toBe("0312345678");
    expect(phoneDigits("受付 １０ 時〜")).toBe("");
    expect(phoneDigits("ＴＥＬ １１０")).toBe("");
  });

  it("長い入力でも遅くならない(決まり R1・R2 を入れても 1 回の走査)", () => {
    const t0 = performance.now();
    const inputs = [
      "03-1234-5678 ".repeat(20000),
      "a1 ".repeat(100000),
      "-".repeat(200000) + "x",
      " ".repeat(200000) + "03-1234-5678 10時",
      "電話".repeat(100000) + "03-1234-5678 10時",
      "(1 ".repeat(100000),
      "+".repeat(200000),
      "0".repeat(200000) + " x",
      "03-1234-5678 " + "-".repeat(200000),
      "1 ".repeat(150000) + "x",
      "(".repeat(100000) + "03-1234-5678 10",
    ];
    for (const s of inputs) {
      phoneDigits(s);
      phoneNumberPart(s);
      phoneCallPart(s);
      shopTelValue(s);
    }
    expect(performance.now() - t0).toBeLessThan(2000);
  });
});

describe("お店の電話から作る連絡手段(auto:tel): 補足つきでも出る(添える文字は番号の部分だけ)", () => {
  const data = (phone: string) => ({ ...FULL_DATA, shop: { ...FULL_DATA.shop, phone }, contacts: [] });
  const tel = (phone: string) => resolveContacts(data(phone)).find((l) => l.id === "auto:tel");

  it.each([
    ["03-1234-5678(受付 10 時〜)", "tel:0312345678", "03-1234-5678"],
    ["03-1234-5678 10時〜19時", "tel:0312345678", "03-1234-5678"],
    ["TEL 03-1234-5678(受付 10 時〜)", "tel:0312345678", "03-1234-5678"],
    ["TEL 03-1234-5678", "tel:0312345678", "03-1234-5678"],
    ["090-1234-5678 9-17時", "tel:09012345678", "090-1234-5678"],
    ["03-1234-5678 090-1234-5678", "tel:0312345678", "03-1234-5678"],
    ["+81 (0)3-1234-5678（内線 12）", "tel:+810312345678", "+81 (0)3-1234-5678"],
    ["０３−１２３４−５６７８　１０時〜", "tel:0312345678", "０３−１２３４−５６７８"],
  ])("補足つき「%s」→ %s・添える文字「%s」", (phone, href, display) => {
    expect(tel(phone)).toMatchObject({ kind: "tel", label: "電話", href, display, external: false, auto: true });
  });

  it("補足が無い電話は、今までと同じ(行き先・添える文字とも)", () => {
    expect(tel("03-1234-5678")).toMatchObject({ href: "tel:0312345678", display: "03-1234-5678" });
    expect(tel("  03-1234-5678  ")).toMatchObject({ href: "tel:0312345678", display: "03-1234-5678" });
    expect(tel("03 1234 5678")).toMatchObject({ href: "tel:0312345678", display: "03 1234 5678" });
    expect(tel("+81 3-1234-5678")).toMatchObject({ href: "tel:+81312345678", display: "+81 3-1234-5678" });
    expect(tel("03-1234-5678-")).toMatchObject({ href: "tel:0312345678", display: "03-1234-5678-" });
    expect(tel("０３−１２３４−５６７８")).toMatchObject({ href: "tel:0312345678", display: "０３−１２３４−５６７８" });
  });

  it("読めない・使えない電話は出ない(数字が 6〜15 個でない・読めない文字だけ・空)", () => {
    for (const phone of ["", "   ", "お問い合わせください", "TEL 110 番", "受付 10 時〜19 時", "03-12(受付)", `${"1".repeat(16)} 10時`]) expect(tel(phone)).toBeUndefined();
  });

  it("選ぶ一覧に出る文字は「電話(番号の部分)」。使えない電話は今までどおり「未設定」", () => {
    expect(contactChoices(data("03-1234-5678(受付 10 時〜)")).find((x) => x.id === "auto:tel")).toEqual({ id: "auto:tel", label: "電話（03-1234-5678）", ok: true });
    expect(contactChoices(EMPTY_DATA).find((x) => x.id === "auto:tel")).toMatchObject({ ok: false });
  });

  it("サイトの設定の連絡手段(自分で足す「電話」)の入力の決まりは変えない(補足つきは使えない値のまま)", async () => {
    const { canonicalContactValue, contactValueError } = await import("@/lp/core/contacts");
    expect(canonicalContactValue("tel", "03-1234-5678(受付 10 時〜)")).toBeNull();
    expect(canonicalContactValue("tel", "03-1234-5678 10時〜19時")).toBeNull();
    expect(canonicalContactValue("tel", "０３−１２３４−５６７８")).toBe("03-1234-5678");
    expect(contactValueError("tel", "03-1234-5678(受付)")).toBe("電話番号は、数字・「-」・「( )」・先頭の「+」で入力してください。全角でも構いません（例: 03-1234-5678）");
  });
});

// 直しの依頼・1 回目(F1・F2): 補足の無い電話は main と同じ / かっこの補足は、空白があってもなくても同じ読み方
describe("補足の無い電話(telDigits が使える入力)の auto:tel は、main と同じ(行き先も添える文字も)", () => {
  const data = (phone: string) => ({ ...FULL_DATA, shop: { ...FULL_DATA.shop, phone }, contacts: [] });
  const tel = (phone: string) => resolveContacts(data(phone)).find((l) => l.id === "auto:tel");
  /** main の決め方(shopTelValue が無く、入力をそのまま telDigits にかけ、添える文字は入力の前後の空白を除いたもの) */
  const mainTel = (phone: string) => (telDigits(phone) ? { href: `tel:${telDigits(phone)}`, display: phone.trim() } : undefined);

  // 入力 → main の行き先・添える文字(横に並べた値。main で動かして写したもの)
  it.each([
    ["031234—5678", "tel:0312345678", "031234—5678"], // U+2014
    ["03—1234—5678", "tel:0312345678", "03—1234—5678"],
    ["03―1234―5678", "tel:0312345678", "03―1234―5678"], // U+2015
    ["03ｰ1234ｰ5678", "tel:0312345678", "03ｰ1234ｰ5678"], // U+FF70
    ["0312345678—", "tel:0312345678", "0312345678—"],
    ["03-1234-5678-", "tel:0312345678", "03-1234-5678-"],
    ["０３−１２３４−５６７８", "tel:0312345678", "０３−１２３４−５６７８"],
    ["+81 3-1234-5678", "tel:+81312345678", "+81 3-1234-5678"],
    ["03 1234 5678", "tel:0312345678", "03 1234 5678"],
  ])("「%s」→ main と同じ %s・添える文字「%s」", (phone, href, display) => {
    expect(mainTel(phone)).toEqual({ href, display });
    expect(tel(phone)).toMatchObject({ href, display, auto: true });
  });

  it("R2 で番号を切る入力(telDigits が使える 15 桁以内の「番号 + 空白 + 数字」)だけは、番号の部分にする", () => {
    expect(tel("03-1234-5678 123")).toMatchObject({ href: "tel:0312345678", display: "03-1234-5678" });
    expect(tel("03-1234-5678 090-1234-5678")).toMatchObject({ href: "tel:0312345678", display: "03-1234-5678" });
  });

  it("ふつうと違う横線(4 字)は、0 で始まる桁の合う番号になるときだけ読む。分け方は変わらない", () => {
    expect(phoneDigits("031234—5678")).toBe("0312345678");
    expect(phoneNumberPart("031234—5678")).toBeNull(); // 番号のうしろに何も無い = 補足なし(main は「031234」を返していた)
    expect(phoneDigits("03—1234—5678")).toBe("0312345678");
    expect(splitPhone("031234—5678")).toBeNull();
  });

  it("乱数(固定の種)で作った入力: telDigits が使えて R2 で切れない入力は、auto:tel が main と同じ", () => {
    let seed = 20260101;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
    const parts = ["0", "3", "1", "5", "9", "+", "81", "-", "−", "—", "―", "ｰ", "ー", " ", "　", "(", ")", "（", "）", "０", "３", "５", "090", "03", "1234", "5678", "x"];
    let compared = 0;
    for (let t = 0; t < 20000; t++) {
      let phone = "";
      for (let k = 1 + Math.floor(rnd() * 12); k > 0; k--) phone += pick(parts);
      if (!telDigits(phone) || phoneCutByLength(phone)) continue;
      compared++;
      const want = mainTel(phone)!;
      expect(tel(phone), JSON.stringify(phone)).toMatchObject({ href: want.href, display: want.display });
    }
    expect(compared).toBeGreaterThan(500);
  });
});

describe("番号のあとの空白 + かっこの補足: 空白があってもなくても、半角でも全角でも、リンクの数字は同じ(0312345678)", () => {
  const nums: [string, string][] = [
    ["03-1234-5678", "0312345678"], // 半角
    ["０３−１２３４−５６７８", "0312345678"], // 全角: 半角のときと同じ数字(main は空だった)
  ];
  const spaces = ["", " ", "　", "  ", " 　"];
  const parens: [string, string][] = [
    ["(", ")"],
    ["（", "）"],
    ["(", "）"],
    ["（", ")"],
  ];
  const notes = ["受付 10 時〜", "受付 １０ 時〜", "10 時〜19 時", "内線 12"];

  it("phoneDigits が半角でも全角でも 0312345678", () => {
    let n = 0;
    for (const [num, want] of nums)
      for (const sp of spaces)
        for (const [o, c] of parens)
          for (const note of notes) {
            const v = `${num}${sp}${o}${note}${c}`;
            expect(phoneDigits(v), JSON.stringify(v)).toBe(want);
            n++;
          }
    expect(n).toBe(2 * 5 * 4 * 4);
  });

  it("名指しの入力", () => {
    expect(phoneDigits("０３−１２３４−５６７８ (受付 10 時〜)")).toBe("0312345678");
    expect(phoneDigits("０３−１２３４−５６７８　（受付 １０ 時〜）")).toBe("0312345678");
    expect(phoneDigits("03-1234-5678 (受付 10 時〜)")).toBe("0312345678");
  });

  it("かっこの無い補足は、今までどおり(R2 で決め、半角にする)。数字だけのかっこは番号の一部のまま", () => {
    expect(phoneDigits("０３−１２３４−５６７８　受付")).toBe("0312345678");
    expect(phoneDigits("０３−１２３４−５６７８　１０時〜")).toBe("0312345678");
    expect(phoneDigits("03-1234-5678 (03)")).toBe("0312345678");
  });
});

// 直し「見た目ではない分 その 3 の A」(N1〜N4): カード(spec/t7c-non-visual-3.md)の表 1〜6 を、そのまま期待の値にした試験
describe("電話の決まりの残り(N1 ふつうと違う横線 / N2 全角 / N3 telephone): カードの表 1〜6", () => {
  /** [入力, リンクの数字(phoneDigits), 構造化データの telephone, 連絡手段の電話(自動 = auto:tel)の [行き先, 添える文字](出ないとき null), 分け方 splitPhone の [番号, 補足](分けないとき null)] */
  type Row = [string, string, string, [string, string] | null, [string, string] | null];
  const ldTel = (phone: string) => (buildShopJsonLd({ type: "LocalBusiness", name: "店", address: "東京都", phone, url: "https://example.com/", shop: { openMin: 600, closeMin: 1140, closedWeekdays: [] }, sameAs: [], logo: null, menuUrl: null }) as { telephone?: string }).telephone;
  const autoTel = (phone: string) => resolveContacts({ ...FULL_DATA, shop: { ...FULL_DATA.shop, phone }, contacts: [] }).find((l) => l.id === "auto:tel");
  const check = (input: string, digits: string, telephone: string, auto: [string, string] | null, split: [string, string] | null) => {
    expect(phoneDigits(input), "リンクの数字").toBe(digits);
    expect(ldTel(input), "telephone").toBe(telephone);
    const a = autoTel(input);
    if (auto) expect(a, "auto:tel").toMatchObject({ href: auto[0], display: auto[1] });
    else expect(a, "auto:tel").toBeUndefined();
    const sp = splitPhone(input);
    expect(sp ? [sp.head, sp.rest] : null, "分け方").toEqual(split);
  };

  // 表 1
  const T1: Row[] = [
    ["03—1234—5678", "0312345678", "03-1234-5678", ["tel:0312345678", "03—1234—5678"], null],
    ["03―1234―5678", "0312345678", "03-1234-5678", ["tel:0312345678", "03―1234―5678"], null],
    ["03ｰ1234ｰ5678", "0312345678", "03-1234-5678", ["tel:0312345678", "03ｰ1234ｰ5678"], null],
    ["03‒1234‒5678", "0312345678", "03-1234-5678", ["tel:0312345678", "03‒1234‒5678"], null],
    ["031234—5678", "0312345678", "031234-5678", ["tel:0312345678", "031234—5678"], null],
    ["0120—123—456", "0120123456", "0120-123-456", ["tel:0120123456", "0120—123—456"], null],
    ["090—1234—5678", "09012345678", "090-1234-5678", ["tel:09012345678", "090—1234—5678"], null],
    ["03—1234—5678(受付 10 時〜)", "0312345678", "03-1234-5678", ["tel:0312345678", "03—1234—5678"], ["03—1234—5678", "(受付 10 時〜)"]],
    ["03—1234—5678 10時〜", "0312345678", "03-1234-5678", ["tel:0312345678", "03—1234—5678"], null],
    ["03—1234—5678 090—1234—5678", "0312345678", "03-1234-5678", ["tel:0312345678", "03—1234—5678"], null],
    ["03—1234—5678 10", "0312345678", "03-1234-5678", ["tel:0312345678", "03—1234—5678"], null],
    ["TEL 03—1234—5678", "0312345678", "03-1234-5678", ["tel:0312345678", "03—1234—5678"], null],
    ["０３—１２３４—５６７８", "0312345678", "03-1234-5678", ["tel:0312345678", "０３—１２３４—５６７８"], null],
  ];
  // 表 2
  const T2: Row[] = [
    ["0312345678—", "0312345678", "0312345678", ["tel:0312345678", "0312345678—"], null],
    ["03-1234-5678—10時〜19時", "0312345678", "03-1234-5678", ["tel:0312345678", "03-1234-5678"], null],
    ["03-1234-5678 — 10時〜19時", "0312345678", "03-1234-5678", ["tel:0312345678", "03-1234-5678"], null],
    ["03-1234-5678―平日のみ", "0312345678", "03-1234-5678", ["tel:0312345678", "03-1234-5678"], null],
    ["03-1234-5678—090-1234-5678", "0312345678", "03-1234-5678", ["tel:0312345678", "03-1234-5678"], null],
    ["03—03-1234-5678", "0312345678", "03-1234-5678", ["tel:030312345678", "03—03-1234-5678"], null],
    ["10—19時 03-1234-5678", "0312345678", "03-1234-5678", ["tel:0312345678", "03-1234-5678"], null],
    ["03—1234—567", "03", "03", ["tel:031234567", "03—1234—567"], null],
    ["03—1234—56789", "03", "03", ["tel:03123456789", "03—1234—56789"], null],
    ["+81—3—1234—5678", "+81", "+81", ["tel:+81312345678", "+81—3—1234—5678"], null],
  ];
  // 表 3
  const T3: Row[] = [
    ["０３−１２３４−５６７８", "0312345678", "03-1234-5678", ["tel:0312345678", "０３−１２３４−５６７８"], null],
    ["０３ー１２３４ー５６７８", "0312345678", "03-1234-5678", ["tel:0312345678", "０３ー１２３４ー５６７８"], null],
    ["０３（１２３４）５６７８", "0312345678", "03(1234)5678", ["tel:0312345678", "０３（１２３４）５６７８"], null],
    ["（０３）１２３４−５６７８", "0312345678", "(03)1234-5678", ["tel:0312345678", "（０３）１２３４−５６７８"], null],
    ["０３１２３４５６７８", "0312345678", "0312345678", ["tel:0312345678", "０３１２３４５６７８"], null],
    ["０３−１２３４−５６７８（受付 １０ 時〜）", "0312345678", "03-1234-5678", ["tel:0312345678", "０３−１２３４−５６７８"], ["０３−１２３４−５６７８", "（受付 １０ 時〜）"]],
    ["０３−１２３４−５６７８ (受付 10 時〜)", "0312345678", "03-1234-5678", ["tel:0312345678", "０３−１２３４−５６７８"], ["０３−１２３４−５６７８", " (受付 10 時〜)"]],
    ["ＴＥＬ ０３−１２３４−５６７８", "0312345678", "03-1234-5678", ["tel:0312345678", "０３−１２３４−５６７８"], null],
    ["＋８１ ３−１２３４−５６７８", "+81312345678", "+81 3-1234-5678", ["tel:+81312345678", "＋８１ ３−１２３４−５６７８"], null],
    ["０９０−１２３４−５６７８", "09012345678", "090-1234-5678", ["tel:09012345678", "０９０−１２３４−５６７８"], null],
    ["０１２０−１２３−４５６", "0120123456", "0120-123-456", ["tel:0120123456", "０１２０−１２３−４５６"], null],
    ["１１０", "110", "110", null, null],
    ["１１０（緊急）", "110", "110", null, ["１１０", "（緊急）"]],
    ["０３-1234-5678", "0312345678", "03-1234-5678", ["tel:0312345678", "０３-1234-5678"], null],
    ["03-１２３４-5678", "0312345678", "03-1234-5678", ["tel:0312345678", "03-１２３４-5678"], null],
  ];
  // 表 4
  const T4: Row[] = [
    ["０３−１２３４−５６７８　１０時〜", "0312345678", "03-1234-5678", ["tel:0312345678", "０３−１２３４−５６７８"], null],
    ["０３−１２３４−５６７８ 受付", "0312345678", "03-1234-5678", ["tel:0312345678", "０３−１２３４−５６７８"], null],
    ["ＴＥＬ ０３−１２３４−５６７８(受付 １０ 時〜)", "0312345678", "03-1234-5678", ["tel:0312345678", "０３−１２３４−５６７８"], null],
    ["受付 １０ 時〜", "", "受付 １０ 時〜", null, null],
    ["ＴＥＬ １１０", "", "ＴＥＬ １１０", null, null],
    ["受付 10 時〜19 時", "1019", "受付 10 時〜19 時", null, null],
    ["お問い合わせください", "", "お問い合わせください", null, null],
  ];
  // 表 5
  const T5: Row[] = [
    ["TEL 03-1234-5678", "0312345678", "03-1234-5678", ["tel:0312345678", "03-1234-5678"], null],
    ["電話:03-1234-5678", "0312345678", "03-1234-5678", ["tel:0312345678", "03-1234-5678"], null],
    ["Tel. 03-1234-5678", "0312345678", "03-1234-5678", ["tel:0312345678", "03-1234-5678"], null],
    ["03-1234-5678-", "0312345678", "03-1234-5678", ["tel:0312345678", "03-1234-5678-"], null],
    ["03ー1234ー5678", "0312345678", "03-1234-5678", ["tel:0312345678", "03ー1234ー5678"], null],
    ["03−1234−5678", "0312345678", "03-1234-5678", ["tel:0312345678", "03−1234−5678"], null],
  ];
  // 表 6
  const T6: Row[] = [
    ["03-1234-5678", "0312345678", "03-1234-5678", ["tel:0312345678", "03-1234-5678"], null],
    ["03-1234-5678 10", "0312345678", "03-1234-5678", ["tel:0312345678", "03-1234-5678"], null],
    ["03 1234 5678", "0312345678", "03 1234 5678", ["tel:0312345678", "03 1234 5678"], null],
    ["0312345678", "0312345678", "0312345678", ["tel:0312345678", "0312345678"], null],
    ["(03)1234-5678", "0312345678", "(03)1234-5678", ["tel:0312345678", "(03)1234-5678"], null],
    ["03 (1234) 5678", "0312345678", "03 (1234) 5678", ["tel:0312345678", "03 (1234) 5678"], null],
    ["+81 3-1234-5678", "+81312345678", "+81 3-1234-5678", ["tel:+81312345678", "+81 3-1234-5678"], null],
    ["+81 (0)3-1234-5678", "+810312345678", "+81 (0)3-1234-5678", ["tel:+810312345678", "+81 (0)3-1234-5678"], null],
    ["03-1234-5678(受付 10 時〜19 時)", "0312345678", "03-1234-5678", ["tel:0312345678", "03-1234-5678"], ["03-1234-5678", "(受付 10 時〜19 時)"]],
    ["03-1234-5678 10時〜19時", "0312345678", "03-1234-5678", ["tel:0312345678", "03-1234-5678"], null],
    ["TEL 03-1234-5678(受付 10 時〜)", "0312345678", "03-1234-5678", ["tel:0312345678", "03-1234-5678"], null],
    ["電話 03-1234-5678 / FAX 03-1234-5679", "0312345678", "03-1234-5678", ["tel:0312345678", "03-1234-5678"], null],
    ["10時〜19時 03-1234-5678", "0312345678", "03-1234-5678", ["tel:0312345678", "03-1234-5678"], null],
    ["03-1234-5678 090-1234-5678", "0312345678", "03-1234-5678", ["tel:0312345678", "03-1234-5678"], null],
    ["110(緊急)", "110", "110", null, ["110", "(緊急)"]],
    ["03-1234-56789", "03123456789", "03-1234-56789", ["tel:03123456789", "03-1234-56789"], null],
    ["03-1234-567", "031234567", "03-1234-567", ["tel:031234567", "03-1234-567"], null],
  ];

  describe("表 1: ふつうと違う横線(4 字)で、0 で始まる桁の合う番号になる入力(N1)", () => {
    it.each(T1)("「%s」", (input, digits, telephone, auto, split) => {
      check(input, digits, telephone, auto, split);
    });
  });

  describe("表 2: 4 字があっても、桁の合う番号にならない・番号のあとにある入力(main と同じ)", () => {
    it.each(T2)("「%s」", (input, digits, telephone, auto, split) => {
      check(input, digits, telephone, auto, split);
    });
  });

  describe("表 3: 全角の数字と「＋」の入力(N2・N3)", () => {
    it.each(T3)("「%s」", (input, digits, telephone, auto, split) => {
      check(input, digits, telephone, auto, split);
    });
  });

  describe("表 4: 全角でも、リンクの数字が変わらない入力(telephone だけ半角になる。読めない入力は main と同じ)", () => {
    it.each(T4)("「%s」", (input, digits, telephone, auto, split) => {
      check(input, digits, telephone, auto, split);
    });
  });

  describe("表 5: telephone だけ変わる入力(N3)", () => {
    it.each(T5)("「%s」", (input, digits, telephone, auto, split) => {
      check(input, digits, telephone, auto, split);
    });
  });

  describe("表 6: 何も変わらない入力(確かめ用)", () => {
    it.each(T6)("「%s」", (input, digits, telephone, auto, split) => {
      check(input, digits, telephone, auto, split);
    });
  });
});

// 守る性質 3〜6(乱数は固定の種。main の phone.ts との並べた比べ = 性質 1・2 は、PR の説明の証拠の場所)
describe("電話の決まりの残り: 守る性質(乱数・固定の種)", () => {
  const make = (seed0: number) => {
    let seed = seed0;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
    return { rnd, pick };
  };
  const BASE = ["0", "3", "1", "5", "9", "+", "81", "-", "−", "ー", " ", "　", "(", ")", "（", "）", "090", "03", "1234", "5678", "0120", "TEL", "受付", "時", "〜", "/", "10", "(0)", "03-1234-5678", "090-1234-5678", "x"];
  const MID = ["\u2012", "\u2014", "\u2015", "\uff70"];
  const good = (d: string) => /^0\d{9,10}$/.test(d) && d.length === (["020", "050", "060", "070", "080", "090"].includes(d.slice(0, 3)) ? 11 : 10);
  const sp = (v: string) => {
    const s = splitPhone(v);
    return s ? `${s.head}|${s.rest}` : "null";
  };

  it("性質 3: 4 字を「x」に置きかえた入力と比べる。リンクの数字は「同じ」か「0 で始まる桁の合う番号」、分け方は「同じ」か「リンクの数字が桁の合う番号」", () => {
    const { rnd, pick } = make(4242);
    let n = 0;
    let same = 0;
    let changed = 0;
    for (let t = 0; t < 120000; t++) {
      let v = "";
      for (let k = 1 + Math.floor(rnd() * 9); k > 0; k--) v += pick(rnd() < 0.3 ? MID : BASE);
      if (!/[\u2012\u2014\u2015\uff70]/.test(v)) continue;
      n++;
      const x = v.replace(/[\u2012\u2014\u2015\uff70]/g, "x");
      const d = phoneDigits(v);
      // 頭に「+」だけがある作った入力は、ふつうの「-」で書いたときの main と同じ動きで、頭に「+」が付く
      if (d === phoneDigits(x)) same++;
      else {
        changed++;
        expect(good(d.replace(/^\+/, "")), JSON.stringify(v)).toBe(true);
      }
      const s = sp(v).replace(/[\u2012\u2014\u2015\uff70x]/g, "?");
      if (s !== sp(x).replaceAll("x", "?")) expect(good(d.replace(/^\+/, "")), JSON.stringify(v)).toBe(true);
    }
    expect(n).toBeGreaterThan(5000);
    expect(same).toBeGreaterThan(1000);
    expect(changed).toBeGreaterThan(0);
  });

  it("性質 4: 半角の入力を全角(数字と +)にしたとき、リンクの数字は「半角のときと同じ」か「空」", () => {
    const { rnd, pick } = make(4243);
    const toFull = (s: string) => s.replace(/[0-9+]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0));
    let same = 0;
    let empty = 0;
    for (let t = 0; t < 120000; t++) {
      let h = "";
      for (let k = 1 + Math.floor(rnd() * 12); k > 0; k--) h += pick(rnd() < 0.25 ? MID : BASE);
      const v = toFull(h);
      if (v === h) continue;
      const a = phoneDigits(h);
      const b = phoneDigits(v);
      if (b === a) same++;
      else {
        expect(b, JSON.stringify(h)).toBe("");
        empty++;
      }
    }
    expect(same).toBeGreaterThan(1000);
    expect(empty).toBeGreaterThan(1000);
  });

  it("性質 5: 全角の数字が無い入力で、「電話が有るか」の今までの式と phoneDigits(…) !== \"\" は同じ", () => {
    const { rnd, pick } = make(5);
    const parts = ["0", "3", "1", "+", "81", "-", "−", "ー", " ", "　", "(", ")", "（", "）", "090", "03", "1234", "TEL", "受付", "時", "〜", "/", "(0)", ...MID, "x", ""];
    let n = 0;
    for (let t = 0; t < 120000; t++) {
      let v = "";
      for (let k = Math.floor(rnd() * 8); k > 0; k--) v += pick(parts);
      expect(phoneDigits(v) !== "", JSON.stringify(v)).toBe(v.replace(/[^\d+]/g, "") !== "");
      n++;
    }
    expect(n).toBe(120000);
  });

  it("性質 6: 長い入力(24 万字まで。「0—」のくり返しなど)でも、読む時間が長さに比例する(2 乗にならない)", () => {
    const mk = [(k: number) => "0\u2014".repeat(k), (k: number) => "0\u2014 ".repeat(k), (k: number) => "03\u20141234\u2014567 ".repeat(k), (k: number) => "0" + "\u2014".repeat(k), (k: number) => ("0\u2014" + " ".repeat(50)).repeat(k / 10)];
    const t0 = performance.now();
    for (const f of mk) {
      const s = f(20000);
      phoneDigits(s);
      splitPhone(s);
      phoneNumberPart(s);
      phoneCallPart(s);
      phoneCutByLength(s);
      shopTelValue(s);
      phoneForData(s);
    }
    // 2 乗になると数十秒かかる長さ。ふつうは 100 ミリ秒に満たない(固定の待ちではなく、上限)
    expect(performance.now() - t0).toBeLessThan(5000);
  });
});
