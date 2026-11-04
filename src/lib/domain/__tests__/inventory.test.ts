import { describe, expect, it } from "vitest";
import { decodeCsvBytes, isLineFriendExport, looksGarbled, mapCustomerRows, mapItemRows, mapSupplierRows, normalizeImportedPhone, parseCsv, toCsv } from "../csv-import";
import { isLowStock, margin, matchItem, menuCost, slipTotal, stocktakeVariance, stockValue } from "../inventory";

describe("menu cost", () => {
  it("内容量があれば g/ml 単位で按分する", () => {
    const color = { cost: 1600, contentAmount: 80 };
    const oxy = { cost: 2000, contentAmount: 1000 };
    expect(menuCost([{ item: color, amount: 40 }, { item: oxy, amount: 40 }])).toBe(880);
  });
  it("内容量がなければ在庫単位の数量 × 単価", () => {
    expect(menuCost([{ item: { cost: 30, contentAmount: null }, amount: 2 }])).toBe(60);
  });
  it("粗利と原価率", () => {
    expect(margin(8000, 880)).toEqual({ profit: 7120, costRate: 11 });
    expect(margin(0, 100).costRate).toBeNull();
  });
});

describe("stock", () => {
  it("在庫金額・発注点", () => {
    expect(stockValue({ stock: 2.5, cost: 1000 })).toBe(2500);
    expect(stockValue({ stock: -1, cost: 1000 })).toBe(0);
    expect(isLowStock({ stock: 2, reorderPoint: 2 })).toBe(true);
    expect(isLowStock({ stock: 0, reorderPoint: 0 })).toBe(false);
  });
  it("棚卸し差異", () => {
    const v = stocktakeVariance([
      { expected: 5, counted: 4, cost: 1000 },
      { expected: 2, counted: 2, cost: 500 },
      { expected: 0, counted: 1.5, cost: 200 },
    ]);
    expect(v).toEqual({ counted: 3, diffItems: 2, diffValue: -700 });
  });
  it("伝票合計", () => {
    expect(slipTotal([{ quantity: 3, unitCost: 1200 }, { quantity: 0.5, unitCost: 999 }])).toBe(4100);
  });
  it("品名の照合", () => {
    const items = [{ name: "アディクシー 8 グレー" }, { name: "オキシ 6%" }];
    expect(matchItem("アディクシー８グレー", items)?.name).toBe("アディクシー 8 グレー");
    expect(matchItem("ｵｷｼ 6% 1000ml", items)?.name).toBe("オキシ 6%");
    expect(matchItem("シャンプー", items)).toBeNull();
  });
});

describe("csv import", () => {
  it("引用符・改行・BOM", () => {
    expect(parseCsv('﻿a,b\r\n"x,1","he said ""hi""\nok"\r\n\r\n')).toEqual([
      ["a", "b"],
      ["x,1", 'he said "hi"\nok'],
    ]);
    expect(parseCsv(toCsv([["a,b", 1]]))).toEqual([["a,b", "1"]]);
  });
  it("Shift_JIS も読める", () => {
    const sjis = new Uint8Array([0x95, 0x69, 0x96, 0xbc]); // 品名
    expect(decodeCsvBytes(sjis.buffer)).toBe("品名");
  });
  it("品目の行を検証する", () => {
    const r = mapItemRows(
      parseCsv("品名,種別,JAN,仕入単価,内容量,内容量単位,在庫数\nカラー剤,施術材料,4901234567894,\"1,600\",80,g,3\nタオル,備品,,30,,,\n,店販品,,,,,\n謎,不明,,,,,"),
    );
    expect(r.rows.map((x) => x.value.name)).toEqual(["カラー剤", "タオル"]);
    expect(r.rows[0].value).toMatchObject({ kind: "material", barcode: "4901234567894", cost: 1600, contentAmount: 80, stock: 3 });
    expect(r.rows[1].value).toMatchObject({ kind: "supply", unit: "個", stock: null });
    expect(r.errors.map((e) => e.line)).toEqual([4, 5]);
  });
  it("見出しがなければエラー", () => {
    expect(mapItemRows(parseCsv("a,b\n1,2")).errors[0].line).toBe(1);
  });
  it("仕入先の行", () => {
    const r = mapSupplierRows(parseCsv("仕入先名,電話,メール\nABC商事,03-0000-0000,a@example.com"));
    expect(r.rows[0].value).toMatchObject({ name: "ABC商事", phone: "03-0000-0000", contactName: null });
  });
});

describe("mapCustomerRows", () => {
  it("見出しで対応付け、誕生日・電話の表記を揃える", () => {
    const { rows, errors } = mapCustomerRows(
      parseCsv("氏名,フリガナ,携帯,メールアドレス,生年月日,きっかけ,備考\n山田 花子,ヤマダ ハナコ,０９０-1111-2222,hana@example.com,1990/1/2,紹介,猫アレルギー\n"),
    );
    expect(errors).toEqual([]);
    expect(rows[0].value).toEqual({
      name: "山田 花子",
      kana: "ヤマダ ハナコ",
      phone: "090-1111-2222",
      email: "hana@example.com",
      birthday: "1990-01-02",
      source: "紹介",
      notes: "猫アレルギー",
      lineUserId: null,
      lineName: null,
    });
  });
  it("名前なし・誕生日の形式違いはエラー行、空欄は null", () => {
    const { rows, errors } = mapCustomerRows(parseCsv("お名前,誕生日\n,1990-01-02\n佐藤,不明\n鈴木,19850315\n田中,\n"));
    expect(errors.map((e) => e.line)).toEqual([2, 3]);
    expect(rows.map((r) => [r.value.name, r.value.birthday])).toEqual([
      ["鈴木", "1985-03-15"],
      ["田中", null],
    ]);
  });
});

describe("LINE 公式アカウントの友だち情報の書き出し", () => {
  const id = (n: string) => `U${n.repeat(32).slice(0, 32)}`;
  const csv = [
    "ID,,友だち情報_d_1,友だち情報_d_2,友だち情報_d_4,友だち情報_311555",
    "ユーザーID,LINE表示名,システム表示名,携帯電話,生年月日,友だち情報_フリガナ",
    `${id("a")},∞aya∞,尾崎絢,,,`,
    `${id("b")},ヘアラボ松田,,,,`,
    `${id("c")},桃花,濱口桃花,8084516766,1997/5/6,ハマグチモモカ`,
    `Uxyz,えりんこ,前久保　恵理,9090954865,1984/3/4,マエクボ　エリ`,
  ].join("\n");
  it("2 段の見出しを読み、ユーザーID・LINE 表示名・0 落ちの電話を取り込む", () => {
    const parsed = parseCsv(csv);
    expect(isLineFriendExport(parsed)).toBe(true);
    const { rows, errors } = mapCustomerRows(parsed);
    expect(rows.map((r) => [r.line, r.value.name, r.value.lineName, r.value.lineUserId, r.value.phone, r.value.birthday, r.value.kana])).toEqual([
      [3, "尾崎絢", "∞aya∞", id("a"), null, null, null],
      [4, "ヘアラボ松田", "ヘアラボ松田", id("b"), null, null, null],
      [5, "濱口桃花", "桃花", id("c"), "08084516766", "1997-05-06", "ハマグチモモカ"],
    ]);
    // 形式の違うユーザーID はエラー行
    expect(errors).toEqual([{ line: 6, message: "LINE のユーザーID の形式が正しくありません" }]);
  });
  it("ふつうの顧客 CSV は LINE 形式と判定しない", () => {
    expect(isLineFriendExport(parseCsv("お名前,電話\n山田,090\n"))).toBe(false);
  });
  it("Excel で消えた携帯番号の先頭 0 を付け直す(固定電話や正しい番号はそのまま)", () => {
    expect(normalizeImportedPhone("9030345641")).toBe("09030345641");
    expect(normalizeImportedPhone("090-3034-5641")).toBe("090-3034-5641");
    expect(normalizeImportedPhone("0312345678")).toBe("0312345678");
    expect(normalizeImportedPhone("312345678")).toBe("312345678");
    expect(normalizeImportedPhone("")).toBeNull();
  });
});

describe("文字化けの判定と UTF-16", () => {
  it("? や読めない文字を含むと化けとみなす", () => {
    expect(looksGarbled("?ya")).toBe(true);
    expect(looksGarbled("さき？")).toBe(true);
    expect(looksGarbled("a\uFFFDb")).toBe(true);
    expect(looksGarbled("∞aya∞")).toBe(false);
    expect(looksGarbled(null)).toBe(false);
  });
  it("BOM 付き UTF-16LE の CSV を読む", () => {
    const text = "お名前,電話\n山田,090\n";
    const u16 = new Uint8Array(2 + text.length * 2);
    u16[0] = 0xff;
    u16[1] = 0xfe;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      u16[2 + i * 2] = c & 0xff;
      u16[3 + i * 2] = c >> 8;
    }
    expect(decodeCsvBytes(u16.buffer).replace(/^\uFEFF/, "")).toBe(text);
  });
});
