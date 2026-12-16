// MyCRM の店舗情報(shop)を受け取る形と、MyCMS 自身の値に重ねる決まり(純関数)
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { mergeShop } from "@/lib/shop-info";
import { parseSiteData, storedSnapshotSchema } from "../schema";

vi.mock("server-only", () => ({}));

const O = "https://crm.example.test";
const base = { version: 1, menus: [], staff: [], promotions: [], booking: { enabled: false } };
const SHOP = { name: " テスト店 ", phone: "03-0000-0000", address: "東京都テスト区", openMin: 540, closeMin: 1200, closedWeekdays: [3, 1, 1] };

describe("parseSiteData の shop", () => {
  it("正しい shop は取り込む(空白は削り、定休日は重複を除いて並べる)", () => {
    const r = parseSiteData({ ...base, shop: SHOP }, O);
    expect(r.ok && r.snapshot.shop).toEqual({ ...SHOP, name: "テスト店", closedWeekdays: [1, 3] });
  });
  it("shop が無い(古い MyCRM)・null でも、ほかは取り込む。shop の項目は付かない", () => {
    for (const raw of [base, { ...base, shop: null }]) {
      const r = parseSiteData(raw, O);
      expect(r.ok).toBe(true);
      expect(r.ok && "shop" in r.snapshot).toBe(false);
    }
  });
  it("shop の形が合わないときは、shop だけ捨てて、ほかは取り込む", () => {
    for (const shop of ["x", { name: "a" }, { ...SHOP, openMin: 1200, closeMin: 540 }, { ...SHOP, closedWeekdays: [7] }]) {
      const r = parseSiteData({ ...base, menus: [{ id: 1, name: "カット", category: "cut", price: 1, durationMin: 30 }], shop }, O);
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.snapshot.shop).toBeUndefined();
        expect(r.snapshot.menus).toHaveLength(1);
      }
    }
  });
  it("長すぎる店名・電話・住所は、上限で切って取り込む(営業時間などほかの項目は残す)", () => {
    const r = parseSiteData({ ...base, shop: { ...SHOP, name: "あ".repeat(201), phone: "0".repeat(41), address: "い".repeat(301) } }, O);
    expect(r.ok && r.snapshot.shop).toMatchObject({ name: "あ".repeat(200), phone: "0".repeat(40), address: "い".repeat(300), openMin: 540, closeMin: 1200, closedWeekdays: [1, 3] });
  });
  it("shop 以外が壊れていれば、今までどおり、まるごと失敗", () => {
    expect(parseSiteData({ ...base, menus: "x", shop: SHOP }, O).ok).toBe(false);
  });
});

describe("保存した内容の読み戻し", () => {
  it("shop の無い古い保存も読める。shop が壊れていても、ほかは読める", () => {
    expect(storedSnapshotSchema.safeParse({ menus: [], staff: [], promotions: [], booking: null }).success).toBe(true);
    const r = storedSnapshotSchema.safeParse({ menus: [], staff: [], promotions: [], booking: null, shop: { name: 1 } });
    expect(r.success && r.data.shop).toBeUndefined();
  });
});

describe("mergeShop(店舗情報を使う側の入り口の決まり)", () => {
  const raw = { ...DEFAULT_SETTINGS, shopName: "自分の店", shopPhone: "090-1", shopAddress: "自分の住所", openMin: 600, closeMin: 1140, closedWeekdays: [2] };
  const my = { name: "MyCRM の店", phone: "", address: "MyCRM の住所", openMin: 540, closeMin: 1200, closedWeekdays: [0] };
  it("shop が無ければ、生の値のまま(from はすべて false)", () => {
    expect(mergeShop(raw, undefined)).toEqual({ effective: raw, from: { name: false, phone: false, address: false, hours: false } });
  });
  it("MyCRM の値を使う。空の項目は自分の値。営業時間と定休日は MyCRM の 1 組。生の値(raw)は書き換えない", () => {
    const r = mergeShop(raw, my);
    expect(r.effective).toMatchObject({ shopName: "MyCRM の店", shopPhone: "090-1", shopAddress: "MyCRM の住所", openMin: 540, closeMin: 1200, closedWeekdays: [0] });
    expect(r.from).toEqual({ name: true, phone: false, address: true, hours: true });
    expect(raw.shopName).toBe("自分の店");
  });
});
