import { describe, expect, it } from "vitest";
import {
  bookingLink,
  closedDatesFromBlocks,
  describeRegularHours,
  directionsUrl,
  isPlaceId,
  lastMonths,
  maskSecret,
  normalizeSocialApps,
  resolveSocialApps,
  socialAppError,
  mapsEmbedUrl,
  mergeSpecialHours,
  monthlyMetrics,
  normalizeInstagramHandle,
  normalizeSocialSettings,
  parseBookingSource,
  regularHoursDiff,
  reviewAiPrompt,
  reviewCutoff,
  reviewMetaUsable,
  reviewStatsFresh,
  REVIEW_KEEP_DAYS,
  sourceTable,
  specialHoursDiff,
  starNumber,
  toGoogleRegularHours,
  withBookingSource,
} from "../social";

const PLACE = "ChIJN1t_tDeuEmsRUsoyG83frY4";
const shop = { openMin: 600, closeMin: 1140, closedWeekdays: [2] }; // 10:00〜19:00、火曜定休

describe("設定", () => {
  it("Instagram のアカウント名: @・URL を受け付け、使えない文字は null", () => {
    expect(normalizeInstagramHandle("@Rota.Hair")).toBe("rota.hair");
    expect(normalizeInstagramHandle("https://www.instagram.com/rota_hair/?hl=ja")).toBe("rota_hair");
    expect(normalizeInstagramHandle("instagram.com/abc")).toBe("abc");
    expect(normalizeInstagramHandle("bad name")).toBeNull();
    expect(normalizeInstagramHandle(".dot")).toBeNull();
    expect(normalizeInstagramHandle("a".repeat(31))).toBeNull();
    expect(normalizeInstagramHandle(42)).toBeNull();
  });

  it("保存値の正規化: 壊れた値は捨てる", () => {
    // 以前の「口コミを書いてもらう URL」(reviewUrl)は使わないので捨てる
    const s = normalizeSocialSettings({ placeId: "x", reviewUrl: "https://g.page/r/abc/review", staffInstagram: { "1": "@ok_name", abc: "x", "2": "bad name" }, gbpAutoSync: "yes" });
    expect(s).toEqual({ placeId: null, instagramHandle: null, staffInstagram: { "1": "ok_name" }, gbpAutoSync: false });
    expect(normalizeSocialSettings({ instagramHandle: "@Rota.Hair" }).instagramHandle).toBe("rota.hair");
    expect(normalizeSocialSettings({ placeId: PLACE, gbpAutoSync: true }).placeId).toBe(PLACE);
    expect(isPlaceId("short")).toBe(false);
  });
});

describe("Google マップ", () => {
  it("地図: キーと場所があるときだけ。Place ID があればそれを使う", () => {
    expect(mapsEmbedUrl(null, { placeId: PLACE, name: "店", address: "東京" })).toBeNull();
    expect(mapsEmbedUrl("KEY", { placeId: null, name: "店", address: "" })).toBeNull();
    const u = new URL(mapsEmbedUrl("KEY", { placeId: PLACE, name: "店", address: "東京" })!);
    expect(u.origin + u.pathname).toBe("https://www.google.com/maps/embed/v1/place");
    expect(u.searchParams.get("q")).toBe(`place_id:${PLACE}`);
    expect(u.searchParams.get("key")).toBe("KEY");
    expect(new URL(mapsEmbedUrl("KEY", { placeId: null, name: "Rota", address: "渋谷区1-2" })!).searchParams.get("q")).toBe("Rota 渋谷区1-2");
  });

  it("経路のリンク(キー不要)", () => {
    expect(directionsUrl({ placeId: null, name: "店", address: "" })).toBeNull();
    const u = new URL(directionsUrl({ placeId: PLACE, name: "Rota", address: "渋谷区1-2" })!);
    expect(u.searchParams.get("api")).toBe("1");
    expect(u.searchParams.get("destination")).toBe("Rota 渋谷区1-2");
    expect(u.searchParams.get("destination_place_id")).toBe(PLACE);
  });
});

describe("予約の経路", () => {
  it("決まった経路だけ受け付ける", () => {
    expect(parseBookingSource("instagram")).toBe("instagram");
    expect(parseBookingSource("evil")).toBeNull();
    expect(parseBookingSource(null)).toBeNull();
    expect(bookingLink("https://a.example/", "google")).toBe("https://a.example/book?from=google");
  });

  it("LP の予約ボタンに from=lp を付ける(すでにあれば変えない)", () => {
    expect(withBookingSource("https://a.example/book", "lp")).toBe("https://a.example/book?from=lp");
    expect(withBookingSource("/book?x=1", "lp")).toBe("/book?x=1&from=lp");
    expect(withBookingSource("/book?from=google", "lp")).toBe("/book?from=google");
    expect(withBookingSource("", "lp")).toBe("");
  });

  it("経路ごとの表: 0 件の経路も決まった順に、最後に経路なし", () => {
    const t = sourceTable([
      { source: "google", bookings: 2, visited: 1, sales: 8000 },
      { source: null, bookings: 3, visited: 3, sales: 15000 },
    ]);
    expect(t.map((r) => r.source)).toEqual(["instagram", "google", "lp", "line", "qr", ""]);
    expect(t[1]).toMatchObject({ bookings: 2, visited: 1, sales: 8000 });
    expect(t[0]).toMatchObject({ bookings: 0, sales: 0 });
    expect(t[5]).toMatchObject({ label: "リンクを使わない Web 予約", bookings: 3 });
  });
});

describe("Google ビジネスプロフィール: 営業時間", () => {
  it("営業時間 → regularHours(定休日は入れない)", () => {
    const { periods } = toGoogleRegularHours(shop);
    expect(periods).toHaveLength(6);
    expect(periods.find((p) => p.openDay === "TUESDAY")).toBeUndefined();
    expect(periods[0]).toEqual({ openDay: "SUNDAY", openTime: { hours: 10, minutes: 0 }, closeDay: "SUNDAY", closeTime: { hours: 19, minutes: 0 } });
    expect(describeRegularHours(periods)[2]).toBe("休み");
    expect(describeRegularHours(periods)[1]).toBe("10:00〜19:00");
  });

  it("Google との比べ: 同じなら changed なし、Google が未設定ならすべて changed", () => {
    expect(regularHoursDiff(toGoogleRegularHours(shop).periods, shop).every((r) => !r.changed)).toBe(true);
    // Google では月曜が 20 時まで(分の省略にも対応)
    const g = toGoogleRegularHours(shop).periods.map((p) => (p.openDay === "MONDAY" ? { ...p, openTime: { hours: 10 }, closeTime: { hours: 20 } } : p));
    const diff = regularHoursDiff(g, shop);
    expect(diff.filter((r) => r.changed).map((r) => r.day)).toEqual(["月"]);
    expect(diff[1]).toMatchObject({ google: "10:00〜20:00", ours: "10:00〜19:00" });
    expect(regularHoursDiff(undefined, shop).every((r) => r.changed && r.google === "未設定")).toBe(true);
  });

  it("臨時休業: 終日ふさいだ日だけ(定休日・一部だけの枠は除く)", () => {
    const blocks = [
      { date: "2026-12-01", startMin: 600, endMin: 1140 }, // 火曜 = 定休日
      { date: "2026-12-03", startMin: 0, endMin: 1440 },
      { date: "2026-12-04", startMin: 600, endMin: 720 }, // 一部だけ
      { date: "2026-12-03", startMin: 600, endMin: 1140 },
    ];
    expect(closedDatesFromBlocks(blocks, shop)).toEqual(["2026-12-03"]);
  });

  it("臨時休業の反映: 期間内は管理画面に合わせ、期間外の Google の設定は残す", () => {
    const google = [
      { startDate: { year: 2026, month: 11, day: 1 }, closed: true }, // 期間より前
      { startDate: { year: 2026, month: 12, day: 5 }, closed: true }, // Google だけの休み → 外す
      { startDate: { year: 2027, month: 6, day: 1 }, closed: true }, // 期間より後
    ];
    const merged = mergeSpecialHours(google, ["2026-12-03"], "2026-11-18", "2027-02-16");
    expect(merged.map((p) => `${p.startDate.year}-${p.startDate.month}-${p.startDate.day}`)).toEqual(["2026-11-1", "2026-12-3", "2027-6-1"]);
    expect(specialHoursDiff(google, ["2026-12-03"], "2026-11-18", "2027-02-16")).toEqual({ add: ["2026-12-03"], remove: ["2026-12-05"] });
  });
});

describe("Google ビジネスプロフィール: 口コミ・実績", () => {
  it("星の数", () => {
    expect(starNumber("FIVE")).toBe(5);
    expect(starNumber("ONE")).toBe(1);
    expect(starNumber("STAR_RATING_UNSPECIFIED")).toBe(0);
    expect(starNumber(undefined)).toBe(0);
  });

  it("直近の月(年をまたぐ)", () => {
    expect(lastMonths("2026-02-10", 4)).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  });

  it("日ごとの値を月ごとに合計し、表示の項目にまとめる", () => {
    const series = [
      { dailyMetric: "BUSINESS_IMPRESSIONS_MOBILE_MAPS", timeSeries: { datedValues: [{ date: { year: 2026, month: 10, day: 1 }, value: "10" }, { date: { year: 2026, month: 11, day: 2 }, value: "5" }] } },
      { dailyMetric: "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH", timeSeries: { datedValues: [{ date: { year: 2026, month: 11, day: 3 }, value: "7" }] } },
      { dailyMetric: "CALL_CLICKS", timeSeries: { datedValues: [{ date: { year: 2026, month: 11, day: 3 } }] } }, // 値なし = 0
      { dailyMetric: "UNKNOWN", timeSeries: { datedValues: [{ date: { year: 2026, month: 11, day: 3 }, value: "99" }] } },
    ];
    expect(monthlyMetrics(series, ["2026-10", "2026-11"])).toEqual([
      { month: "2026-10", values: { views: 10, calls: 0, directions: 0, website: 0 } },
      { month: "2026-11", values: { views: 12, calls: 0, directions: 0, website: 0 } },
    ]);
  });

  it("AI への依頼文: 投稿者の名前は入れない・本文なしにも対応", () => {
    const p = reviewAiPrompt({ shopName: "Rota Hair", stars: 4, comment: "", instruction: "" });
    expect(p).toContain("★★★★☆");
    expect(p).toContain("本文なし");
    expect(p).not.toContain("返信の方針");
    expect(reviewAiPrompt({ shopName: "Rota", stars: 2, comment: "待たされた", instruction: "短めに" })).toContain("# 返信の方針\n短めに");
  });
});

describe("提供側の設定(アプリの ID・キー)", () => {
  const empty = normalizeSocialApps(undefined);
  it("形の正しくない値は保存値として受け付けない", () => {
    expect(socialAppError("metaAppId", "1675445680894425")).toBeNull();
    expect(socialAppError("metaAppId", "abc")).toMatch(/Meta アプリ ID/);
    expect(socialAppError("metaAppSecret", "0123456789abcdef0123456789abcdef")).toBeNull();
    expect(socialAppError("metaAppSecret", "not-a-secret!")).toMatch(/Meta アプリシークレット/);
    expect(socialAppError("metaConfigId", "1975910693388878")).toBeNull();
    expect(socialAppError("googleClientId", "1234-abc.apps.googleusercontent.com")).toBeNull();
    expect(socialAppError("googleClientId", "evil.example.com")).toMatch(/googleusercontent/);
    expect(socialAppError("mapsEmbedKey", "short")).toMatch(/20 文字以上/);
    expect(normalizeSocialApps({ metaAppId: "12345678", metaAppSecret: "x", mapsEmbedKey: 42 })).toEqual({ ...empty, metaAppId: "12345678" });
  });
  it("画面の値 > 環境変数。どちらも無ければ未設定", () => {
    const saved = { ...empty, mapsEmbedKey: "AIzaScreenKey000000000000" };
    const r = resolveSocialApps(saved, { GOOGLE_MAPS_EMBED_KEY: "AIzaEnvKey0000000000000000", GOOGLE_PLACES_API_KEY: " AIzaPlacesEnv0000000000000 ", INSTAGRAM_APP_ID: "" });
    expect(r.mapsEmbedKey).toEqual({ value: "AIzaScreenKey000000000000", source: "screen" });
    expect(r.placesApiKey).toEqual({ value: "AIzaPlacesEnv0000000000000", source: "env" });
    expect(r.metaAppId).toEqual({ value: null, source: null });
  });
  it("秘密の値は末尾 4 文字だけ見せる", () => {
    expect(maskSecret("abcdefghijklmnop")).toBe("…mnop");
    expect(maskSecret(null)).toBeNull();
  });
});

describe("口コミの保存期間(30 日)", () => {
  const NOW = new Date("2026-12-12T03:00:00.000Z");
  const day = 86_400_000;
  it("30 日。境目は now の 30 日前ちょうど", () => {
    expect(REVIEW_KEEP_DAYS).toBe(30);
    expect(reviewCutoff(NOW)).toBe("2026-11-12T03:00:00.000Z");
    expect(reviewCutoff(new Date(NOW.getTime() + day))).toBe("2026-11-13T03:00:00.000Z");
  });
  it("reviewStatsFresh: 30 日ちょうど・29 日前は新しい、31 日前は古い。1 度も取り込んでいない(null)は今までどおり新しい扱い。読めない日付は古い扱い", () => {
    const at = (d: number) => new Date(NOW.getTime() - d * day).toISOString();
    expect(reviewStatsFresh(at(29), NOW)).toBe(true);
    expect(reviewStatsFresh(at(30), NOW)).toBe(true);
    expect(reviewStatsFresh(at(31), NOW)).toBe(false);
    expect(reviewStatsFresh(new Date(NOW.getTime() - 30 * day - 1).toISOString(), NOW)).toBe(false);
    expect(reviewStatsFresh(null, NOW)).toBe(true);
    expect(reviewStatsFresh(undefined, NOW)).toBe(true);
    expect(reviewStatsFresh("not a date", NOW)).toBe(false);
  });
  it("reviewMetaUsable: meta の平均・件数を使ってよいのは、取り込めた日時があり 30 日以内のときだけ(空・31 日前・読めない日付は使わない)", () => {
    const at = (d: number) => new Date(NOW.getTime() - d * day).toISOString();
    expect(reviewMetaUsable(at(1), NOW)).toBe(true);
    expect(reviewMetaUsable(at(30), NOW)).toBe(true);
    expect(reviewMetaUsable(at(31), NOW)).toBe(false);
    expect(reviewMetaUsable(null, NOW)).toBe(false);
    expect(reviewMetaUsable(undefined, NOW)).toBe(false);
    expect(reviewMetaUsable("", NOW)).toBe(false);
    expect(reviewMetaUsable("not a date", NOW)).toBe(false);
  });
});
