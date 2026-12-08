// 欄(contentEditable)の中身(DOM)から、文字とカーソル位置を読み取る処理のテスト。
// ノードの木は、小さな偽のノード(文字・br・div)で作る。形は、実際の Chrome の編集画面で貼り付け・Enter のあとに写したもの。
// 「ブラウザごとの形」は、Playwright の Chromium 1243・Firefox 155・WebKit 26.6(Safari と同じエンジン。製品の Safari そのものではない)で、
// contenteditable="plaintext-only" の欄に、Enter・execCommand("insertText"/"insertLineBreak"/"insertParagraph")・Backspace をして写したもの(2026-12 時点)
import { describe, expect, it } from "vitest";
import { domOffset, domPosition, domText, type TNode } from "../dom-text";
import { fromDom } from "../editable-core";

const t = (data: string): TNode => ({ nodeType: 3, nodeName: "#text", data, childNodes: [] });
const br = (): TNode => ({ nodeType: 1, nodeName: "BR", childNodes: [] });
const el = (name: string, ...kids: Array<TNode | string>): TNode => ({ nodeType: 1, nodeName: name.toUpperCase(), childNodes: kids.map((k) => (typeof k === "string" ? t(k) : k)) });
const root = (...kids: Array<TNode | string>) => el("p", ...kids);
/** 打った文字(補助の改行を除く) */
const typed = (r: TNode) => fromDom(domText(r));

describe("読み取り: 文字・<br>・Enter(\\n の文字)", () => {
  it("文字だけ", () => {
    expect(typed(root("abc"))).toBe("abc");
    expect(typed(root())).toBe("");
  });
  it("末尾の改行 1 つは補助。打った改行は残る", () => {
    expect(typed(root("abc", "\n", "\n"))).toBe("abc\n"); // 末尾で Enter
    expect(typed(root("abc", "\n"))).toBe("abc"); // 消したあとに残る
    expect(typed(root("abc", br()))).toBe("abc");
    expect(typed(root("abc", br(), br()))).toBe("abc\n");
    expect(typed(root("abc", "\n", "\n", "\n"))).toBe("abc\n\n");
    expect(typed(root(br()))).toBe("");
  });
  it("途中の改行・空行はそのまま", () => {
    expect(typed(root("a", "\n", "\n", "b"))).toBe("a\n\nb");
    expect(typed(root("a", br(), br(), "b"))).toBe("a\n\nb");
  });
  it("改行しない空白は空白に、\\r は無いものにする", () => {
    expect(typed(root("a b\r\nc"))).toBe("a b\nc");
  });
  it("文字を包む span などは、そのまま文字として読む", () => {
    expect(typed(root("a", el("span", "b", br(), "c"), "d"))).toBe("ab\ncd");
  });
});

describe("読み取り: 貼り付けで <div> に分かれる形(Chrome)", () => {
  it("末尾に 2 行を貼る: お店の紹介 + (改行)営業時間…(改行)定休日…", () => {
    const r = root("お店の紹介", el("div", "営業時間は10時から"), el("div", "定休日は水曜"));
    expect(typed(r)).toBe("お店の紹介\n営業時間は10時から\n定休日は水曜");
  });
  it("途中に貼る: abc|def に「1行目(改行)2行目」", () => {
    expect(typed(root("abc1行目", el("div", "2行目def")))).toBe("abc1行目\n2行目def");
  });
  it("選択範囲に 3 行を貼る", () => {
    expect(typed(root("ab1", el("div", "2"), el("div", "3ef")))).toBe("ab1\n2\n3ef");
  });
  it("末尾が改行の文を貼る: 空の <div><br></div> は、打った改行 1 つ", () => {
    expect(typed(root("abcdefxyz", el("div", br())))).toBe("abcdefxyz\n");
    expect(typed(root("abcdef", el("div", br())))).toBe("abcdef\n"); // 改行だけを貼る
  });
  it("末尾が改行の文を貼ったあと文字を打つ", () => {
    expect(typed(root("abcdefxyz", el("div", "Q")))).toBe("abcdefxyz\nQ");
  });
  it("末尾に改行 2 つの文を貼る", () => {
    expect(typed(root("abcdefx", el("div", br()), el("div", br())))).toBe("abcdefx\n\n");
  });
  it("空行入りの文を貼る(a + 空行 + b)", () => {
    expect(typed(root("abcdefa", el("div", br()), el("div", "b")))).toBe("abcdefa\n\nb");
  });
  it("貼ったあとの Enter(<div> の中に改行の文字が入る)", () => {
    expect(typed(root("abcdefa", el("div", br()), el("div", "b\n\n")))).toBe("abcdefa\n\nb\n"); // 末尾で Enter = 打った改行 1 つ
    expect(typed(root("abcdef", el("div", "x\n\n")))).toBe("abcdef\nx\n");
  });
  it("先頭が <div> でも、先頭に余分な改行は付かない", () => {
    expect(typed(root(el("div", "a"), el("div", "b")))).toBe("a\nb");
    expect(typed(root(el("div", br())))).toBe("");
    expect(typed(root(el("div", br()), el("div", "c")))).toBe("\nc");
  });
  it("<div> の終わりの <br> は改行にならない。2 つ続けば空行 1 つ", () => {
    expect(typed(root(el("div", "b", br()), el("div", "c")))).toBe("b\nc");
    expect(typed(root(el("div", "b", br(), br()), el("div", "c")))).toBe("b\n\nc");
    expect(typed(root("a", el("div", br()), el("div", "c")))).toBe("a\n\nc");
  });
  it("<br> のあとの <div> は、余分な行を作らない。<div> のあとの文字は次の行", () => {
    expect(typed(root("a", br(), el("div", "b")))).toBe("a\nb");
    expect(typed(root(el("div", "a"), "c"))).toBe("a\nc");
    expect(typed(root(el("div", "a"), br()))).toBe("a\n"); // <div> のあとの <br> だけの行は、空行(見た目も 2 行)
  });
  it("<p> など、ほかのブロックも同じ", () => {
    expect(typed(root("a", el("p", "b"), el("p", "c")))).toBe("a\nb\nc");
  });
});

describe("カーソル位置: 実際の Chrome が貼り付け後に置いた位置", () => {
  it("途中に貼ったあと: 貼った文字の直後(文字 \"2行目def\" の 3)", () => {
    const tail = t("2行目def");
    const r = root("abc1行目", el("div", tail));
    expect(domOffset(r, tail, 3)).toBe(10); // abc1行目 (6) + 改行 (1) + 2行目 (3)
  });
  it("末尾が改行の文を貼ったあと: 空の <div> の先頭 = 打った文字の末尾", () => {
    const empty = el("div", br());
    const r = root("abcdefxyz", empty);
    expect(domOffset(r, empty, 0)).toBe(10);
    expect(typed(r).length).toBe(10);
  });
  it("空行入りの文を貼ったあと", () => {
    const b = t("b");
    const r = root("abcdefa", el("div", br()), el("div", b));
    expect(domOffset(r, b, 1)).toBe(10); // abcdefa (7) + 改行 2 + b
  });
  it("選択範囲に貼ったあと", () => {
    const tail = t("3ef");
    const r = root("ab1", el("div", "2"), el("div", tail));
    expect(domOffset(r, tail, 1)).toBe(7); // ab1 \n 2 \n 3
  });
  it("貼ったあとの Enter: 打った文字の末尾(補助の前)", () => {
    const x = t("x\n\n");
    const r = root("abcdef", el("div", x));
    expect(domOffset(r, x, 2)).toBe(9);
    expect(typed(r).length).toBe(9);
  });
  it("要素の境界(親の何番目か)", () => {
    const r = root("ab", br(), "cd");
    expect(domOffset(r, r, 0)).toBe(0);
    expect(domOffset(r, r, 1)).toBe(2);
    expect(domOffset(r, r, 2)).toBe(3);
    expect(domOffset(r, r, 3)).toBe(5);
  });
});

describe("カーソルを置く位置(n 文字目)を求め、そこから数え直すと n に戻る", () => {
  const shapes: Record<string, TNode> = {
    文字だけ: root("abc"),
    "Enter(補助つき)": root("abc", "\n", "\n"),
    "<br> つき": root("ab", br(), "cd", br()),
    "末尾に 2 行を貼る": root("お店の紹介", el("div", "営業時間は10時から"), el("div", "定休日は水曜")),
    "途中に貼る": root("abc1行目", el("div", "2行目def")),
    "末尾が改行の文": root("abcdefxyz", el("div", br())),
    空行入り: root("abcdefa", el("div", br()), el("div", "b")),
    "貼ったあとの Enter": root("abcdefa", el("div", br()), el("div", "b\n\n")),
    "選択範囲に貼る": root("ab1", el("div", "2"), el("div", "3ef")),
  };
  for (const [name, r] of Object.entries(shapes)) {
    it(name, () => {
      const len = domText(r).length;
      for (let n = 0; n <= len; n++) {
        const p = domPosition(r, n);
        expect(domOffset(r, p.node, p.offset), `n=${n}`).toBe(n);
      }
    });
  }
  it("文字数を超えるときは末尾", () => {
    const r = root("abc");
    const p = domPosition(r, 99);
    expect(domOffset(r, p.node, p.offset)).toBe(3);
  });
  it("文字の中の位置を優先する(テキストノードの中に置く)", () => {
    const r = root("abc", el("div", "def"));
    expect(domPosition(r, 2).node.nodeType).toBe(3);
    expect(domPosition(r, 5).node.nodeType).toBe(3);
  });
});

// 形は、ブラウザの版で変わりうる。写した形が変わっても、読み取りの結果(打った文字)が変わらないことを固定する
describe("ブラウザごとの形(欄の中身 → 打った文字)", () => {
  type Case = { name: string; tree: TNode; typed: string; raw: string };
  const cases: Record<"Chromium" | "Firefox" | "WebKit", Case[]> = {
    Chromium: [
      { name: "ab + Enter + cd", tree: root("ab\ncd"), typed: "ab\ncd", raw: "ab\ncd" },
      { name: "ab + Enter(末尾): 補助の改行が 1 つ付く", tree: root("ab\n\n"), typed: "ab\n", raw: "ab\n\n" },
      { name: "insertText '1\\n2\\n\\n4'", tree: root("1", el("div", "2"), el("div", br()), el("div", "4")), typed: "1\n2\n\n4", raw: "1\n2\n\n4" },
      { name: "abc|def に insertText '1\\n2'", tree: root("abc1", el("div", "2def")), typed: "abc1\n2def", raw: "abc1\n2def" },
      { name: "insertText 'x\\n'(末尾が改行)", tree: root("x", el("div", br())), typed: "x\n", raw: "x\n\n" },
      { name: "insertParagraph", tree: root("a", el("div", "b")), typed: "a\nb", raw: "a\nb" },
      { name: "改行を Backspace で消したあとの末尾の <br>(補助)", tree: root("ab", br()), typed: "ab", raw: "ab\n" },
    ],
    Firefox: [
      { name: "ab + Enter + cd", tree: root("ab\ncd"), typed: "ab\ncd", raw: "ab\ncd" },
      { name: "ab + Enter(末尾): 改行の文字 + 補助の <br>", tree: root("ab\n", br()), typed: "ab\n", raw: "ab\n\n" },
      { name: "ab + Enter + Enter + c", tree: root("ab\n\nc"), typed: "ab\n\nc", raw: "ab\n\nc" },
      { name: "insertText '1\\n2\\n\\n4': <div> に分けず、改行の文字のまま", tree: root("1\n2\n\n4"), typed: "1\n2\n\n4", raw: "1\n2\n\n4" },
      { name: "insertText 'x\\n'(末尾が改行)", tree: root("x\n", br()), typed: "x\n", raw: "x\n\n" },
      { name: "insertParagraph: 先頭の文字も <div> に入る", tree: root(el("div", "a"), el("div", "b")), typed: "a\nb", raw: "a\nb" },
      { name: "Backspace で改行を消したあと: <br> は残らない", tree: root("ab"), typed: "ab", raw: "ab" },
    ],
    WebKit: [
      { name: "ab + Enter + cd", tree: root("ab\ncd"), typed: "ab\ncd", raw: "ab\ncd" },
      { name: "ab + Enter(末尾): 補助の改行が 1 つ付く", tree: root("ab\n\n"), typed: "ab\n", raw: "ab\n\n" },
      { name: "insertText '1\\n2\\n\\n4'", tree: root("1", el("div", "2"), el("div", br()), el("div", "4")), typed: "1\n2\n\n4", raw: "1\n2\n\n4" },
      { name: "abc|def に insertText '1\\n2'", tree: root("abc1", el("div", "2def")), typed: "abc1\n2def", raw: "abc1\n2def" },
      { name: "insertText 'x\\n'(末尾が改行)", tree: root("x", el("div", br())), typed: "x\n", raw: "x\n\n" },
      { name: "insertParagraph", tree: root("a", el("div", "b")), typed: "a\nb", raw: "a\nb" },
      { name: "改行を Backspace で消したあとの末尾の <br>(補助)", tree: root("ab", br()), typed: "ab", raw: "ab\n" },
    ],
  };
  for (const [browser, list] of Object.entries(cases))
    for (const c of list)
      it(`${browser}: ${c.name}`, () => {
        expect(domText(c.tree)).toBe(c.raw);
        expect(typed(c.tree)).toBe(c.typed);
      });
});
