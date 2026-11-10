import { describe, expect, it } from "vitest";
import { menuLabel, visitLabel } from "../visit";

describe("来店の内容の表示", () => {
  const menus = [{ name: "カット" }];
  it("会計がなければ予約のメニュー", () => {
    expect(visitLabel({ menus, sale: null })).toBe("カット");
    expect(visitLabel({ menus: [] })).toBe("メニュー未設定");
    expect(menuLabel([{ name: "カット" }, { name: "カラー" }])).toBe("カット・カラー");
  });
  it("会計があれば会計の明細(割引は除く)。会計で差し替えたメニューが出る", () => {
    const sale = {
      items: [
        { kind: "service", name: "コーンロウ" },
        { kind: "product", name: "シャンプー" },
        { kind: "product", name: "シャンプー" },
        { kind: "discount", name: "学割" },
      ],
    };
    expect(visitLabel({ menus, sale })).toBe("コーンロウ・シャンプー");
  });
  it("会計の明細が割引だけなら予約のメニュー", () => {
    expect(visitLabel({ menus, sale: { items: [{ kind: "discount", name: "割引" }] } })).toBe("カット");
  });
});
