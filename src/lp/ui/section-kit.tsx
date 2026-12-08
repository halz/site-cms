// LP のセクションの表示で共通に使う部品(文字の描き方・ボタン・写真の枠・地図・一覧の小物・フッター)。
// フックは使わない(サーバーでもブラウザでも描ける)。種類ごとの表示は src/lp/sections/<パック>/<種類>/view.tsx。
// 色は LpView が渡す CSS 変数(--lp-*)、幅の切り替えはコンテナクエリ(@3xl: = 枠の幅 768px 以上)。
// パララックス(lp-parallax.css)の目印: data-lp-bg-photo(メインビジュアルの背景の写真)・data-lp-bg-scrim(写真の上の、文字を読みやすくする幕)・data-lp-split-text / data-lp-split-photo(左右分割の左右)。
// 動き(lp-motion.css)の目印: data-lpm-hero(順に出す文字)・data-lpm-settle(落ち着く写真)・data-lpm-line(引かれる線)・
// data-lpm-stagger(ul・ol 以外の一覧)・data-lpm-row(横に流す一覧)・data-lp-btn(ボタン)。セクションの中身と ul・ol の一覧には目印なしで動きが付く
import type { ReactNode } from "react";
import { type LpButton, type LpLinkData, type LpSectionData, type LpSectionOf, type LpSectionType, type LpSources, resolveButton } from "@/lp/core/doc";
import { richContent } from "./rich";

/**
 * 文章 1 か所の描き方。公開ページではただの文字、編集画面ではその場で打ち替えられる欄に差し替える。
 * path = セクションの props の中の場所(例: "title", "button.label")
 * rich = 太字とリンクを使える欄(def.ts の rich。LpSectionView が決めて渡す。表示側の view.tsx は気にしなくてよい)
 */
export type LpTextRender = (t: { sectionId: string; path: string; value: string; as: "h1" | "h2" | "p" | "span"; className?: string; rich?: boolean }) => ReactNode;

/** 公開ページ用: 空の文章は出さない。改行はそのまま改行にする。rich の欄は、太字・リンクの記号を描く(記号が無い文章は、値そのままで HTML が変わらない) */
export const plainText: LpTextRender = ({ value, as: As, className = "", rich }) =>
  value.trim() ? <As className={`whitespace-pre-line ${className}`}>{rich ? richContent(value) : value}</As> : null;

/** plainText の、このサイトのページへのリンク(page:<ID>)を URL に直して描くもの(pageLinks = LpSiteView.pageLinks)。page: を使っていない文章は、plainText と同じ出力 */
export function plainTextWith(pageLinks: Readonly<Record<number, string>>): LpTextRender {
  const render: LpTextRender = ({ value, as: As, className = "", rich }) => (value.trim() ? <As className={`whitespace-pre-line ${className}`}>{rich ? richContent(value, pageLinks) : value}</As> : null);
  return render;
}

/** editing = 編集画面で描く(空のボタン・表示されないボタン・未設定の写真も、場所が分かるように出す) */
export type SectionProps<T extends LpSectionType> = { section: LpSectionOf<T>; data: LpSectionData<T>; text: LpTextRender; editing?: boolean };

export const wrap = "mx-auto w-full max-w-5xl px-6 @3xl:px-10";

export const sectionPad = "py-16 @3xl:py-24";

/** 見出しの折り返し: 行の長さを揃え、対応ブラウザでは文節の途中で折り返さない(「整え / る。」のような 1 文字残りを防ぐ) */
export const balance = "text-balance [word-break:auto-phrase]";

export const h2 = `text-[clamp(22px,4.2cqw,32px)] leading-[1.4] font-semibold tracking-[0.04em] ${balance}`;

export function Button({
  button,
  data,
  tone = "accent",
  sectionId,
  text,
  editing = false,
}: {
  button: LpButton;
  data: LpLinkData;
  tone?: "accent" | "invert";
  sectionId: string;
  text: LpTextRender;
  editing?: boolean;
}) {
  const link = resolveButton(button, data);
  const color = tone === "accent" ? "bg-(--lp-accent) text-(--lp-accent-fg)" : "bg-(--lp-accent-fg) text-(--lp-accent)";
  const cls = `mt-2 inline-flex min-h-12 items-center justify-center rounded-full px-8 py-3 text-[15px] leading-tight font-semibold tracking-[0.06em] ${color}`;
  if (!link) {
    if (!editing) return null;
    // 編集画面では、お客様には出ないボタンも薄く出して、文字を直せるようにする
    return (
      <span className={`${cls} opacity-45`} title="いまはお客様に表示されないボタンです（文字が空、または行き先が未設定）">
        {text({ sectionId, path: "button.label", value: button.label, as: "span" })}
      </span>
    );
  }
  return (
    <a href={link.href} {...(link.external ? { target: "_blank", rel: "noopener noreferrer" } : {})} className={`${cls} transition-opacity hover:opacity-85`} data-lp-btn>
      {text({ sectionId, path: "button.label", value: editing ? button.label : link.label, as: "span" })}
    </a>
  );
}

/**
 * 見出しのまとまり(英字ラベル + 見出し + 1 行の要約)。新しい種類(料金表・基本情報・数字・流れ)が使う。
 * eyebrow が空なら、公開ページでは autoEyebrow(種類から決めた英字)を出す。invert = 色の帯・写真の上(文字は不透明のまま、帯の文字色)。
 * 見た目のトークン(字間・飾り・余白)は、あとでスタイルから決められるよう、ここに集める
 */
export function SectionHead({
  sectionId,
  text,
  eyebrow,
  autoEyebrow,
  heading,
  lead,
  align = "center",
  invert = false,
  editing = false,
}: {
  sectionId: string;
  text: LpTextRender;
  editing?: boolean;
  eyebrow: string;
  autoEyebrow: string;
  heading: string;
  lead: string;
  align?: "center" | "left";
  invert?: boolean;
}) {
  const place = align === "center" ? "items-center text-center" : "items-start text-left";
  // invert のときは、帯・写真の上に置く側が決めた文字色をそのまま使う(薄くしない)
  const eyebrowColor = invert ? "text-current" : "text-(--lp-accent)";
  const leadColor = invert ? "text-current" : "text-(--lp-muted)";
  const hasAny = Boolean(eyebrow.trim() || heading.trim() || lead.trim());
  return (
    <div className={`flex flex-col gap-3 ${place}`}>
      {eyebrow.trim() || editing
        ? text({ sectionId, path: "eyebrow", value: eyebrow, as: "p", className: `text-[12px] leading-none font-semibold tracking-[0.2em] uppercase ${eyebrowColor}` })
        : hasAny && <p className={`text-[12px] leading-none font-semibold tracking-[0.2em] uppercase ${eyebrowColor}`}>{autoEyebrow}</p>}
      {text({ sectionId, path: "heading", value: heading, as: "h2", className: h2 })}
      {text({ sectionId, path: "lead", value: lead, as: "p", className: `max-w-xl text-[15px] leading-[1.9] ${leadColor}` })}
    </div>
  );
}

/**
 * 写真の枠。写真が無いときは配色に合わせた淡い面を出す。
 * 編集画面(editing)で path(写真の場所。例: "steps.1.image")を渡すと、画面の上で写真を差し替えるための印を付ける
 * (data-lp-photo・フォーカスできる・読み上げの名前)。道具そのもの(ボタン・枠)は編集画面が重ねて描く。公開ページの HTML は変わらない
 */
export function Photo({ src, className = "", editing = false, path, label }: { src: string | null; className?: string; editing?: boolean; path?: string; label?: string }) {
  const mark = editing && path ? photoAttrs(path, label, src === null) : null;
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- お客様がアップロードした画像。サイズが決まっていないので img で出す
    <img src={src} alt="" className={`size-full object-cover ${className}`} {...mark} />
  ) : (
    <div className={`flex size-full items-center justify-center bg-[linear-gradient(135deg,var(--lp-surface),var(--lp-line))] ${className}`} aria-hidden={mark ? undefined : true} {...mark}>
      {editing && !path && <span className="rounded-full bg-(--lp-bg)/80 px-4 py-2 text-[13px] text-(--lp-muted)">写真はサイドバーの「内容」で選べます</span>}
    </div>
  );
}

/** 写真の印(編集画面だけ)。写真でない要素(番号の面・名前の 1 文字の丸・背景)にも、同じ印を付けて使う */
export const photoAttrs = (path: string, label: string | undefined, empty: boolean) =>
  ({
    "data-lp-photo": path,
    "data-lp-photo-empty": empty ? "" : undefined,
    tabIndex: 0,
    role: "button",
    "aria-label": `写真を${empty ? "選ぶ" : "変える"}${label ? `(${label})` : ""}`,
  }) as const;

/**
 * 一覧の項目の印(編集画面だけ)。項目の外側の、今ある要素(<li>・<tr>・<div>)にそのまま足す。list = 一覧の場所(入れ子は番号つき。例: "categories.0.rows")
 * label = 呼び名(読み上げ用。例: "ステップ" → 「ステップ 2」)。公開ページ(editing でない)では何も足さない
 */
export const itemAttrs = (editing: boolean | undefined, list: string, i: number, label: string) =>
  editing ? ({ "data-lp-item": `${list}.${i}`, tabIndex: -1, role: "group", "aria-label": `${label} ${i + 1}`, "aria-describedby": "lp-item-help" } as const) : {};

/**
 * Google マップの地図。編集画面(live = false)では、地図を読み込まず目印だけを出す
 * (縮小表示がいくつも並ぶため・クリックでセクションを選べるようにするため)
 */
export function MapFrame({ data, className }: { data: Pick<LpSources, "map" | "shop">; className: string }) {
  const { embedUrl, live } = data.map;
  if (!embedUrl) return null;
  if (!live)
    return (
      <div className={`${className} flex flex-col items-center justify-center gap-2 bg-(--lp-surface) text-(--lp-muted)`}>
        <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 1 1 13 0C18.5 14.8 12 21 12 21z" />
          <circle cx="12" cy="9.8" r="2.3" />
        </svg>
        <span className="text-[12px]">Google マップ（公開ページで表示）</span>
      </div>
    );
  return <iframe src={embedUrl} title={data.shop.name.trim() ? `${data.shop.name}の地図` : "お店の地図"} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen className={`${className} border-0 bg-(--lp-surface)`} />;
}

/** 編集画面で、空の一覧の場所を示す(公開ページでは出さない) */
export function EmptyHint({ children, list }: { children: ReactNode; /** 空の一覧の場所(例: "items")。編集画面が、ここへ「追加」を置くための印 */ list?: string }) {
  return (
    <p className="rounded-2xl border border-dashed border-(--lp-line) px-6 py-10 text-center text-[14px] text-(--lp-muted)" data-lp-empty={list}>
      {children}
    </p>
  );
}

/** 写真が無い人の丸(名前の 1 文字目) */
export function Initial({ name, className = "" }: { name: string; className?: string }) {
  return (
    <span className={`flex items-center justify-center bg-(--lp-surface) text-[clamp(20px,3cqw,28px)] font-semibold text-(--lp-muted) ${className}`} aria-hidden>
      {name.trim().slice(0, 1) || "・"}
    </span>
  );
}

/** 一覧の項目: 公開ページでは中身の空の項目を出さない(編集画面では、番号を保ったまま全部出して埋められるようにする) */
export function shownItems<T extends Record<string, unknown>>(items: T[], editing: boolean | undefined, filled: (x: T) => boolean): { item: T; i: number }[] {
  return items.map((item, i) => ({ item, i })).filter((x) => editing || filled(x.item));
}

/** 少ない数でも左に寄らず、真ん中にそろう並べ方(カード) */
export const centeredCards = "flex flex-wrap justify-center gap-4";

export const cardWidth = "w-full @2xl:w-[calc(50%-8px)] @4xl:w-[calc(33.333%-11px)]";

/** フッターに出す内容(店名・住所・電話)がひとつでもあるか */
export const lpFooterHasContent = (data: Pick<LpSources, "shop">) => Boolean(data.shop.name.trim() || data.shop.address.trim() || data.shop.phone.trim());

/** ページの最後に出す店名・住所・電話。ひとつも入っていないときは、空の帯と線だけが残らないよう、フッターごと出さない */
export function LpFooter({ data }: { data: Pick<LpSources, "shop"> }) {
  const { shop } = data;
  if (!lpFooterHasContent(data)) return null;
  return (
    <footer className="border-t border-(--lp-line) px-6 py-10 text-center text-[12px] leading-relaxed text-(--lp-muted)">
      {shop.name.trim() && <p className="text-[14px] font-semibold tracking-[0.1em] text-(--lp-fg)">{shop.name}</p>}
      {shop.address.trim() && <p className="mt-2 whitespace-pre-line">{shop.address}</p>}
      {shop.phone.trim() && <p className="tabular-nums">TEL {shop.phone}</p>}
      {shop.name.trim() && <p className="mt-4">© {shop.name}</p>}
    </footer>
  );
}
