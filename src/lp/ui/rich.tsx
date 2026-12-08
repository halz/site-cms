// 文章の中の太字とリンクを描く(core/rich.ts のノードだけを描く。HTML をそのまま出さない)。フックなし。サーバーでもブラウザでも同じ部品で描ける。
// 見た目は lp-rich.css。外部のリンク(http・https)は、新しいタブで開き、読み上げにも伝える。tel・mailto・このサイトの中・ページ内は同じタブ
import type { ReactNode } from "react";
import { pageHrefId, parseRich, type RichNode, resolvePageLinks } from "@/lp/core/rich";

/** リンクの目印(編集画面の欄の中でも、同じクラスで描く) */
export const RICH_STRONG_CLASS = "lp-rich-strong";
export const RICH_LINK_CLASS = "lp-rich-link";
/** 外部のリンクの、読み上げ用の補足(画面には出さない) */
export const RICH_EXTERNAL_NOTE = "（新しいタブで開きます）";

function node(n: RichNode, key: number): ReactNode {
  if (n.t === "text") return n.s;
  if (n.t === "bold") return <strong key={key} className={RICH_STRONG_CLASS}>{n.s}</strong>;
  // 行き先の解決が済んでいない(page: のまま)リンクは、リンクにしない(resolvePageLinks が済ませてから渡す。渡し忘れても、壊れたリンクは出さない)
  if (pageHrefId(n.href) !== null) return n.c.map((c, i) => (c.t === "bold" ? <strong key={i} className={RICH_STRONG_CLASS}>{c.s}</strong> : c.s));
  return (
    <a key={key} href={n.href} className={RICH_LINK_CLASS} {...(n.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      {n.c.map((c, i) => (c.t === "bold" ? <strong key={i} className={RICH_STRONG_CLASS}>{c.s}</strong> : c.s))}
      {n.external && <span className="sr-only">{RICH_EXTERNAL_NOTE}</span>}
    </a>
  );
}

/** 保存値を描く。太字もリンクも無い文章は、値そのままの文字 1 つ(公開 HTML が変わらない)。pageLinks = ページへのリンク(page:<ID>)の行き先(無いページはリンクにしない) */
export function richContent(value: string, pageLinks?: Readonly<Record<number, string>>): ReactNode {
  const nodes = parseRich(resolvePageLinks(value, pageLinks));
  if (nodes.length === 1 && nodes[0].t === "text") return nodes[0].s;
  return nodes.map(node);
}
