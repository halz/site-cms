// サロンのデータを LP に渡すときに、決めた項目だけが写ることを確かめる。
// ここに無い項目(原価・連絡先・メモなど)が LP 側(公開ページの HTML・AI への指示文)に出ていかないための歯止め
import { describe, expect, it } from "vitest";
import { mapMenu, mapPromotion, mapShop, mapStaff } from "../data-map";

/** 余計な項目を持った行(DB の行を想定)を、型を気にせず渡すための道具 */
const row = <T,>(v: unknown) => v as T;

describe("サロンのデータを LP に出す形に写す", () => {
  it("店舗情報: 店名・電話・住所・営業時間・定休日だけ", () => {
    const shop = mapShop(row({ shopName: "Rota Hair", shopPhone: "03-1234-5678", shopAddress: "東京都", openMin: 600, closeMin: 1140, closedWeekdays: [2], taxRate: 10, ownerEmail: "owner@example.com", invoiceNumber: "T123" }));
    expect(shop).toEqual({ name: "Rota Hair", phone: "03-1234-5678", address: "東京都", openMin: 600, closeMin: 1140, closedWeekdays: [2] });
  });

  it("メニュー: 名前・分類・価格・時間・説明だけ(原価・並び順・有効かどうかは渡さない)", () => {
    const menu = mapMenu(row({ id: 1, name: "カット", category: "cut", price: 5500, durationMin: 60, description: null, cost: 800, sortOrder: 3, active: true, createdAt: "2026-01-01" }));
    expect(Object.keys(menu).sort()).toEqual(["category", "description", "durationMin", "id", "name", "price"]);
    expect(menu).toEqual({ id: 1, name: "カット", category: "cut", price: 5500, durationMin: 60, description: null });
  });

  it("スタッフ: 名前・役職・Instagram だけ(連絡先・時給・メモは渡さない)", () => {
    const staff = mapStaff(row({ id: 7, name: "山田 花子", role: "スタイリスト", phone: "090-0000-0000", email: "h@example.com", hourlyWage: 1500, note: "メモ", lineUserId: "U123" }), "hanako_hair");
    expect(Object.keys(staff).sort()).toEqual(["id", "instagram", "name", "role"]);
    expect(staff).toEqual({ id: 7, name: "山田 花子", role: "スタイリスト", instagram: "hanako_hair" });
    expect(mapStaff({ id: 8, name: "佐藤", role: null }, null).instagram).toBeNull();
  });

  it("プロモーション: セット価格・通常価格の合計・対象メニューの名前・期間だけ", () => {
    const p = {
      id: 3,
      name: "カット + カラー",
      setPrice: 11000,
      startDate: "2026-11-01",
      endDate: null,
      active: true,
      note: "社内メモ",
      items: [
        { slot: 0, menuId: 1, menu: { name: "カット", price: 5500, cost: 800 } },
        { slot: 1, menuId: 2, menu: { name: "カラー", price: 7700, cost: 2000 } },
        { slot: 1, menuId: 3, menu: { name: "ハイライト", price: 9900, cost: 2500 } },
        { slot: 1, menuId: 9, menu: null },
      ],
    };
    const promo = mapPromotion(row(p), [[1], [2, 3, 9]]);
    expect(Object.keys(promo).sort()).toEqual(["endDate", "id", "menuText", "name", "regularPrice", "setPrice", "startDate"]);
    // 通常価格 = スロットごとのいちばん高いメニューの合計。消えたメニュー(menu が無い)は数えない
    expect(promo).toEqual({ id: 3, name: "カット + カラー", setPrice: 11000, regularPrice: 5500 + 9900, menuText: "カット ＋ カラー / ハイライト", startDate: "2026-11-01", endDate: null });
  });
});
