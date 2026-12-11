import { describe, expect, it } from "vitest";
import { DEFAULT_LP_SETTINGS, normalizeLpSettings } from "../doc";
import { charLength, clipChars, DEFAULT_SEO_SETTINGS, normalizeSeoSettings, parseVerificationCode, resolveSchemaType, siteNameOf } from "../seo-settings";

describe("検索と AI への表示の設定の読み込み", () => {
  it("足したキーが無い古い保存値は、既定で埋める(既存の値は変わらない)", () => {
    const old = { enabled: true, offRedirect: true, offRedirectUrl: "https://example.com/", adminOrigin: "https://app.vercel.app", businessKind: "カフェ", bookingUrl: "https://hotpepper.example/", contacts: [] };
    const s = normalizeLpSettings(old);
    expect(s).toMatchObject({ enabled: true, offRedirect: true, offRedirectUrl: "https://example.com/", adminOrigin: "https://app.vercel.app", businessKind: "カフェ", bookingUrl: "https://hotpepper.example/", contacts: [] });
    expect({ ...s, enabled: false, offRedirect: false, offRedirectUrl: null, adminOrigin: null, businessKind: "", bookingUrl: null }).toEqual(DEFAULT_LP_SETTINGS);
  });
  it("既定: 検索に載せる・AI 検索オン・学習オフ・知らせオン・案内ファイルオフ", () => {
    expect(DEFAULT_SEO_SETTINGS).toMatchObject({ indexable: true, aiSearch: true, aiTraining: false, indexNow: true, llmsTxt: false, schemaType: "", shareImage: null });
    expect(normalizeSeoSettings(undefined)).toEqual(DEFAULT_SEO_SETTINGS);
    expect(normalizeSeoSettings("garbage")).toEqual(DEFAULT_SEO_SETTINGS);
  });
  it("保存した値を読み戻せる", () => {
    const v = { schemaType: "Restaurant", siteName: "店", siteDescription: "説明", shareImage: "/site-assets/share/abcd1234", shareImageWidth: 1200, shareImageHeight: 630, indexable: false, aiSearch: false, aiTraining: true, googleVerification: "abcdefghij_-12", bingVerification: "ABCDEFGHIJ1234", indexNow: false, indexNowKey: "0123456789abcdef0123456789abcdef", llmsTxt: true };
    expect(normalizeSeoSettings(v)).toEqual(v);
  });
  it("壊れた値は捨てる(外のアドレスの画像・形の合わない確認コード・長すぎる文字)", () => {
    const s = normalizeSeoSettings({ schemaType: "Evil", siteName: "あ".repeat(100), siteDescription: "い".repeat(500), shareImage: "https://evil.example/x.png", shareImageWidth: 99, googleVerification: "<script>", bingVerification: "short", indexNowKey: "../etc", indexable: "no" });
    expect(s.schemaType).toBe("");
    expect(Array.from(s.siteName)).toHaveLength(40);
    expect(Array.from(s.siteDescription)).toHaveLength(120);
    expect(s.shareImage).toBeNull();
    expect(s.shareImageWidth).toBe(0);
    expect(s.googleVerification).toBe("");
    expect(s.bingVerification).toBe("");
    expect(s.indexNowKey).toBe("");
    expect(s.indexable).toBe(true); // false と書いてあるときだけオフ
  });
});

describe("文字数は文字単位(𠮷 のような 2 つ分の文字も 1 文字)", () => {
  it("上限ちょうどの 𠮷 は、読み直しても同じ文字数・同じ文字", () => {
    const s = normalizeSeoSettings({ siteName: "𠮷".repeat(40), siteDescription: "𠮷".repeat(120) });
    expect(s.siteName).toBe("𠮷".repeat(40));
    expect(s.siteDescription).toBe("𠮷".repeat(120));
  });
  it("上限を超えたら、文字の途中ではなく文字の切れ目で切る(壊れた文字が残らない)", () => {
    const s = normalizeSeoSettings({ siteName: "𠮷".repeat(41), siteDescription: `${"あ".repeat(119)}𠮷𠮷` });
    expect(Array.from(s.siteName)).toHaveLength(40);
    expect(s.siteName.isWellFormed()).toBe(true);
    expect(s.siteDescription).toBe(`${"あ".repeat(119)}𠮷`);
    expect(charLength(s.siteDescription)).toBe(120);
  });
  it("clipChars・charLength", () => {
    expect(charLength("a𠮷b")).toBe(3);
    expect(clipChars("a𠮷b", 2)).toBe("a𠮷");
    expect(clipChars("abc", 5)).toBe("abc");
  });
});

describe("所有確認コード", () => {
  it("英数字と - _ の 10〜120 文字", () => {
    expect(parseVerificationCode("abcDEF123_-xyz")).toEqual({ ok: true, code: "abcDEF123_-xyz" });
    expect(parseVerificationCode("  abcdefghij  ")).toEqual({ ok: true, code: "abcdefghij" });
    expect(parseVerificationCode("")).toEqual({ ok: true, code: "" });
    expect(parseVerificationCode("a".repeat(120))).toEqual({ ok: true, code: "a".repeat(120) });
    for (const bad of ["short", "a".repeat(121), "abc def ghijkl", 'abcdefghij"onload=', "abcdefghij>", "日本語のコードです十文字以上"]) expect(parseVerificationCode(bad)).toEqual({ ok: false });
  });
  it("<meta …> を丸ごと貼ると、content の値を取り出す", () => {
    expect(parseVerificationCode('<meta name="google-site-verification" content="AbCdEf123456_-xyz" />')).toEqual({ ok: true, code: "AbCdEf123456_-xyz" });
    expect(parseVerificationCode("<meta name='msvalidate.01' content='0123456789ABCDEF' />")).toEqual({ ok: true, code: "0123456789ABCDEF" });
  });
  it("タグの中身が悪いものは受け付けない", () => {
    expect(parseVerificationCode('<meta name="x" content="abc&quot;><script>alert(1)</script>" />')).toEqual({ ok: false });
    expect(parseVerificationCode("<script>alert(1)</script>")).toEqual({ ok: false });
    expect(parseVerificationCode('<meta name="x" />')).toEqual({ ok: false });
  });
});

describe("お店の種類・サイト名", () => {
  it("選んでいればそれ。未設定は業種から(美容系 → BeautySalon、飲食系 → Restaurant、ほか → LocalBusiness)", () => {
    expect(resolveSchemaType("NailSalon", "飲食店")).toBe("NailSalon");
    expect(resolveSchemaType("", "美容室")).toBe("BeautySalon");
    expect(resolveSchemaType("", "ヘアサロン")).toBe("BeautySalon");
    expect(resolveSchemaType("", "飲食店")).toBe("Restaurant");
    expect(resolveSchemaType("", "カフェ")).toBe("Restaurant");
    expect(resolveSchemaType("", "看板製作")).toBe("LocalBusiness");
    expect(resolveSchemaType("", "")).toBe("LocalBusiness");
    expect(resolveSchemaType("", "パンフレット制作")).toBe("LocalBusiness");
    expect(resolveSchemaType("", "整体院")).toBe("LocalBusiness");
  });
  it("サイト名は、設定 → 店名の順", () => {
    expect(siteNameOf({ siteName: " 設定名 " }, "店名")).toBe("設定名");
    expect(siteNameOf({ siteName: "" }, " 店名 ")).toBe("店名");
    expect(siteNameOf({ siteName: "" }, "")).toBe("");
  });
});
