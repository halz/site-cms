import { describe, expect, it } from "vitest";
import {
  formatOf,
  isRichPath,
  keepKnownLinks,
  linkAt,
  mapRichStrings,
  normalizeRich,
  parseRich,
  removeLink,
  resolvePageLinks,
  RICH_HREF_MAX,
  richPlain,
  safeHref,
  serializeRich,
  setLink,
  toggleBold,
} from "../rich";

const t = (s: string) => ({ t: "text", s });
const b = (s: string) => ({ t: "bold", s });
const link = (href: string, ...c: unknown[]) => ({ t: "link", href, external: /^https?:/.test(href), c });

describe("parseRich: 太字とリンク", () => {
  it("記号が無い文章は、文字 1 つ(値そのまま)", () => {
    expect(parseRich("ふつうの文章です。")).toEqual([t("ふつうの文章です。")]);
    expect(parseRich("")).toEqual([]);
    expect(parseRich("a\nb")).toEqual([t("a\nb")]);
  });
  it("太字・リンク・太字のリンク", () => {
    expect(parseRich("お電話か**ネット**で")).toEqual([t("お電話か"), b("ネット"), t("で")]);
    expect(parseRich("[予約](https://example.com/a)する")).toEqual([link("https://example.com/a", t("予約")), t("する")]);
    expect(parseRich("[**予約**](/menu)")).toEqual([link("/menu", b("予約"))]);
    expect(parseRich("[a **b** c](tel:0312345678)")).toEqual([link("tel:0312345678", t("a "), b("b"), t(" c"))]);
  });
  it("太字の中のリンクは不可(文字として出す)", () => {
    expect(parseRich("**[a](/x)**")).toEqual([b("[a](/x)")]);
  });
  it("閉じ忘れ・空・対にならない記号は、ただの文字", () => {
    expect(parseRich("**太字")).toEqual([t("**太字")]);
    expect(parseRich("****")).toEqual([t("****")]);
    expect(parseRich("[a](")).toEqual([t("[a](")]);
    expect(parseRich("[](/x)")).toEqual([t("[](/x)")]);
    expect(parseRich("[a]()")).toEqual([t("[a]()")]);
    expect(parseRich("[a] (/x)")).toEqual([t("[a] (/x)")]);
    expect(parseRich("[[a](/x)")).toEqual([t("["), link("/x", t("a"))]);
    expect(parseRich("a ** b ** c")).toEqual([t("a ** b ** c")]);
  });
  it("記号が 1 つでもある文章では、\\ の次の \\ * [ ] をその 1 文字として読む", () => {
    expect(parseRich("**a** \\*b\\* \\[c\\] \\\\ \\n")).toEqual([b("a"), t(" *b* [c] \\ \\n")]);
  });
  it("記号が無い文章では、\\ をそのまま残す(保存済みの文章の見え方を変えない)", () => {
    expect(parseRich("a\\*b \\[c\\]")).toEqual([t("a\\*b \\[c\\]")]);
  });
  it("改行をまたぐ記号は使わない", () => {
    expect(parseRich("**a\nb**")).toEqual([t("**a\nb**")]);
    expect(parseRich("[a\nb](/x)")).toEqual([t("[a\nb](/x)")]);
    expect(parseRich("**a**\n**b**")).toEqual([b("a"), t("\n"), b("b")]);
  });
  it("太字の前後が空白のときは太字にしない", () => {
    expect(parseRich("** a**")).toEqual([t("** a**")]);
    expect(parseRich("**a **")).toEqual([t("**a **")]);
  });
  it("使えない行き先のリンクは、リンクにせず文字だけ出す", () => {
    expect(parseRich("[クリック](javascript:alert(1))")).toEqual([t("クリック)")]); // 行き先は最初の「)」まで
    expect(parseRich("[クリック](javascript:alert1)")).toEqual([t("クリック")]);
    expect(parseRich("[x](data:text/html,aaa)")).toEqual([t("x")]);
    expect(parseRich("[x](JaVaScRiPt:foo)")).toEqual([t("x")]);
    expect(parseRich("[x](//evil.example/a)")).toEqual([t("x")]);
    expect(parseRich("[x](foo/bar)")).toEqual([t("x")]);
    expect(parseRich("a[**x**](vbscript:foo)b")).toEqual([t("a"), b("x"), t("b")]);
  });
  it("長すぎる行き先はリンクにしない", () => {
    const ok = "https://example.com/" + "a".repeat(RICH_HREF_MAX - 20);
    expect(parseRich(`[x](${ok})`)).toEqual([link(ok, t("x"))]);
    expect(parseRich(`[x](${ok}${"a".repeat(30)})`)).toEqual([t("x")]);
  });
  it("入れ子の太字は、最初の閉じで終わる", () => {
    expect(parseRich("**a**b**c**")).toEqual([b("a"), t("b"), b("c")]);
  });
});

describe("safeHref: 使える行き先だけ", () => {
  it.each([
    ["https://example.com", true],
    ["http://example.com/a?b=1#c", true],
    ["/", false],
    ["/menu", false],
    ["/menu#access", false],
    ["#access", false],
    ["tel:0312345678", false],
    ["tel:+81-3-1234-5678", false],
    ["mailto:info@example.com", false],
  ])("%s は使える", (h, external) => {
    expect(safeHref(h)?.external).toBe(external);
  });
  it.each([
    "",
    "javascript:alert(1)",
    "JAVASCRIPT:alert(1)",
    " javascript:alert(1)",
    "java\tscript:alert(1)",
    "data:text/html;base64,AAAA",
    "vbscript:msgbox",
    "file:///etc/passwd",
    "//example.com",
    "/\\evil.example",
    "example.com",
    "https://",
    "http:///a",
    "tel:",
    "tel:abc",
    "tel:0312 345",
    "mailto:",
    "mailto:a@b",
    "mailto:a@b.c?x=<script>",
    "#",
    "#a b",
    'https://example.com/"onmouseover="x',
    "https://example.com/<a>",
    "https://example.com/a(b)",
    "https://" + "a".repeat(RICH_HREF_MAX),
  ])("%j は使えない", (h) => {
    expect(safeHref(h)).toBeNull();
  });
});

describe("serializeRich / normalizeRich: 往復", () => {
  const same = [
    "ふつうの文章",
    "お電話か**ネット**で",
    "[予約](https://example.com/a)する",
    "[**予約**](/menu)",
    "**a**\n**b**",
    "**a** \\*b\\*",
    "**a** \\\\ \\[x\\]",
    "a\\*b",
    "**太字",
    "****",
    "",
  ];
  it.each(same)("%j は、読んで書き戻しても同じ", (v) => {
    expect(serializeRich(parseRich(v))).toBe(v);
    expect(normalizeRich(v)).toBe(v);
  });
  it("使えない行き先のリンクは、保存のときに外れる", () => {
    expect(normalizeRich("見て[ここ](javascript:foo)ね")).toBe("見てここね");
    expect(normalizeRich("**a** [ここ](data:x)")).toBe("**a** ここ");
  });
  it("書き戻すと長くなるとき(\\ が増えるとき)は、元のまま", () => {
    const v = "**a** と *b* と [c";
    expect(normalizeRich(v)).toBe(v);
    expect(parseRich(v)).toEqual([b("a"), t(" と *b* と [c")]);
  });
  it("何度書き戻しても形が変わらない(乱数で確かめる)", () => {
    const pieces = ["**", "*", "[", "]", "(", ")", "\\", "a", "あ", " ", "\n", "https://x.jp", "/p", "javascript:x", "tel:03", "](", "\\*", "\\]"];
    let seed = 12345;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let n = 0; n < 4000; n++) {
      const v = Array.from({ length: 1 + Math.floor(rnd() * 14) }, () => pieces[Math.floor(rnd() * pieces.length)]).join("");
      const once = serializeRich(parseRich(v));
      const twice = serializeRich(parseRich(once));
      expect(twice, `入力 ${JSON.stringify(v)}`).toBe(once);
      // 見える文字は、書き戻しても変わらない
      expect(richPlain(once), `入力 ${JSON.stringify(v)}`).toBe(richPlain(v));
    }
  });
  it("見える文字(richPlain)", () => {
    expect(richPlain("お**電話**は[こちら](/c)")).toBe("お電話はこちら");
    expect(richPlain("a\\*b")).toBe("a\\*b");
  });
});

describe("選択範囲への装飾(画面上の道具)", () => {
  const sel = (v: string, s: string) => [v.indexOf(s), v.indexOf(s) + s.length] as const;
  it("太字を付ける・外す", () => {
    const v = "お電話かネットで予約";
    const [s, e] = sel(v, "ネット");
    const on = toggleBold(v, s, e)!;
    expect(on.value).toBe("お電話か**ネット**で予約");
    expect(on.value.slice(on.start, on.end)).toBe("ネット");
    const off = toggleBold(on.value, on.start, on.end)!;
    expect(off.value).toBe(v);
    expect(off.value.slice(off.start, off.end)).toBe("ネット");
  });
  it("記号の内側だけを選んでも、外側を選んでも外せる", () => {
    const v = "a **b** c";
    expect(toggleBold(v, 4, 5)!.value).toBe("a b c");
    expect(toggleBold(v, 2, 7)!.value).toBe("a b c");
    expect(toggleBold(v, 0, v.length)!.value).toBe("**a b c**"); // 太字でない文字が混ざっているときは、すべて太字にする
  });
  it("前後の空白は太字に含めない", () => {
    expect(toggleBold("a b c", 1, 4)!.value).toBe("a **b** c");
  });
  it("空白だけ・記号だけの選択は何もしない", () => {
    expect(toggleBold("a   b", 1, 4)).toBeNull();
    expect(toggleBold("**a**", 0, 2)).toBeNull();
    expect(toggleBold("abc", 1, 1)).toBeNull();
  });
  it("太字と太字でない文字が混ざった範囲は、すべて太字にする", () => {
    const r = toggleBold("ab**cd**ef", 0, 10)!;
    expect(r.value).toBe("**abcdef**");
  });
  it("記号の文字(* [ ] \\)を含む範囲でも、見える文字が変わらない", () => {
    const r = toggleBold("a*b[c]\\d", 0, 8)!;
    expect(richPlain(r.value)).toBe("a*b[c]\\d");
    expect(parseRich(r.value)).toEqual([b("a*b[c]\\d")]);
  });
  it("リンクを付ける・変える・外す", () => {
    const v = "予約はこちらから";
    const [s, e] = sel(v, "こちら");
    const on = setLink(v, s, e, "https://example.com/a")!;
    expect(on.value).toBe("予約は[こちら](https://example.com/a)から");
    expect(on.value.slice(on.start, on.end)).toBe("こちら");
    expect(linkAt(on.value, on.start + 1, on.start + 1)).toEqual({ href: "https://example.com/a", start: on.start, end: on.end, text: "こちら" });
    expect(formatOf(on.value, on.start, on.end)).toEqual({ bold: false, link: "https://example.com/a" });
    const changed = setLink(on.value, on.start, on.end, "/menu")!;
    expect(changed.value).toBe("予約は[こちら](/menu)から");
    const off = removeLink(changed.value, changed.start, changed.start)!;
    expect(off.value).toBe(v);
  });
  it("使えない行き先は付けない", () => {
    expect(setLink("abc", 0, 3, "javascript:alert(1)")).toBeNull();
    expect(setLink("abc", 0, 3, "example.com")).toBeNull();
    expect(setLink("abc", 1, 1, "/x")).toBeNull();
  });
  it("太字のリンク", () => {
    const b1 = toggleBold("予約する", 0, 2)!;
    const l = setLink(b1.value, b1.start, b1.end, "/menu")!;
    expect(l.value).toBe("[**予約**](/menu)する");
    expect(formatOf(l.value, l.start, l.end)).toEqual({ bold: true, link: "/menu" });
    expect(formatOf(l.value, 0, l.value.length)).toEqual({ bold: false, link: null }); // 「する」は太字でもリンクでもない
  });
  it("改行は記号の中に入れない", () => {
    const r = toggleBold("a\nb", 0, 3)!;
    expect(r.value).toBe("**a**\n**b**");
  });
  it("装飾の状態", () => {
    expect(formatOf("a **b** c", 0, 9)).toEqual({ bold: false, link: null });
    expect(formatOf("a **b** c", 2, 7)).toEqual({ bold: true, link: null });
    expect(formatOf("a **b** c", 3, 3)).toEqual({ bold: false, link: null });
  });
});

describe("太字・リンクを許す欄の指定(def.ts の rich)", () => {
  it("番号は * で書く", () => {
    expect(isRichPath(["body", "items.*.a"], "body")).toBe(true);
    expect(isRichPath(["body", "items.*.a"], "items.12.a")).toBe(true);
    expect(isRichPath(["body", "items.*.a"], "items.x.a")).toBe(false);
    expect(isRichPath(["body", "items.*.a"], "items.1.q")).toBe(false);
    expect(isRichPath(["body"], "heading")).toBe(false);
    expect(isRichPath(undefined, "body")).toBe(false);
    expect(isRichPath([], "body")).toBe(false);
  });
  it("mapRichStrings は対象の欄だけを書き換え、変えなければ同じオブジェクトを返す", () => {
    const props = { heading: "**見出し**", body: "**本文**", items: [{ q: "**q**", a: "**a**" }, { q: "q", a: "a" }] };
    const out = mapRichStrings(props, ["body", "items.*.a"], (v) => `<${v}>`);
    expect(out).toEqual({ heading: "**見出し**", body: "<**本文**>", items: [{ q: "**q**", a: "<**a**>" }, { q: "q", a: "<a>" }] });
    expect(mapRichStrings(props, ["body"], (v) => v)).toBe(props);
    expect(mapRichStrings(props, undefined, () => "x")).toBe(props);
    expect(out.items[1]).not.toBe(props.items[1]);
  });
  it("AI が作った行き先は外す(元の文章にある行き先と太字は残す)", () => {
    expect(keepKnownLinks("[a](/x)", "**b** [c](https://evil.example) [a](/x)")).toBe("**b** c [a](/x)");
    expect(keepKnownLinks("a", "[c](/new)")).toBe("c");
    expect(keepKnownLinks("a", "**c**")).toBe("**c**");
    expect(keepKnownLinks("a", "c")).toBe("c");
  });
});

describe("このサイトのページへのリンク(page:<ID>)", () => {
  it("safeHref: page:<ID>(1 以上の整数)だけ。同じタブ。形が違えば使えない", () => {
    expect(safeHref("page:12")).toEqual({ href: "page:12", external: false, kind: "page" });
    for (const bad of ["page:", "page:0", "page:012", "page:-1", "page:1.5", "page:12x", "page:12345678901", "PAGE:1", "page: 1", "pages:1"]) expect(safeHref(bad), bad).toBeNull();
  });
  it("保存値は page:<ID> のまま読み書きでき、parse → serialize で変わらない(太字を付け外ししても、行き先は残る)", () => {
    for (const v of ["[ご予約](page:3)はこちら", "[**ご予約**](page:12)", "a **b** [c](page:1) d [e](/menu)"]) {
      expect(serializeRich(parseRich(v))).toBe(v);
      expect(normalizeRich(v)).toBe(v);
    }
    expect(parseRich("[ご予約](page:3)")).toEqual([link("page:3", t("ご予約"))]);
    const v = "[ご予約](page:3)";
    expect(toggleBold(v, 0, v.length)?.value).toBe("[**ご予約**](page:3)");
    expect(linkAt(v, 1, 1)?.href).toBe("page:3");
    expect(formatOf(v, 0, v.length).link).toBe("page:3");
    expect(setLink("ご予約はこちら", 0, 3, "page:7")?.value).toBe("[ご予約](page:7)はこちら");
    expect(removeLink("[ご予約](page:3)", 1, 1)?.value).toBe("ご予約");
  });
  it("resolvePageLinks: 公開中のページは URL に直す。URL 名を変えても、新しい URL になる(保存値は変えない)", () => {
    const v = "[ご予約](page:3)と[ホーム](page:1)";
    expect(resolvePageLinks(v, { 1: "/", 3: "/reserve" })).toBe("[ご予約](/reserve)と[ホーム](/)");
    expect(resolvePageLinks(v, { 1: "/", 3: "/yoyaku" })).toBe("[ご予約](/yoyaku)と[ホーム](/)"); // URL 名を変えた
    expect(resolvePageLinks("[**太字**](page:3)", { 3: "/menu" })).toBe("[**太字**](/menu)");
    expect(resolvePageLinks("[ご予約](page:3)", { 3: "/admin/lp-preview/3" })).toBe("[ご予約](/admin/lp-preview/3)"); // プレビュー
  });
  it("resolvePageLinks: 行き先が無い(消えた・未公開)ページは、リンクを外して文字だけにする。ほかのリンクは残る", () => {
    expect(resolvePageLinks("[ご予約](page:3)です", { 1: "/" })).toBe("ご予約です");
    expect(resolvePageLinks("[ご予約](page:3)です", undefined)).toBe("ご予約です");
    expect(resolvePageLinks("[**予**](page:3) [外](https://example.com) [内](/menu)", {})).toBe("**予** [外](https://example.com) [内](/menu)");
    expect(parseRich(resolvePageLinks("[ご予約](page:3)です", {}))).toEqual([t("ご予約です")]);
  });
  it("resolvePageLinks: page: を使っていない文章は、同じ文字列のまま", () => {
    for (const v of ["ふつうの文章", "**太字**と[リンク](/menu)", "page:3 と書いた文章", "[a](page:)"]) expect(resolvePageLinks(v, { 3: "/x" })).toBe(v);
  });
  it("keepKnownLinks: AI が新しく作った page:<ID> は外れる。もとの文書にあったページへのリンクは残る", () => {
    const original = "[予約](page:3)は **こちら**";
    expect(keepKnownLinks(original, "[ご予約](page:3)は **こちら**")).toBe("[ご予約](page:3)は **こちら**");
    expect(keepKnownLinks(original, "[ご予約](page:9)は **こちら**")).toBe("ご予約は **こちら**");
    expect(keepKnownLinks("本文", "[ご予約](page:3)")).toBe("ご予約");
  });
});
