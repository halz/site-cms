import { describe, expect, it } from "vitest";
import { deleteConfirmText } from "../page-delete";

describe("deleteConfirmText(削除の前の確認の文。一覧・詳細・編集画面で同じ。文ごとに改行)", () => {
  it("1 行目にページの名前を出し、いつも最後は「元に戻せません」", () => {
    expect(deleteConfirmText({ title: "メニュー・料金", published: false, inNav: false })).toBe("「メニュー・料金」を削除しますか？\n元に戻せません。");
  });
  it("名前が空(空白だけ)のときは「このページを削除しますか？」", () => {
    expect(deleteConfirmText({ title: "", published: false, inNav: false })).toBe("このページを削除しますか？\n元に戻せません。");
    expect(deleteConfirmText({ title: " 　 ", published: false, inNav: false })).toBe("このページを削除しますか？\n元に戻せません。");
  });
  it("公開中のページは、お客様に見られなくなることを伝える(別の行)", () => {
    expect(deleteConfirmText({ title: "お知らせ", published: true, inNav: false })).toBe("「お知らせ」を削除しますか？\n公開中のページも見られなくなります。\n元に戻せません。");
  });
  it("ナビに出ているページは、ナビから外れることも伝える(別の行)", () => {
    expect(deleteConfirmText({ title: "お知らせ", published: true, inNav: true })).toBe(
      "「お知らせ」を削除しますか？\n公開中のページも見られなくなります。\nナビにも出ているページです。ナビからも外れます。\n元に戻せません。",
    );
  });
  it("「LP」とは呼ばない", () => {
    for (const [published, inNav] of [[false, false], [true, false], [true, true]] as const) {
      expect(deleteConfirmText({ title: "", published, inNav })).not.toContain("LP");
    }
  });
});
