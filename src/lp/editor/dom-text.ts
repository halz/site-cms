// 欄(contentEditable)の中身(DOM)から、文字とカーソル位置を読み取る。DOM に触らない純粋な関数(ノードの木を受け取る)なので、テストで Chrome が作る形を再現できる。
//
// 欄の中身は、入力の仕方で形が変わる:
//   文字だけ / 文字と <br> / Enter が "\n" の文字になる形 / 貼り付けで <div> に分かれる形("文字<div>文字</div><div><br></div>")など。
// どの形でも、見た目どおりの行を同じ「文字」として読む:
//   - 改行("\n" の文字・<br>)は行の終わり。
//   - <div>・<p> などのブロックは、前に文字があれば、その前で行が変わる。ブロックのあとに続く文字も、次の行から。
//   - 空行は <div><br></div> の形でも、"\n" や <br> が並ぶ形でも、同じ 1 行として数える。
//
// 受け入れる形(src/lp/editor/__tests__/dom-text.test.ts の「ブラウザごとの形」で固定している。Chromium・Firefox・WebKit で実際に写した形):
//   Chromium・WebKit(Safari): Enter = "\n" の文字。execCommand("insertText") で複数行を入れると、2 行目からが <div>("1<div>2</div><div><br></div><div>4</div>")。
//                             文字のあとの空行は <div><br></div>。消したあとに残る補助は末尾の <br>。末尾の Enter は、補助の "\n" がもう 1 つ付く("ab\n\n")。
//   Firefox:                  複数行を入れても <div> に分けず、"\n" の文字のまま。末尾の補助は "\n" の文字のあとの <br>("ab\n<br>")。
//                             insertParagraph だけは、先頭の行も <div> に入る("<div>a</div><div>b</div>")。
//   どれも同じ「文字」として読む(上の規則)。この外の形(<span> や <b> など書式の要素)は、中の文字だけを読む。
//   Safari の製品版・日本語入力(IME)の途中の形は、実機で確かめていない(WebKit は Safari と同じエンジンだが、製品そのものではない)。
// 返す文字の末尾の改行は、ブラウザが付ける補助を含むことがある(取り除くのは editable-core の fromDom)。

/** 読み取りに使う、ノードの最小の形(本物の DOM の Node も、テストの偽のノードも、これに合う) */
export type TNode = { nodeType: number; nodeName: string; data?: string; childNodes: ArrayLike<TNode> };

const TEXT = 3;
const ELEMENT = 1;
/** 行が変わるブロック */
const BLOCK = new Set(["DIV", "P", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "UL", "OL", "BLOCKQUOTE", "PRE", "SECTION", "ARTICLE", "HEADER", "FOOTER", "TABLE", "TR"]);

/** ブラウザが入れる「改行しない空白」はふつうの空白、\r は無いものとして扱う */
export const normText = (s: string) => s.replace(/ /g, " ").replace(/\r/g, "");

type Point = { node: TNode; offset: number };

/** 欄の中を先頭から読む。target があれば、その位置(node, offset)までの文字数を at に返す。onMark があれば、文字数ごとの位置を知らせる */
function walk(root: TNode, target?: Point, onMark?: (count: number, p: Point) => void) {
  let out = "";
  let line = false; // いまの行に文字があるか(最後の改行のあとに文字が続いているか)
  let pending = false; // ブロックが終わったあと。続く内容は次の行から
  let at = -1;
  const flush = () => {
    if (pending) {
      out += "\n";
      pending = false;
      line = false;
    }
  };
  const visit = (node: TNode, isRoot: boolean) => {
    if (node.nodeType === TEXT) {
      const raw = node.data ?? "";
      const d = normText(raw);
      if (d) flush();
      if (target && target.node === node) at = out.length + normText(raw.slice(0, target.offset)).length;
      if (onMark && d) for (let i = 0; i <= raw.length; i++) onMark(out.length + normText(raw.slice(0, i)).length, { node, offset: i });
      if (d) {
        out += d;
        const lastNl = d.lastIndexOf("\n");
        line = d.length - 1 > lastNl; // 最後の改行のあとに文字が続くか
      }
      return;
    }
    if (node.nodeType !== ELEMENT) return;
    if (node.nodeName === "BR") {
      flush();
      out += "\n";
      line = false;
      return;
    }
    const block = !isRoot && BLOCK.has(node.nodeName);
    if (block && (pending || line)) {
      out += "\n";
      pending = false;
      line = false;
    }
    const kids = node.childNodes;
    for (let i = 0; i < kids.length; i++) {
      if (target && target.node === node && target.offset === i) at = out.length;
      onMark?.(out.length, { node, offset: i });
      visit(kids[i], false);
    }
    if (target && target.node === node && target.offset === kids.length) at = out.length;
    onMark?.(out.length, { node, offset: kids.length });
    if (block) pending = line;
  };
  visit(root, true);
  return { text: out, at };
}

/** 欄の中の文字(改行は \n)。末尾に、ブラウザが付けた補助の改行を含むことがある */
export function domText(root: TNode): string {
  return walk(root).text;
}

/** 欄の先頭から (node, offset) の位置までの文字数 */
export function domOffset(root: TNode, node: TNode, offset: number): number {
  const r = walk(root, { node, offset });
  return r.at < 0 ? r.text.length : r.at;
}

/** 欄の先頭から n 文字目の位置(カーソルを置く場所)。n が文字数を超えるときは末尾 */
export function domPosition(root: TNode, n: number): Point {
  const marks = new Map<number, Point>();
  let last: Point = { node: root, offset: 0 };
  walk(root, undefined, (count, p) => {
    const cur = marks.get(count);
    // 同じ位置が複数あるときは、最初のものを使う。ただし、文字の中の位置(テキストノード)があれば、そちらを優先する
    if (!cur || (cur.node.nodeType !== TEXT && p.node.nodeType === TEXT)) marks.set(count, p);
    last = p;
  });
  return marks.get(n) ?? last;
}
