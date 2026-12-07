// 公開ページの「今日」: キャッシュ(unstable_cache)が古い値を返しても、表示時の日本時間の日付で判定する。
// unstable_cache は、期限が切れたあとの最初の 1 回は古い値を返す(裏で作り直す)。ここでは、その「古い値を返すキャッシュ」を模して確かめる
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_LP_HEADER, DEFAULT_LP_THEME, type LpDoc, newSection } from "@/lp/core/doc";
import { FULL_DATA } from "@/lp/core/__tests__/fixtures";
import { jstToday, withToday } from "@/lp/core/today";
import { newNewsItem } from "@/lp/sections/core/news/def";
import { LpView } from "@/lp/ui/lp-view";

// 昨日(2026-12-07)に作られたまま、期限が切れて残っているキャッシュ
const STALE_TODAY = "2026-12-07";
const staleDoc = (() => {
  const s = newSection("news", "n1");
  // 2026-06-10 は、12/07 から数えて 180 日前(まだ出る)・12/08 から数えて 181 日前(隠れる)
  s.props = { ...s.props, limit: 3, staleDays: 180, items: [{ ...newNewsItem(), title: "境目のお知らせ", date: "2026-06-10" }, { ...newNewsItem(), title: "新しいお知らせ", date: "2026-12-01" }] };
  return { v: 1, meta: { title: "", description: "" }, theme: { ...DEFAULT_LP_THEME }, fixedCta: { mode: "none", items: [] }, header: { ...DEFAULT_LP_HEADER }, sections: [s] } as unknown as LpDoc;
})();
const staleLp = { kind: "ok" as const, title: "t", doc: staleDoc, data: { ...FULL_DATA, today: STALE_TODAY } };

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  // 期限切れのキャッシュ: 作り直す関数は呼ばず、古い値をそのまま返す
  unstable_cache: () => async () => staleLp,
  revalidateTag: () => {},
}));
vi.mock("@/lp/host/db", () => ({ db: {}, lpAssets: {}, lpPages: {}, lpPageVersions: {} }));
vi.mock("@/lp/host/server", () => ({ lpHost: {} }));
vi.mock("@/lp/server/settings", () => ({ getLpSettings: async () => ({}) }));

const view = (lp: { doc: LpDoc; data: typeof FULL_DATA }) => renderToStaticMarkup(createElement(LpView, { doc: lp.doc, data: lp.data }));

describe("日本時間の今日", () => {
  it("日付の境目: 15:00 UTC(= 0:00 JST)で変わる", () => {
    expect(jstToday(new Date("2026-12-07T14:59:59Z"))).toBe("2026-12-07");
    expect(jstToday(new Date("2026-12-07T15:00:00Z"))).toBe("2026-12-08");
    expect(jstToday(new Date("2026-12-31T15:00:00Z"))).toBe("2027-01-01");
    expect(jstToday(new Date("2026-02-28T15:30:00+00:00"))).toBe("2026-03-01");
  });
  it("withToday は「今日」だけを差し替える", () => {
    const d = withToday({ ...FULL_DATA, today: STALE_TODAY }, new Date("2026-12-08T00:00:30+09:00"));
    expect(d.today).toBe("2026-12-08");
    expect(d.shop).toBe(FULL_DATA.shop);
  });
});

describe("公開ページ(getPublicLp): 期限切れのキャッシュが古い値を返しても、お知らせは表示時の日付で決まる", () => {
  it("キャッシュの中の日付は昨日のまま(古い値)。そのまま描くと、境目のお知らせが出てしまう", () => {
    expect(view(staleLp)).toContain("境目のお知らせ");
  });
  it("getPublicLp は、キャッシュが古くても、日付が変わった直後の最初の 1 回から、新しい日付で判定する", async () => {
    const { getPublicLp } = await import("@/lp/server/store");
    const lp = await getPublicLp("x", new Date("2026-12-07T15:00:30Z")); // 日本時間 12/08 0:00:30
    if (lp.kind !== "ok") throw new Error("ok のはず");
    expect(lp.data.today).toBe("2026-12-08");
    const h = view(lp);
    expect(h).not.toContain("境目のお知らせ"); // 181 日前: 隠れる
    expect(h).toContain("新しいお知らせ");
  });
  it("同じ日の最後(23:59:59 JST)までは、前日と同じ判定のまま", async () => {
    const { getPublicLp } = await import("@/lp/server/store");
    const lp = await getPublicLp("x", new Date("2026-12-07T14:59:59Z")); // 日本時間 12/07 23:59:59
    if (lp.kind !== "ok") throw new Error("ok のはず");
    expect(lp.data.today).toBe("2026-12-07");
    expect(view(lp)).toContain("境目のお知らせ"); // 180 日前: まだ出る
  });
  it("何日も開かれなかったあと(キャッシュが数日前のまま)でも、最初の 1 回から今日の日付", async () => {
    const { getPublicLp } = await import("@/lp/server/store");
    const lp = await getPublicLp("x", new Date("2026-12-20T03:00:00Z"));
    if (lp.kind !== "ok") throw new Error("ok のはず");
    expect(lp.data.today).toBe("2026-12-20");
  });
});
