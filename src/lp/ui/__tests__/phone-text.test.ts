// 電話の文字の出し方(phoneText)。かっこでない補足つきの電話(「TEL 03-1234-5678 平日のみ」)は、番号の塊だけを折れない箱で包む。それ以外の電話は、今までと同じ HTML のまま
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { splitPhone } from "@/lp/core/phone";
import { phoneText } from "@/lp/ui/phone-text";

const html = (v: string) => renderToStaticMarkup(createElement(Fragment, null, phoneText(v)));
const nb = (t: string) => `<span class="whitespace-nowrap">${t}</span>`;

describe("phoneText: かっこでない補足つきの電話(番号の塊を折れない箱にする)", () => {
  const WRAP: [string, string][] = [
    ["03-1234-5678 / 090-1234-5678", `<span>${nb("03-1234-5678")} / ${nb("090-1234-5678")}</span>`],
    ["TEL 03-1234-5678 平日のみ", `<span>TEL ${nb("03-1234-5678")} 平日のみ</span>`],
    ["03-1234-5678 受付 10 時〜", `<span>${nb("03-1234-5678")} 受付 10 時〜</span>`], // 「10」は 2 文字なので包まない
    ["03-1234-5678 10:00〜18:00", `<span>${nb("03-1234-5678")} 10:00〜18:00</span>`],
    ["+81 (0)3-1234-5678 受付 10 時〜", `<span>+81 ${nb("(0)3-1234-5678")} 受付 10 時〜</span>`], // 14 文字の塊。「+81」は 3 文字なので包まない
    ["TEL (0)3-1234-5678 平日のみ", `<span>TEL ${nb("(0)3-1234-5678")} 平日のみ</span>`],
    ["TEL  03-1234-5678\t平日のみ", `<span>TEL  ${nb("03-1234-5678")}\t平日のみ</span>`], // 空白はそのまま
    ["  03-1234-5678 平日のみ", `<span>  ${nb("03-1234-5678")} 平日のみ</span>`],
    ["03-1234-5678 03-9999-9999 平日のみ", `<span>${nb("03-1234-5678")} ${nb("03-9999-9999")} 平日のみ</span>`],
    ["03-1234-5678　平日のみ", `<span>${nb("03-1234-5678")}　平日のみ</span>`], // 全角の空白でも区切る
    ["03-1234-5678 <b>&", `<span>${nb("03-1234-5678")} &lt;b&gt;&amp;</span>`], // 文字は文字のまま(エスケープされる)
  ];
  it.each(WRAP)("包む: %s", (v, want) => {
    expect(html(v)).toBe(want);
  });

  // 番号の塊の長さの境目: 4 文字は包まない・5 文字から包む・14 文字まで包む・15 文字は包まない(幅 320 の情報の表ではみ出さないための上限)
  it("番号の塊は 5〜14 文字だけ", () => {
    expect(html("1234 メモ")).toBe("1234 メモ");
    expect(html("12345 メモ")).toBe(`<span>${nb("12345")} メモ</span>`);
    expect(html("12345678901234 メモ")).toBe(`<span>${nb("12345678901234")} メモ</span>`);
    expect(html("123456789012345 メモ")).toBe("123456789012345 メモ");
    // 15 文字の塊があっても、ほかに 5〜14 文字の塊があれば、そちらだけ包む
    expect(html("123456789012345 12345 メモ")).toBe(`<span>123456789012345 ${nb("12345")} メモ</span>`);
  });

  // 15・16 文字の塊(国際の書き方)は包まない: 今までと同じ HTML(文字のまま)
  it("15 文字・16 文字の塊は、今までと同じ(文字のまま)", () => {
    for (const v of ["+81-3-1234-5678 受付 10 時〜", "+81-90-1234-5678 受付 10 時〜"]) {
      expect(html(v)).toBe(renderToStaticMarkup(createElement(Fragment, null, v)));
      expect(phoneText(v)).toBe(v);
    }
  });

  // ブラウザの試験の 5 つ目の入力は、かっこでない補足の道(splitPhone が null)を通る
  it("「+81 (0)3-1234-5678 受付 10 時〜」と「TEL (0)3-1234-5678 平日のみ」は、splitPhone が null(かっこでない補足の道)", () => {
    expect(splitPhone("+81 (0)3-1234-5678 受付 10 時〜")).toBeNull();
    expect(splitPhone("TEL (0)3-1234-5678 平日のみ")).toBeNull();
  });

  // 番号の塊が無い / 補足(番号ではない字を含む塊)が無い: 今までと同じ(文字のまま)
  const PLAIN = [
    "03-1234-5678",
    "03(1234)5678",
    "+81 (0)3-1234-5678",
    "03-1234-5678 03-9999-9999", // 番号の塊だけ(補足なし)
    "０３−１２３４−５６７８ 受付 10 時から", // 全角
    "03-1234-5678/090-1234-5678", // 空白のない並び(番号ではない字「/」が塊の中にある)
    "03—1234—5678 受付 10 時から", // 変わった横線
    "03―1234―5678",
    "受付 10 時から",
    "",
    "   ",
  ];
  it.each(PLAIN)("文字のまま: %j", (v) => {
    expect(html(v)).toBe(renderToStaticMarkup(createElement(Fragment, null, v)));
    expect(phoneText(v)).toBe(v);
  });

  // かっこの補足(splitPhone が値を返す): 動きは変えない
  it("かっこの補足は、今までどおり(かっこの前に空白が無いときは、空白を 1 つ足す)", () => {
    expect(html("03-1234-5678(受付は午前 10 時から)")).toBe(`<span>${nb("03-1234-5678")} (受付は午前 10 時から)</span>`);
    expect(html("03-1234-5678 （平日のみ）")).toBe(`<span>${nb("03-1234-5678")} （平日のみ）</span>`);
    expect(html("+81 (0)3-1234-5678（受付 10 時〜）")).toBe(`<span>${nb("+81")} ${nb("(0)3-1234-5678")} （受付 10 時〜）</span>`);
  });
});
