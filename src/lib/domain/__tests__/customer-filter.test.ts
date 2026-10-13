import { describe, expect, it } from "vitest";
import { filterCustomers, parseCustomerFilter } from "../customer-filter";

const today = "2026-10-05";
const rows = [
  { id: 1, lastVisitDate: "2026-09-20", nextDate: "2026-10-10", birthday: "1990-10-02" }, // 15日前・予約あり・10月生まれ
  { id: 2, lastVisitDate: "2026-07-01", nextDate: null, birthday: null }, // 96日前
  { id: 3, lastVisitDate: null, nextDate: "2026-10-06", birthday: "1988-03-01" }, // 未来店
];
const ids = (f: Parameters<typeof filterCustomers>[1]) => filterCustomers(rows, f, today).map((r) => r.id);

describe("filterCustomers", () => {
  it("最終来店", () => {
    expect(ids({ last: "recent" })).toEqual([1]);
    expect(ids({ last: "lapsed" })).toEqual([2]);
    expect(ids({ last: "none" })).toEqual([3]);
  });
  it("次回予約・誕生月・組み合わせ", () => {
    expect(ids({ next: "yes" })).toEqual([1, 3]);
    expect(ids({ next: "no" })).toEqual([2]);
    expect(ids({ birthday: true })).toEqual([1]);
    expect(ids({ next: "yes", last: "none" })).toEqual([3]);
    expect(ids({})).toEqual([1, 2, 3]);
  });
  it("クエリの解釈(不正値は無視)", () => {
    expect(parseCustomerFilter({ last: "recent", next: "x", birthday: "1" })).toEqual({ last: "recent", next: undefined, birthday: true, line: false });
  });
});
