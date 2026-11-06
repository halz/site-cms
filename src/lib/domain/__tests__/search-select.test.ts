import { describe, expect, it } from "vitest";
import { searchOptions } from "@/components/search-select";

const opts = [
  { id: 1, label: "モイスト シャンプー 300ml", group: "ヘアケア", code: "4901234567890", keywords: "SH-01" },
  { id: 2, label: "モイスト トリートメント", group: "ヘアケア", code: "4901234567891" },
  { id: 3, label: "スタイリングオイル", group: "スタイリング", code: null },
];

describe("インクリメンタル検索", () => {
  it("名前・カテゴリ・品番・JAN で絞り込む", () => {
    expect(searchOptions(opts, "").length).toBe(3);
    expect(searchOptions(opts, "シャン").map((o) => o.id)).toEqual([1]);
    expect(searchOptions(opts, "ｼｬﾝﾌﾟｰ").map((o) => o.id)).toEqual([1]); // 半角カナ
    expect(searchOptions(opts, "モイスト").map((o) => o.id)).toEqual([1, 2]);
    expect(searchOptions(opts, "スタイリング").map((o) => o.id)).toEqual([3]);
    expect(searchOptions(opts, "sh-01").map((o) => o.id)).toEqual([1]);
    expect(searchOptions(opts, "4901234567891").map((o) => o.id)).toEqual([2]);
  });
  it("JAN が完全一致したものを先頭に", () => {
    expect(searchOptions(opts, "490123456789").map((o) => o.id)).toEqual([1, 2]);
    expect(searchOptions(opts, "4901234567891")[0].id).toBe(2);
  });
});
