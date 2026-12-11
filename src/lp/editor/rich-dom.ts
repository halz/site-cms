// 太字・リンクを、画面上の欄(フォーカスが無いとき)の中に描く。core/rich.ts のノードから DOM を作る(HTML 文字列は使わない)。
// 見た目は公開ページと同じクラス(lp-rich-strong / lp-rich-link。lp-rich.css)。編集画面ではリンクを押しても移動しない(canvas.tsx の onClickCapture)
import { pageHrefId, parseRich, resolvePageLinks, richChars } from "@/lp/core/rich";

/** 消えたページへのリンクを resolvePageLinks に残させるための仮の行き先(このサイトの中の道の形。画面の外には出ない。見分けるだけで、リンクは作らない) */
const DEAD_HREF = "/lp-dead-page-link";

/** 欄の中身を、保存値の見た目どおり(太字・リンクつき)に描き直す。pageLinks = このサイトのページへのリンク(page:<ID>)の行き先(無いページは文字だけ) */
export function renderRichDom(el: HTMLElement, value: string, pageLinks?: Readonly<Record<number, string>>): void {
  el.textContent = "";
  for (const n of parseRich(resolvePageLinks(value, pageLinks && withDead(value, pageLinks)))) {
    if (n.t === "text") el.append(document.createTextNode(n.s));
    else if (n.t === "bold") el.append(strong(n.s));
    else if (n.href === DEAD_HREF) {
      // P8 の前の修正 F13: 消えたページへのリンクは、文字は変えず、波線の下線と ⚠ で見分ける(公開ページは文字だけのまま。見た目は lp-rich.css)
      const d = document.createElement("span");
      d.className = "lp-rich-dead";
      d.setAttribute("title", "リンク先のページが消えています");
      for (const c of n.c) d.append(c.t === "bold" ? strong(c.s) : document.createTextNode(c.s));
      el.append(d);
    } else if (pageHrefId(n.href) !== null) for (const c of n.c) el.append(c.t === "bold" ? strong(c.s) : document.createTextNode(c.s));
    else {
      const a = document.createElement("a");
      a.className = "lp-rich-link";
      a.setAttribute("href", n.href);
      // 外部のリンクは、公開ページと同じく新しいタブ。編集画面では押しても移動しないので、属性だけ合わせる
      if (n.external) {
        a.setAttribute("target", "_blank");
        a.setAttribute("rel", "noopener noreferrer");
      }
      for (const c of n.c) a.append(c.t === "bold" ? strong(c.s) : document.createTextNode(c.s));
      el.append(a);
    }
  }
}

/** 行き先の表に、無いページ(消えた・未公開)の ID を仮の行き先(DEAD_HREF)で足す */
function withDead(value: string, links: Readonly<Record<number, string>>): Record<number, string> {
  const out: Record<number, string> = { ...links };
  for (const c of richChars(value).chars) {
    const id = c.href === null ? null : pageHrefId(c.href);
    if (id !== null && !Object.hasOwn(links, id)) out[id] = DEAD_HREF;
  }
  return out;
}

function strong(s: string): HTMLElement {
  const b = document.createElement("strong");
  b.className = "lp-rich-strong";
  b.textContent = s;
  return b;
}

/** 画面の点(x, y)にある文字の位置。無ければ null(Chrome・Safari は caretRangeFromPoint、Firefox は caretPositionFromPoint) */
export function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  const d = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  if (d.caretPositionFromPoint) {
    const p = d.caretPositionFromPoint(x, y);
    return p ? { node: p.offsetNode, offset: p.offset } : null;
  }
  const r = d.caretRangeFromPoint?.(x, y);
  return r ? { node: r.startContainer, offset: r.startOffset } : null;
}
