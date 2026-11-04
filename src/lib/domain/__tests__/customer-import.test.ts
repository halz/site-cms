import { describe, expect, it } from "vitest";
import { CustomerIndex, matchImportRow, nameFromProfile } from "../customer-import";

const L = (n: string) => `U${n.repeat(32).slice(0, 32)}`;
const existing = [
  { id: 1, name: "濱口 桃花", phone: "080-8451-6766", lineUserId: null },
  { id: 2, name: "森田 宜和", phone: null, lineUserId: L("f") },
  { id: 3, name: "尾崎絢", phone: null, lineUserId: null },
  { id: 4, name: "佐藤", phone: null, lineUserId: null },
  { id: 5, name: "佐藤", phone: null, lineUserId: null },
];

describe("matchImportRow", () => {
  const idx = () => new CustomerIndex(existing.map((c) => ({ ...c })));
  it("同じユーザーID の顧客がいればその人(連携済み)", () => {
    expect(matchImportRow({ name: "別名", phone: null, lineUserId: L("f") }, idx())).toMatchObject({ hit: { id: 2 }, link: "already" });
  });
  it("電話番号が一致した未連携の顧客に LINE を付ける(ハイフンの有無は問わない)", () => {
    expect(matchImportRow({ name: "濱口桃花", phone: "08084516766", lineUserId: L("c") }, idx())).toMatchObject({ hit: { id: 1 }, link: "link" });
  });
  it("名前は同名 1 人で未連携のときだけ照合する", () => {
    expect(matchImportRow({ name: "尾崎絢", phone: null, lineUserId: L("a") }, idx())).toMatchObject({ hit: { id: 3 }, link: "link" });
    expect(matchImportRow({ name: "佐藤", phone: null, lineUserId: L("b") }, idx())).toMatchObject({ hit: undefined, link: "link" });
    expect(matchImportRow({ name: "森田 宜和", phone: null, lineUserId: L("d") }, idx())).toMatchObject({ hit: undefined, link: "link" });
  });
  it("電話で一致した顧客が別の LINE と連携済みなら上書きしない", () => {
    const i = new CustomerIndex([{ id: 9, name: "A", phone: "090-1111-2222", lineUserId: L("e") }]);
    expect(matchImportRow({ name: "A", phone: "09011112222", lineUserId: L("9") }, i)).toMatchObject({ hit: { id: 9 }, link: "conflict" });
  });
  it("LINE の列が無い行は従来どおり(電話 → 同名 1 人)", () => {
    expect(matchImportRow({ name: "森田 宜和", phone: null, lineUserId: null }, idx())).toMatchObject({ hit: { id: 2 }, link: "none" });
  });
  it("取り込み中に作った顧客は後の行から見つかる", () => {
    const i = idx();
    i.add({ id: 10, name: "新規", phone: null, lineUserId: L("7") });
    expect(matchImportRow({ name: "x", phone: null, lineUserId: L("7") }, i)).toMatchObject({ hit: { id: 10 }, link: "already" });
  });
});

describe("nameFromProfile", () => {
  it("LINE の表示名から作った名前は、正しい表示名に置き換える", () => {
    expect(nameFromProfile("?ya", "?ya", "😊aya")).toBe("😊aya");
  });
  it("化けた名前は置き換え、お店が付けた正しい名前はそのまま", () => {
    expect(nameFromProfile("尾崎?", "別名", "あや")).toBe("あや");
    expect(nameFromProfile("尾崎絢", "?ya", "😊aya")).toBe("尾崎絢");
  });
  it("表示名が取れなければ変えない", () => {
    expect(nameFromProfile("?ya", "?ya", null)).toBe("?ya");
    expect(nameFromProfile("?ya", "?ya", "  ")).toBe("?ya");
  });
});
