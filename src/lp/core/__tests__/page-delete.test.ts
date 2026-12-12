import { describe, expect, it } from "vitest";
import { deleteConfirmText } from "../page-delete";

describe("deleteConfirmText(削除の前の確認の文。一覧・詳細・編集画面で同じ)", () => {
  it("いつも「元に戻せません」", () => {
    expect(deleteConfirmText({ published: false, inNav: false })).toBe("この LP を削除しますか？\n元に戻せません。");
  });
  it("公開中のページは、お客様に見られなくなることを伝える", () => {
    expect(deleteConfirmText({ published: true, inNav: false })).toBe("この LP を削除しますか？\n公開中のページも見られなくなります。元に戻せません。");
  });
  it("ナビに出ているページは、ナビから外れることも伝える", () => {
    expect(deleteConfirmText({ published: true, inNav: true })).toBe("この LP を削除しますか？\n公開中のページも見られなくなります。ナビにも出ているページです。ナビからも外れます。\n元に戻せません。");
  });
});
