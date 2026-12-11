import { describe, expect, it } from "vitest";
import { normalizeLpSettings } from "../doc";
import { DEFAULT_SEO_SETTINGS } from "../seo-settings";
import { shopSameAs } from "../seo-page";
import {
  DEFAULT_LP_SNS,
  lineIdUrl,
  normalizeSns,
  normalizeSnsItems,
  parseLineId,
  parseSnsAccount,
  parseSnsItemUrl,
  resolveSnsItem,
  showableSnsItems,
  snsAccountLinks,
  snsEmbedPermalink,
  snsEmbedHeight,
  snsLine,
  snsNeedsConsent,
  SNS_MAX_ITEMS,
  type SnsItem,
} from "../sns";

const ok = (kind: Parameters<typeof parseSnsItemUrl>[0], url: string) => {
  const r = parseSnsItemUrl(kind, url);
  if (!r.ok) throw new Error(`使えない: ${url}(${r.reason})`);
  return r;
};

describe("項目の URL → 作り直した URL(サービスごと)", () => {
  const cases: [Parameters<typeof parseSnsItemUrl>[0], string, string, string | null][] = [
    ["youtube", "https://www.youtube.com/watch?v=abcdefghijk", "https://www.youtube.com/watch?v=abcdefghijk", "https://www.youtube.com/embed/abcdefghijk"],
    ["youtube", "https://youtu.be/abcdefghijk?t=3", "https://www.youtube.com/watch?v=abcdefghijk", "https://www.youtube.com/embed/abcdefghijk"],
    ["youtube", "https://youtube.com/shorts/abcdefghijk", "https://www.youtube.com/watch?v=abcdefghijk", "https://www.youtube.com/embed/abcdefghijk"],
    ["youtube", "https://m.youtube.com/watch?v=abcdefghijk&list=zzz", "https://www.youtube.com/watch?v=abcdefghijk", "https://www.youtube.com/embed/abcdefghijk"],
    ["youtube", "https://WWW.YOUTUBE.COM/watch?v=abcdefghijk", "https://www.youtube.com/watch?v=abcdefghijk", "https://www.youtube.com/embed/abcdefghijk"],
    ["youtube", " https://www.youtube.com/watch?v=abcdefghijk ", "https://www.youtube.com/watch?v=abcdefghijk", "https://www.youtube.com/embed/abcdefghijk"],
    ["youtube", "https://www.youtube.com/playlist?list=PLabcdefghijklmn", "https://www.youtube.com/playlist?list=PLabcdefghijklmn", "https://www.youtube.com/embed?listType=playlist&list=PLabcdefghijklmn"],
    ["youtube", "https://www.youtube.com/@sample", "https://www.youtube.com/@sample", null],
    ["x", "https://x.com/sample_shop/status/1234567890", "https://x.com/sample_shop/status/1234567890", null],
    ["x", "https://twitter.com/sample_shop/status/1234567890?s=20", "https://x.com/sample_shop/status/1234567890", null],
    ["x", "https://x.com/sample_shop", "https://x.com/sample_shop", null],
    ["tiktok", "https://www.tiktok.com/@sample/video/7123456789012345678", "https://www.tiktok.com/@sample/video/7123456789012345678", "https://www.tiktok.com/player/v1/7123456789012345678"],
    ["tiktok", "https://www.tiktok.com/@sample", "https://www.tiktok.com/@sample", null],
    ["threads", "https://www.threads.net/@sample/post/CuAbCdEf123", "https://www.threads.com/@sample/post/CuAbCdEf123", null],
    ["instagram", "https://www.instagram.com/reel/CuAbCdEf123/?igsh=x", "https://www.instagram.com/reel/CuAbCdEf123/", null],
    ["instagram", "https://www.instagram.com/sample.shop/", "https://www.instagram.com/sample.shop/", null],
    ["facebook", "https://www.facebook.com/samplepage", "https://www.facebook.com/samplepage", null],
  ];
  it.each(cases)("%s: %s", (kind, input, link, src) => {
    const r = ok(kind, input);
    expect(r.link).toBe(link);
    // 埋め込み(iframe)の src を持つのは YouTube と TikTok だけ。ほかはスクリプトで描くので、ID から作った本体の URL だけを持つ
    expect((r.embed as { src?: string } | null)?.src ?? null).toBe(src);
  });

  it("アカウントの URL は、リンクカードだけ(埋め込みなし)", () => {
    for (const [k, u] of [["x", "https://x.com/sample_shop"], ["youtube", "https://www.youtube.com/@sample"], ["tiktok", "https://www.tiktok.com/@sample"], ["instagram", "https://www.instagram.com/sample.shop/"]] as const) {
      expect(ok(k, u).embed).toBeNull();
    }
  });

  it("作り直した URL は、ID から決まった形。入力の余計な部分(?s= ・&list= ・# ・大文字のドメイン)は残らない", () => {
    expect(ok("x", "https://twitter.com/a_b/status/123?s=20&t=zzz#top").link).toBe("https://x.com/a_b/status/123");
    expect(snsEmbedPermalink(ok("x", "https://twitter.com/a_b/status/123?s=20").embed!)).toBe("https://twitter.com/a_b/status/123");
    expect(snsEmbedPermalink(ok("instagram", "https://www.instagram.com/p/CuAbCdEf123/?utm_source=x").embed!)).toBe("https://www.instagram.com/p/CuAbCdEf123/");
    expect(snsEmbedPermalink(ok("threads", "https://www.threads.com/@sample/post/CuAbCdEf123?xmt=1").embed!)).toBe("https://www.threads.com/@sample/post/CuAbCdEf123");
    expect(snsEmbedPermalink(ok("youtube", "https://youtu.be/abcdefghijk").embed!)).toBeNull();
  });
});

describe("使えない URL(ドメインのなりすまし・形の崩れ・短縮)", () => {
  const bad: [Parameters<typeof parseSnsItemUrl>[0], string][] = [
    ["youtube", "https://www.youtube.com.evil.example/watch?v=abcdefghijk"],
    ["youtube", "https://evil.example/https://www.youtube.com/watch?v=abcdefghijk"],
    ["youtube", "https://evil-youtube.com/watch?v=abcdefghijk"],
    ["youtube", "https://user:pw@www.youtube.com/watch?v=abcdefghijk"],
    ["youtube", "https://www.youtube.com@evil.example/watch?v=abcdefghijk"],
    ["youtube", "https://www.youtube.com:444/watch?v=abcdefghijk"],
    ["youtube", "http://www.youtube.com/watch?v=abcdefghijk"],
    ["youtube", "//www.youtube.com/watch?v=abcdefghijk"],
    ["youtube", "javascript:alert(1)"],
    ["youtube", "data:text/html,x"],
    ["youtube", "https://www.youtube.com\\@evil.example/watch?v=abcdefghijk"],
    ["youtube", "https://www.youtube.com/wat\nch?v=abcdefghijk"],
    ["youtube", "https://www.youtube.com/watch?v=abc defghijk"],
    ["youtube", "https://www.youtube.com/watch?v=abcdefghijk%22"],
    ["youtube", "https://www.youtube.com/watch?v=abcdefghijk\"onload=\"x"],
    ["youtube", "https://www.youtube.com/watch?v=abc"],
    ["youtube", "https://www.youtube.com/watch?v=abcdefghijkl"],
    ["youtube", "https://ｗｗｗ.youtube.com/watch?v=abcdefghijk"],
    ["youtube", "https://www.youtube.com/watch?v=abcdefghijk" + "a".repeat(300)],
    ["youtube", "https://bit.ly/abc"],
    ["x", "https://t.co/abc"],
    ["x", "https://x.com/home"],
    ["x", "https://x.com/sample/status/12ab"],
    ["x", "https://twitter.com.evil.example/a/status/1"],
    ["tiktok", "https://vm.tiktok.com/abc/"],
    ["tiktok", "https://www.tiktok.com/@sample/video/abc"],
    ["threads", "https://www.threads.com/@sample/post/a b"],
    ["instagram", "https://www.instagram.com/accounts/login/"],
    ["instagram", "https://instagr.am/p/CuAbCdEf123/"],
    ["facebook", "https://fb.me/x"],
    ["facebook", "https://www.facebook.com/profile.php?id=123"],
    ["facebook", "https://www.facebook.com/sharer/sharer.php"],
  ];
  it.each(bad)("%s: %s", (kind, url) => {
    const r = parseSnsItemUrl(kind, url);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/。$/); // 理由は 1 行の文
  });
  it("空・300 字より長い URL は使えない(切って別の URL にしない)", () => {
    expect(parseSnsItemUrl("youtube", "").ok).toBe(false);
    expect(parseSnsItemUrl("youtube", "   ").ok).toBe(false);
    const long = parseSnsItemUrl("youtube", `https://www.youtube.com/watch?v=abcdefghijk&x=${"a".repeat(300)}`);
    expect(long.ok).toBe(false);
    if (!long.ok) expect(long.reason).toContain("300");
  });
  it("理由に、サービス名と「ブラウザで開いたときの URL」を含む(専門の言葉を使わない)", () => {
    const r = parseSnsItemUrl("x", "https://x.com/home");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toContain("X");
      for (const w of ["oEmbed", "iframe", "SDK", "スクリプト"]) expect(r.reason).not.toContain(w);
    }
  });
});

describe("アカウント(設定のカード)", () => {
  it("@名前・名前(X だけ)・URL を、同じ URL にする", () => {
    expect(parseSnsAccount("x", "@sample_shop")).toEqual({ ok: true, url: "https://x.com/sample_shop" });
    expect(parseSnsAccount("x", "sample_shop")).toEqual({ ok: true, url: "https://x.com/sample_shop" });
    expect(parseSnsAccount("x", "https://twitter.com/sample_shop")).toEqual({ ok: true, url: "https://x.com/sample_shop" });
    expect(parseSnsAccount("youtube", "@sample")).toEqual({ ok: true, url: "https://www.youtube.com/@sample" });
    expect(parseSnsAccount("tiktok", "@sample")).toEqual({ ok: true, url: "https://www.tiktok.com/@sample" });
    expect(parseSnsAccount("threads", "@sample")).toEqual({ ok: true, url: "https://www.threads.com/@sample" });
    expect(parseSnsAccount("facebook", "@sample.page")).toEqual({ ok: true, url: "https://www.facebook.com/sample.page" });
    expect(parseSnsAccount("youtube", "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv")).toEqual({ ok: true, url: "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv" });
  });
  it("空は「使わない」", () => {
    for (const k of ["x", "youtube", "tiktok", "facebook", "threads"] as const) expect(parseSnsAccount(k, "  ")).toEqual({ ok: true, url: null });
  });
  it("使えない入力は、保存せず、理由を返す", () => {
    for (const [k, v] of [
      ["x", "@a b"],
      ["x", "https://evil.example/x.com/a"],
      ["x", "https://x.com.evil.example/a"],
      ["x", "https://x.com/a/b"],
      ["x", "@" + "a".repeat(101)],
      ["x", "x".repeat(301)],
      ["x", "＠sample"],
      ["x", "sample\\evil"],
      ["youtube", "sample"],
      ["youtube", "https://www.youtube.com/watch?v=abcdefghijk"],
      ["tiktok", "sample"],
      ["facebook", "sample.page"],
      ["threads", "https://www.threads.com/sample"],
    ] as const) {
      const r = parseSnsAccount(k, v);
      expect(r.ok, `${k}: ${v}`).toBe(false);
    }
  });
  it("名前は 100 字まで(英数字・_ . -)", () => {
    expect(parseSnsAccount("x", "@" + "a".repeat(100)).ok).toBe(true);
    expect(parseSnsAccount("x", "@" + "a".repeat(101)).ok).toBe(false);
  });
});

describe("LINE", () => {
  it("LINE ID は @ から始まる。URL は %40 にする", () => {
    expect(parseLineId("@abc1234")).toEqual({ ok: true, id: "@abc1234" });
    expect(parseLineId("  ")).toEqual({ ok: true, id: null });
    for (const v of ["abc1234", "@", "@a b", "@" + "a".repeat(101), "＠abc"]) expect(parseLineId(v).ok, v).toBe(false);
    expect(lineIdUrl("@abc1234")).toBe("https://line.me/R/ti/p/%40abc1234");
  });
  const contacts = [
    { id: "a", kind: "tel" as const, label: "", value: "03-1234-5678" },
    { id: "b", kind: "line" as const, label: "", value: "https://example.com/line" },
    { id: "c", kind: "line" as const, label: "", value: "https://lin.ee/abc" },
  ];
  it("設定の LINE ID があればそれ。無ければ連絡手段の最初の LINE(行き先が line.me / lin.ee のもの)。どちらも無ければ無し", () => {
    expect(snsLine({ ...DEFAULT_LP_SNS, lineId: "@abc1234", lineQr: "/site-assets/line-qr/abcdefgh" }, contacts)).toEqual({ href: "https://line.me/R/ti/p/%40abc1234", id: "@abc1234", qr: "/site-assets/line-qr/abcdefgh" });
    expect(snsLine(DEFAULT_LP_SNS, contacts)).toEqual({ href: "https://lin.ee/abc", id: null, qr: null });
    expect(snsLine(DEFAULT_LP_SNS, [contacts[0], contacts[1]])).toBeNull();
    expect(snsLine(DEFAULT_LP_SNS, [])).toBeNull();
    expect(snsLine(null, undefined)).toBeNull();
  });
});

describe("設定の SNS の整え", () => {
  it("壊れた値・使えない URL は捨てる(欠けた項目は null・false)", () => {
    expect(normalizeSns(undefined)).toEqual(DEFAULT_LP_SNS);
    expect(normalizeSns("x")).toEqual(DEFAULT_LP_SNS);
    expect(normalizeSns({ x: 1, youtube: "https://evil.example/", lineId: "abc", lineQr: "https://evil.example/q.png", privacyPageId: -3, confirmEmbeds: "yes" })).toEqual(DEFAULT_LP_SNS);
    expect(normalizeSns({ x: "https://x.com/sample", tiktok: "@t", lineId: "@abc1234", lineQr: "/site-assets/line-qr/abcdefgh", privacyPageId: 7, confirmEmbeds: true })).toEqual({
      ...DEFAULT_LP_SNS,
      x: "https://x.com/sample",
      tiktok: "https://www.tiktok.com/@t",
      lineId: "@abc1234",
      lineQr: "/site-assets/line-qr/abcdefgh",
      privacyPageId: 7,
      confirmEmbeds: true,
    });
  });
  it("LpSettings に入る。無い設定は既定のまま", () => {
    expect(normalizeLpSettings(undefined).sns).toEqual(DEFAULT_LP_SNS);
    expect(normalizeLpSettings({ sns: { x: "@sample" } }).sns.x).toBe("https://x.com/sample");
    expect(normalizeLpSettings({ sns: { x: "@sample" } })).toMatchObject({ ...DEFAULT_SEO_SETTINGS, enabled: false });
  });
  it("アカウントのリンクの並び(X・YouTube・TikTok・Facebook・Threads)", () => {
    const sns = normalizeSns({ threads: "@t", x: "@x", facebook: "@f", tiktok: "@k", youtube: "@y" });
    expect(snsAccountLinks(sns).map((l) => l.kind)).toEqual(["x", "youtube", "tiktok", "facebook", "threads"]);
    expect(snsAccountLinks(DEFAULT_LP_SNS)).toEqual([]);
    expect(snsAccountLinks(null)).toEqual([]);
  });
});

describe("検索への情報(sameAs)", () => {
  const base = { shop: { name: "店", phone: "", address: "", openMin: 0, closeMin: 0, closedWeekdays: [] }, booking: { enabled: false, url: "" }, instagram: null, contacts: [] };
  it("何も登録していなければ、従来と同じ(空)", () => {
    expect(shopSameAs(base as never)).toEqual([]);
    expect(shopSameAs({ ...base, sns: DEFAULT_LP_SNS } as never)).toEqual([]);
  });
  it("Instagram のあとに、X・YouTube・TikTok・Facebook・Threads。LINE は入れない", () => {
    const sns = normalizeSns({ x: "@x", youtube: "@y", tiktok: "@k", facebook: "@f", threads: "@t", lineId: "@abc1234" });
    const ig = { ...base, instagram: { username: "i", profileUrl: "https://www.instagram.com/i/", connected: false, posts: [] } };
    const before = shopSameAs(ig as never); // SNS を登録する前(従来)。Instagram の並びは変えない
    const out = shopSameAs({ ...ig, sns } as never);
    expect(out).toEqual([...before, "https://x.com/x", "https://www.youtube.com/@y", "https://www.tiktok.com/@k", "https://www.facebook.com/f", "https://www.threads.com/@t"]);
    expect(before[0]).toBe("https://www.instagram.com/i/");
    expect(out.join(" ")).not.toContain("line.me");
  });
});

describe("セクションの項目", () => {
  const it1 = (kind: SnsItem["kind"], url: string, title = ""): SnsItem => ({ kind, url, title });
  it("知らない種類・壊れた値の項目は捨て、6 件までにする", () => {
    const out = normalizeSnsItems([{ kind: "mastodon", url: "https://x" }, null, 3, { kind: "x", url: " https://x.com/a/status/1 ", title: "t".repeat(60) }, ...Array.from({ length: 9 }, () => ({ kind: "line" }))]);
    expect(out.length).toBe(SNS_MAX_ITEMS);
    expect(out[0]).toEqual({ kind: "x", url: "https://x.com/a/status/1", title: "t".repeat(40) });
    expect(out[1]).toEqual({ kind: "line", url: "", title: "" });
    expect(normalizeSnsItems("x")).toEqual([]);
  });
  it("使えない項目は表示しない。LINE は設定か連絡手段から", () => {
    const sns = { ...DEFAULT_LP_SNS, lineId: "@abc1234" };
    const shown = showableSnsItems([it1("youtube", "https://www.youtube.com/watch?v=abcdefghijk", "店内"), it1("x", "https://evil.example/"), it1("line", "")], sns, []);
    expect(shown.map((s) => [s.kind, s.title])).toEqual([["youtube", "店内"], ["line", "line.me"]]);
    expect(showableSnsItems([it1("line", "")], DEFAULT_LP_SNS, [])).toEqual([]);
    const r = resolveSnsItem(it1("line", ""), DEFAULT_LP_SNS, []);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain("LINE");
  });
  it("見出しが空なら、ドメイン", () => {
    const r = resolveSnsItem(it1("x", "https://twitter.com/a/status/1"), DEFAULT_LP_SNS, []);
    expect(r.ok && r.title).toBe("x.com");
  });
  it("押したときに表示: X はいつも。ほかは「確認する」がオンのとき", () => {
    expect(snsNeedsConsent("x", DEFAULT_LP_SNS)).toBe(true);
    expect(snsNeedsConsent("youtube", DEFAULT_LP_SNS)).toBe(false);
    expect(snsNeedsConsent("youtube", { ...DEFAULT_LP_SNS, confirmEmbeds: true })).toBe(true);
    expect(snsNeedsConsent("youtube", null)).toBe(false);
  });
});

describe("ホストの許可は、表に自分で書いた名前だけ(constructor などの受け継いだ名前を通さない)", () => {
  const INHERITED = ["constructor", "__proto__", "toString", "valueOf", "hasOwnProperty", "isPrototypeOf", "propertyIsEnumerable", "toLocaleString", "__defineGetter__"];
  const ITEM_KINDS = ["x", "youtube", "tiktok", "facebook", "threads", "instagram"] as const;
  const ACCOUNT_KINDS = ["x", "youtube", "tiktok", "facebook", "threads"] as const;

  it("項目: どの種類でも、受け継いだ名前のホストは使えない(https:// 付き・www. 付き)", () => {
    for (const kind of ITEM_KINDS) {
      for (const h of INHERITED) {
        for (const url of [`https://${h}/`, `https://${h}/@sample/post/AbCdE12345`, `https://www.${h}/watch?v=dQw4w9WgXcQ`, `https://${h}.com/`]) {
          expect(parseSnsItemUrl(kind, url).ok, `${kind} ${url}`).toBe(false);
        }
      }
    }
  });

  it("アカウント: どの種類でも、受け継いだ名前のホストは使えない(URL・スキーム無しの形)", () => {
    for (const kind of ACCOUNT_KINDS) {
      for (const h of INHERITED) {
        for (const raw of [`https://${h}/@sample`, `${h}/@sample`, `https://www.${h}/sample`, `${h}`]) {
          const r = parseSnsAccount(kind, raw);
          // 「constructor」だけの入力は、X だけ名前として読める(ホストではなくアカウント名)。URL の形のものは必ず使えない
          if (r.ok && /[/.]/.test(raw)) throw new Error(`${kind} ${raw} が通った: ${r.url}`);
          if (r.ok) expect(r.url).not.toMatch(new RegExp(`^https://(?:www\\.)?${h}/`));
        }
      }
    }
  });

  it("許可したドメインは、これまでどおり使える", () => {
    expect(parseSnsItemUrl("youtube", "https://youtu.be/dQw4w9WgXcQ").ok).toBe(true);
    expect(parseSnsItemUrl("x", "https://twitter.com/sample/status/123").ok).toBe(true);
    expect(parseSnsAccount("threads", "https://www.threads.net/@sample")).toEqual({ ok: true, url: "https://www.threads.com/@sample" });
  });

  it("知らない種類(保存値の壊れ)は、受け継いだ名前でも使えず、例外にもならない", () => {
    for (const k of INHERITED) {
      expect(parseSnsItemUrl(k as never, "https://youtube.com/watch?v=dQw4w9WgXcQ").ok).toBe(false);
      expect(parseSnsAccount(k as never, "@sample").ok).toBe(false);
      expect(snsEmbedHeight(k as never)).toBeNull();
    }
    expect(normalizeSnsItems([{ kind: "constructor", url: "https://x.com/a", title: "" }, { kind: "__proto__", url: "", title: "" }])).toEqual([]);
  });
  it("https の URL でドメインが違うとき: 入れてよいドメインを表から作って伝える。https でない・形が違うときは今までの文", () => {
    expect(parseSnsItemUrl("youtube", "https://www.youtube.com.evil.example/watch?v=dQw4w9WgXcQ")).toEqual({
      ok: false,
      reason: "YouTube の URL ではありません。youtube.com か youtu.be の URL を入れてください。",
    });
    const t = parseSnsItemUrl("tiktok", "https://example.com/@a/video/1234567890");
    expect(t.ok).toBe(false);
    if (!t.ok) expect(t.reason).toMatch(/^TikTok の URL ではありません。tiktok\.com/);
    const h = parseSnsItemUrl("youtube", "http://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(h.ok).toBe(false);
    if (!h.ok) expect(h.reason).toBe("https:// で始まる YouTube の URL を入れてください。");
  });
});
