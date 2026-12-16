import { describe, expect, it } from "vitest";
import { navFor, titleFor } from "../nav";

const labels = (f: { god: boolean; lp: boolean; mycrm: boolean }) => navFor(f).flatMap((g) => g.items.map((i) => i.label));

describe("左のメニューの「MyCRM の情報」", () => {
  it("MyCRM とつながっているときだけ出る(ふつうのスタッフにも出る)", () => {
    expect(labels({ god: false, lp: true, mycrm: true })).toContain("MyCRM の情報");
    expect(labels({ god: false, lp: true, mycrm: false })).not.toContain("MyCRM の情報");
  });
  it("画面名が合い、「MyCRM 連携」(オーナー用の設定)と取り違えない", () => {
    expect(titleFor("/admin/settings/mycrm-info")).toBe("MyCRM の情報");
    expect(titleFor("/admin/settings/mycrm")).toBe("MyCRM 連携");
  });
});
