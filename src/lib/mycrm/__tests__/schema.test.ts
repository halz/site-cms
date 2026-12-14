import { describe, expect, it } from "vitest";
import { MYCRM_LIMITS, parseSiteData, safeBookingUrl } from "../schema";

const ORIGIN = "https://crm.example.com";
const base = () => ({
  version: 1,
  generatedAt: "2026-01-01T00:00:00.000Z",
  shop: { name: "サンプル店", phone: "000", address: "どこか", hours: "10-19" },
  menus: [{ id: 1, name: "カット", category: "cut", price: 4000, durationMin: 60, description: "説明" }],
  staff: [{ id: 2, name: "スタッフA", role: "" }],
  promotions: [{ id: 3, name: "春の特典", setPrice: 9000, regularPrice: 12000, menuText: "カット + カラー", startDate: "2026-03-01", endDate: null }],
  booking: { enabled: true, url: `${ORIGIN}/book` },
  extra: "知らない項目",
});

describe("parseSiteData", () => {
  it("version 1 の形を、保存する形にする(知らない項目・店舗情報は捨てる。空の役職は null)", () => {
    const r = parseSiteData(base(), ORIGIN);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.snapshot.menus[0]).toEqual({ id: 1, name: "カット", category: "cut", price: 4000, durationMin: 60, description: "説明" });
    expect(r.snapshot.staff[0]).toEqual({ id: 2, name: "スタッフA", role: null });
    expect(r.snapshot.promotions[0].endDate).toBeNull();
    expect(r.snapshot.booking).toEqual({ enabled: true, url: `${ORIGIN}/book` });
    expect(JSON.stringify(r.snapshot)).not.toContain("サンプル店");
    expect(JSON.stringify(r.snapshot)).not.toContain("知らない項目");
  });

  it("version が 1 でない・形が違うものは失敗", () => {
    expect(parseSiteData({ ...base(), version: 2 }, ORIGIN).ok).toBe(false);
    expect(parseSiteData({ ...base(), version: "1" }, ORIGIN).ok).toBe(false);
    expect(parseSiteData(null, ORIGIN).ok).toBe(false);
    expect(parseSiteData([], ORIGIN).ok).toBe(false);
    expect(parseSiteData({ ...base(), menus: "x" }, ORIGIN).ok).toBe(false);
    const m = base();
    (m.menus[0] as Record<string, unknown>).price = "4000";
    expect(parseSiteData(m, ORIGIN).ok).toBe(false);
    const n = base();
    (n.menus[0] as Record<string, unknown>).price = -1;
    expect(parseSiteData(n, ORIGIN).ok).toBe(false);
    const d = base();
    (d.promotions[0] as Record<string, unknown>).startDate = "2026/03/01";
    expect(parseSiteData(d, ORIGIN).ok).toBe(false);
  });

  it("文字数・件数の上限を超えたら失敗(切り詰めない)", () => {
    const long = base();
    long.menus[0].name = "あ".repeat(MYCRM_LIMITS.name + 1);
    expect(parseSiteData(long, ORIGIN).ok).toBe(false);
    const desc = base();
    desc.menus[0].description = "あ".repeat(MYCRM_LIMITS.description + 1);
    expect(parseSiteData(desc, ORIGIN).ok).toBe(false);
    const many = base();
    many.menus = Array.from({ length: MYCRM_LIMITS.menus + 1 }, (_, i) => ({ ...many.menus[0], id: i + 1 }));
    expect(parseSiteData(many, ORIGIN).ok).toBe(false);
    const dup = base();
    dup.staff = [dup.staff[0], dup.staff[0]];
    expect(parseSiteData(dup, ORIGIN).ok).toBe(false);
    const edge = base();
    edge.menus = Array.from({ length: MYCRM_LIMITS.menus }, (_, i) => ({ ...edge.menus[0], id: i + 1 }));
    expect(parseSiteData(edge, ORIGIN).ok).toBe(true);
  });

  it("HTML のような文字は、そのまま文字として持つ(解釈しない)", () => {
    const x = base();
    x.menus[0].name = "<script>alert(1)</script>";
    const r = parseSiteData(x, ORIGIN);
    expect(r.ok && r.snapshot.menus[0].name).toBe("<script>alert(1)</script>");
  });
});

describe("booking.url は、保存した URL と同じ origin の http(s) だけ", () => {
  it("同じ origin だけ使う。別の origin・javascript:・ユーザー情報つき・壊れた形・オフ・URL なしは「Web 予約なし」", () => {
    expect(safeBookingUrl(`${ORIGIN}/book`, ORIGIN)).toBe(`${ORIGIN}/book`);
    for (const u of ["https://evil.example.net/book", "javascript:alert(1)", "data:text/html,x", `https://u:p@crm.example.com/book`, "//crm.example.com/book", "/book", "not a url", "http://crm.example.com/book", null, undefined, ""]) {
      expect(safeBookingUrl(u, ORIGIN), String(u)).toBeNull();
    }
    const off = base();
    off.booking = { enabled: false, url: `${ORIGIN}/book` };
    expect(parseSiteData(off, ORIGIN)).toMatchObject({ ok: true, snapshot: { booking: null } });
    const other = base();
    other.booking = { enabled: true, url: "https://evil.example.net/book" };
    expect(parseSiteData(other, ORIGIN)).toMatchObject({ ok: true, snapshot: { booking: null } });
  });
});
