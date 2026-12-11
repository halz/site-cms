// LP のセクションの表示で共通に使う部品(文字の描き方・ボタン・写真の枠・地図・一覧の小物・フッター)。
// フックは使わない(サーバーでもブラウザでも描ける)。種類ごとの表示は src/lp/sections/<パック>/<種類>/view.tsx。
// 色は LpView が渡す CSS 変数(--lp-*)、幅の切り替えはコンテナクエリ(@3xl: = 枠の幅 768px 以上)。
// パララックス(lp-parallax.css)の目印: data-lp-bg-photo(メインビジュアルの背景の写真)・data-lp-bg-scrim(写真の上の、文字を読みやすくする幕)・data-lp-split-text / data-lp-split-photo(左右分割の左右)。
// 動き(lp-motion.css)の目印: data-lpm-hero(順に出す文字)・data-lpm-settle(落ち着く写真)・data-lpm-line(引かれる線)・
// data-lpm-stagger(ul・ol 以外の一覧)・data-lpm-row(横に流す一覧)・data-lp-btn(ボタン)。セクションの中身と ul・ol の一覧には目印なしで動きが付く
import type { CSSProperties, ReactNode } from "react";
import { autoEyebrow, headTexts, showsEyebrow } from "@/lp/core/chapters";
import { type LpButton, type LpLinkData, type LpSection, type LpSectionData, type LpSectionOf, type LpSectionType, type LpSources, resolveButton } from "@/lp/core/doc";
import { withEyebrowJa } from "@/lp/core/eyebrow-ja";
import type { LpRhythm } from "@/lp/core/rhythm";
import { richContent } from "./rich";

/**
 * 文章 1 か所の描き方。公開ページではただの文字、編集画面ではその場で打ち替えられる欄に差し替える。
 * path = セクションの props の中の場所(例: "title", "button.label")
 * rich = 太字とリンクを使える欄(def.ts の rich。LpSectionView が決めて渡す。表示側の view.tsx は気にしなくてよい)
 */
export type LpTextRender = (t: { sectionId: string; path: string; value: string; as: "h1" | "h2" | "p" | "span"; className?: string; rich?: boolean }) => ReactNode;

/** 公開ページ用: 空の文章は出さない。改行はそのまま改行にする。rich の欄は、太字・リンクの記号を描く(記号が無い文章は、値そのままで HTML が変わらない) */
export const plainText: LpTextRender = ({ value, as: As, className = "", rich }) =>
  value.trim() ? <As className={`whitespace-pre-line ${withEyebrowJa(className, value)}`}>{rich ? richContent(value) : value}</As> : null;

/** plainText の、このサイトのページへのリンク(page:<ID>)を URL に直して描くもの(pageLinks = LpSiteView.pageLinks)。page: を使っていない文章は、plainText と同じ出力 */
export function plainTextWith(pageLinks: Readonly<Record<number, string>>): LpTextRender {
  const render: LpTextRender = ({ value, as: As, className = "", rich }) => (value.trim() ? <As className={`whitespace-pre-line ${withEyebrowJa(className, value)}`}>{rich ? richContent(value, pageLinks) : value}</As> : null);
  return render;
}

// ---- スタイル(段階 2A): 描き方の「役割」の印 ----
// スタイルがあるページ(新方式)だけ、見た目を決める要素に data-lp-k="<役割>" を付け、色・余白・角丸・形は lp-style.css が(トークンから)決める。
// 従来方式(スタイルが無いページ)は何も付けない = 今のクラスのまま描く(公開 HTML を 1 バイトも変えない)。
// 役割: sec = セクションの上下の余白 / card = カード(形・角丸・内側の余白) / flush = カードの形だけ(内側の余白は中身が決める) /
//       shape = 角丸だけ(色の帯・写真の上など、地の色が決まっている面のカード) / img = 写真の枠の角丸 / btn = ボタンの形 / chip = 札・チップの角丸 /
//       row = 一覧の行の上下の余白 / gap = 項目の間 / gapy = gap + 段の間(縦)を広く(名前の下の段が詰まらないように。丸い写真の並び) / stack = 見出しと中身の間 / head = 見出しのまとまりの寄せ・下の飾り /
//       hero = メインビジュアルの高さ(最小の高さ・上下の余白。lp-style.css)/ heroMin・heroPad = 左右分割の、枠の最小の高さ・文字の側の上下の余白 / heroPhoto = hero の、写真を大きく(高さの目安だけ大きい)/ heroImg = 左右分割の写真(スマホでは文字の下に積むので、低くする)
//       左寄せのスタイル(data-lp-align=left)だけで、中央に置いた細い枠・中央寄せのまとまりを、見出しの左端にそろえる(P5c。design/style-review-p5.md 5.4。ほかの 4 スタイルは変わらない):
//       narrow = 左に寄せる(幅はそのまま)/ full = 左に寄せ、見出しと同じ幅に広げる / col = 左に寄せ、幅は min(100%, 44rem) / measure = 本文の行の長さ(--lp-measure = 40em)/ read = 問いの行の最大幅(52rem)/
//       start = 縦のまとまりの中身を左寄せ(align-items・text-align)/ startx = 横に並べて中央に置いたものを左へ(justify-content)
//       sec には、ページの上から決めた余白・帯(core/rhythm.ts)が data-lp-size / data-lp-band / data-lp-merge / data-lp-compact として付く(lookOf の第 2 引数)
// 文章の役割はクラス(text() の className に足す。編集画面の文字欄にもそのまま付く): lp-eyebrow = 英字ラベル / lp-lead = 要約 / lp-body = 本文 /
//       lp-num = 項目の番号(01・STEP 01。形は data-lp-num) / lp-step = 番号の前の「STEP」「POINT」の文字 / lp-latin = 数字・価格(英字の書体) / lp-time = 時刻・電話・日付・営業時間の数字(本文の書体 + 桁をそろえる) /
//       lp-h3 = 項目の見出し(カード・ステップ・人の名前・カテゴリ名。--lp-fs-h3) / lp-strong = 行の名前・問い・お知らせの題(太さだけ --lp-fw-strong) /
//       lp-stat = 「数字で見る」の大きな数字の枠(--lp-fs-num) / lp-nonum = lp-eyebrow に添えて、和の章の番号(其の一)を付けない・数えない(メインビジュアル) /
//       lp-aligned = セクションの注・空の案内(従来は中央寄せ)。見出しを左寄せにするスタイル(data-lp-align=left)では、見出しに合わせて左寄せにする
export type LpRole = "sec" | "card" | "flush" | "shape" | "img" | "btn" | "chip" | "row" | "gap" | "gapy" | "stack" | "head" | "hero" | "heroMin" | "heroPad" | "heroPhoto" | "heroImg" | "narrow" | "full" | "col" | "measure" | "read" | "start" | "startx" | "statlist" | "stat" | "statsp" | "statpc" | "hline";
export type LpTextRole = "lp-eyebrow" | "lp-lead" | "lp-body" | "lp-num" | "lp-step" | "lp-latin" | "lp-time" | "lp-h3" | "lp-strong" | "lp-stat" | "lp-nonum" | "lp-aligned" | "lp-faq-q";
export type LpLook = {
  /** スタイルがあるか(新方式) */
  styled: boolean;
  /** Web フォントを読み込むページか(スタイルがあり、書体が「スタイルの書体」)。端末の書体のページの HTML を変えないため、lp-time・lp-step はこのときだけ付く */
  web: boolean;
  /** 要素に足す属性(従来方式は何も足さない)。使い方: <section {...k.at("sec")}> */
  at: (...roles: LpRole[]) => { "data-lp-k"?: string; "data-lp-size"?: string; "data-lp-band"?: string; "data-lp-merge"?: string; "data-lp-compact"?: string; "data-lp-ch"?: string; style?: CSSProperties };
  /**
   * 列数を決める項目の数(core/rhythm.ts の counts。公開ページに出る数。編集画面で打っている間は固定)。planRhythm の結果が無いとき(従来方式・計画に入らないセクション)は undefined。
   * 使い方: 新方式のとき、列数を counts から決める(shownCount)。従来方式は、これまでの数え方のまま
   */
  counts: readonly number[] | undefined;
  /** 文章の className に足す(先頭の空白つき。従来方式は空文字) */
  cls: (...roles: LpTextRole[]) => string;
};
const NO_ATTRS = {} as const;
export const LEGACY_LOOK: LpLook = { styled: false, web: false, at: () => NO_ATTRS, cls: () => "", counts: undefined };
/**
 * スタイルがあり、Web フォントを読まないページ(書体がゴシック体・明朝体): lp-time は、これまでどおり lp-latin(英字の書体 = 端末の並び)、lp-step は付けない。
 * 公開 HTML・見た目をこれまでと同じにするため(Web フォントを読むときだけ、新しい役割を使う)
 */
export const STYLED_LOOK: LpLook = {
  styled: true,
  web: false,
  counts: undefined,
  at: (...roles) => ({ "data-lp-k": roles.join(" ") }),
  cls: (...roles) => {
    const rs = roles.filter((r) => r !== "lp-step").map((r) => (r === "lp-time" ? "lp-latin" : r));
    return rs.length ? ` ${rs.join(" ")}` : "";
  },
};
export const STYLED_WEB_LOOK: LpLook = { styled: true, web: true, counts: undefined, at: STYLED_LOOK.at, cls: (...roles) => ` ${roles.join(" ")}` };
/** 余白・帯(rhythm)の印: 短い・通常・長い / 帯の色 / 続く短い塊の 2 つ目 / メインビジュアルの直後の数字。値は lp-style.css が決める */
/** 章の番号(chapter)は、ルートの CSS(lp-style.css)が和・力強いだけ見せる。値は数(--lp-chn)で、見せ方の字(其の一・01)は CSS のカウンターが作る */
const rhythmAttrs = (r: LpRhythm) => ({
  "data-lp-size": r.size,
  "data-lp-band": r.band,
  "data-lp-merge": r.merge ? "" : undefined,
  "data-lp-compact": r.compact ? "" : undefined,
  ...(r.chapter ? { "data-lp-ch": r.chapter > CHAPTER_KANJI_MAX ? "long" : "", style: { "--lp-chn": r.chapter } as CSSProperties } : null),
});
/** 和の漢数字は「其の二十」まで(21 を超えたら数字のまま。仕様 3.5)。number は 01 のまま */
export const CHAPTER_KANJI_MAX = 20;
/** web = Web フォントを読み込むページ。rhythm = このセクションの余白・帯(planRhythm の結果)。渡さない・従来方式のときは、余白・帯の印を付けない */
export const lookOf = (styled: boolean | undefined, web?: boolean, rhythm?: LpRhythm): LpLook => {
  if (!styled) return LEGACY_LOOK;
  const base = web ? STYLED_WEB_LOOK : STYLED_LOOK;
  if (!rhythm) return base;
  const extra = rhythmAttrs(rhythm);
  return { styled: true, web: base.web, counts: rhythm.counts, at: (...roles) => ({ "data-lp-k": roles.join(" "), ...(roles.includes("sec") ? extra : null) }), cls: base.cls };
};

/** editing = 編集画面で描く(空のボタン・表示されないボタン・未設定の写真も、場所が分かるように出す) */
export type SectionProps<T extends LpSectionType> = { section: LpSectionOf<T>; data: LpSectionData<T>; text: LpTextRender; editing?: boolean; look?: LpLook };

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
  look = LEGACY_LOOK,
}: {
  button: LpButton;
  data: LpLinkData;
  tone?: "accent" | "invert";
  sectionId: string;
  text: LpTextRender;
  editing?: boolean;
  look?: LpLook;
}) {
  const link = resolveButton(button, data);
  const color = tone === "accent" ? "bg-(--lp-accent) text-(--lp-accent-fg)" : "bg-(--lp-accent-fg) text-(--lp-accent)";
  const cls = `mt-2 inline-flex min-h-12 items-center justify-center rounded-full px-8 py-3 text-[15px] leading-tight font-semibold tracking-[0.06em] ${color}`;
  if (!link) {
    if (!editing) return null;
    // 編集画面では、お客様には出ないボタンも薄く出して、文字を直せるようにする
    return (
      <span className={`${cls} opacity-45`} {...look.at("btn")} title="いまはお客様に表示されないボタンです（文字が空、または行き先が未設定）">
        {text({ sectionId, path: "button.label", value: button.label, as: "span" })}
      </span>
    );
  }
  return (
    <a href={link.href} {...(link.external ? { target: "_blank", rel: "noopener noreferrer" } : {})} className={`${cls} transition-opacity hover:opacity-85`} {...look.at("btn")} data-lp-btn>
      {text({ sectionId, path: "button.label", value: editing ? button.label : link.label, as: "span" })}
    </a>
  );
}

/**
 * 見出しのまとまり(英字ラベル + 見出し + 1 行の要約)。新しい種類(料金表・基本情報・数字・流れ)が使う。
 * eyebrow が空なら、公開ページでは autoEyebrow(種類から決めた英字)を出す。invert = 色の帯・写真の上(文字は不透明のまま、帯の文字色)。
 * 見た目のトークン(字間・飾り・余白)は、スタイルがあるページでは lp-style.css が決める(look の印を付ける。従来方式は何も足さない)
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
  look = LEGACY_LOOK,
}: {
  sectionId: string;
  text: LpTextRender;
  editing?: boolean;
  look?: LpLook;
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
  const eyebrowEl =
    eyebrow.trim() || editing
      ? text({ sectionId, path: "eyebrow", value: eyebrow, as: "p", className: `text-[12px] leading-none font-semibold tracking-[0.2em] uppercase ${eyebrowColor}${look.cls("lp-eyebrow")}` })
      : hasAny && <p className={withEyebrowJa(`text-[12px] leading-none font-semibold tracking-[0.2em] uppercase ${eyebrowColor}${look.cls("lp-eyebrow")}`, autoEyebrow)}>{autoEyebrow}</p>;
  const headingEl = text({ sectionId, path: "heading", value: heading, as: "h2", className: h2 });
  const leadEl = text({ sectionId, path: "lead", value: lead, as: "p", className: `max-w-xl text-[15px] leading-[1.9] ${leadColor}${look.cls("lp-lead")}` });
  // 従来方式(スタイルなし)は、もとの 3 要素だけを描く。LeadHint を子に置くと、中身が null でも flight(画面を送る形)に空きが残るため、この道には載せない
  if (!look.styled) {
    return (
      <div className={`flex flex-col gap-3 ${place}`} {...look.at("head")}>
        {eyebrowEl}
        {headingEl}
        {leadEl}
      </div>
    );
  }
  return (
    <div className={`flex flex-col gap-3 ${place}`} {...look.at("head")}>
      {eyebrowEl}
      {headingEl}
      {leadEl}
      <LeadHint look={look} editing={editing} heading={heading} lead={lead} />
    </div>
  );
}

/**
 * 見出しの型(P6b。仕様 3.5): 英字ラベルを持たない種類(コンセプト・選ばれる理由・よくある質問など)の見出しの上に、種類から補った英字ラベルを出す(保存はしない)。
 * 新方式(スタイルあり)のページだけ。従来方式・補わない種類(メインビジュアル・予約の帯・見出しの無い地図)は children をそのまま返す(HTML が変わらない)。
 * 包む箱は親の寄せを引き継ぐ([align-items:inherit]。Tailwind は items-[inherit] を CSS にしない)ので、中央寄せ・左寄せのどちらの見出しの中でも使える。head = 見出しのまとまりの印(寄せ・下の飾りをスタイルが決める)も付ける
 */
export function Headline({ section, look, children, head = false, text, editing = false }: { section: LpSection; look: LpLook; children: ReactNode; head?: boolean; text: LpTextRender; editing?: boolean }) {
  if (!look.styled) return children;
  const auto = autoEyebrow(section.type);
  const { eyebrow: own, heading } = headTexts(section);
  // 編集画面では、英字ラベルが出る(または出せる)種類は、いつも同じ欄を置く(中身が空になっても欄を作り直さない = 打っている途中でフォーカス・位置が動かない)。
  // 空のあいだは、自動で入るラベルを薄い文字(placeholder)で見せる。公開ページ・プレビューは、出るときだけ
  const present = showsEyebrow(section) || (editing && auto !== null && (section.type !== "map" || heading.trim() !== ""));
  const label = present ? (own.trim() ? own : auto) : null;
  // ラベルが出る・出ないが切り替わっても(見出しを全部消した・打ち始めた)、見出しの欄を作り直さない(フォーカスが外れるため)。
  // 新方式では、いつも同じ枠で包み、ラベルが無いときは display: contents で、枠が無いのと同じ並びにする
  const labelClass = `text-[12px] leading-none font-semibold tracking-[0.2em] uppercase text-(--lp-accent)${look.cls("lp-eyebrow")}`;
  return (
    <div className={label ? "flex flex-col [align-items:inherit] gap-3" : "contents"} {...(head && label ? look.at("head") : null)}>
      {label ? editing ? text({ sectionId: section.id, path: "eyebrow", value: own, as: "p", className: labelClass }) : <p className={withEyebrowJa(labelClass, label)}>{label}</p> : null}
      {children}
    </div>
  );
}

/**
 * 要約(lead)が空のときの注意(P6b。仕様 3.5 の ③): 編集画面だけ、見出しはあるのに要約が空のとき、控えめな 1 行で知らせる(公開ページ・プレビューには出さない。保存・公開は止めない)。
 * 新方式(スタイルあり)のページだけ(従来方式の編集画面の HTML は変えない)。見出しも空なら出さない(数字だけの帯など、見出しの型を使わない使い方もあるため)
 */
export function LeadHint({ look, editing, heading, lead }: { look: LpLook; editing?: boolean; heading: string; lead: string }) {
  if (!look.styled || !editing || lead.trim() || !heading.trim()) return null;
  return (
    <p className="text-[12px] leading-snug text-(--lp-muted) select-none" data-lp-hint="lead" contentEditable={false}>
      要約(1 行)を入れると、何のセクションか伝わりやすくなります(公開ページには出ません)
    </p>
  );
}

/**
 * 写真の枠。写真が無いときは配色に合わせた淡い面を出す。
 * 編集画面(editing)で path(写真の場所。例: "steps.1.image")を渡すと、画面の上で写真を差し替えるための印を付ける
 * (data-lp-photo・フォーカスできる・読み上げの名前)。道具そのもの(ボタン・枠)は編集画面が重ねて描く。公開ページの HTML は変わらない。
 * alt = 写真の説明(中身の写真だけ。core/seo-alt.ts の altFor で決める。省略すると空 = 飾り)
 */
export function Photo({ src, className = "", editing = false, path, label, alt = "" }: { src: string | null; className?: string; editing?: boolean; path?: string; label?: string; alt?: string }) {
  const mark = editing && path ? photoAttrs(path, label, src === null) : null;
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- お客様がアップロードした画像。サイズが決まっていないので img で出す
    <img src={src} alt={alt} className={`size-full object-cover ${className}`} {...mark} />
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
export function MapFrame({ data, className, look }: { data: Pick<LpSources, "map" | "shop">; className: string; look?: LpLook }) {
  const { embedUrl, live } = data.map;
  if (!embedUrl) return null;
  // 新方式(look)では、角丸はスタイルが決める(img の役割。className の rounded-2xl は外す)。従来方式は className のまま
  const img = look?.styled ? look.at("img") : null;
  if (img) className = className.replace(/\brounded-2xl\b/, "").replace(/\s+/g, " ").trim();
  if (!live)
    return (
      <div className={`${className} flex flex-col items-center justify-center gap-2 bg-(--lp-surface) text-(--lp-muted)`} {...img}>
        <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 1 1 13 0C18.5 14.8 12 21 12 21z" />
          <circle cx="12" cy="9.8" r="2.3" />
        </svg>
        <span className="text-[12px]">Google マップ（公開ページで表示）</span>
      </div>
    );
  return <iframe src={embedUrl} title={data.shop.name.trim() ? `${data.shop.name}の地図` : "お店の地図"} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen className={`${className} border-0 bg-(--lp-surface)`} {...img} />;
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

/** 新方式: 並べるカードの幅。項目の間(--lp-gap-sp / --lp-gap-pc。スタイルの密度で変わる)を引いて等分する(従来方式は固定の 16px で計算した上の幅のまま) */
export const cardWidthGap = "w-full @2xl:w-[calc((100%_-_var(--lp-gap-sp))_/_2)] @3xl:w-[calc((100%_-_var(--lp-gap-pc))_/_2)] @4xl:w-[calc((100%_-_2_*_var(--lp-gap-pc))_/_3)]";
export const cardWidthOf = (k: LpLook): string => (k.styled ? cardWidthGap : cardWidth);

/**
 * 列数を決める項目の数(新方式は「公開ページに出る数」= core/rhythm.ts の counts。編集画面で打っている間は固定。planRhythm の結果が無いときは pub = 画面に出る数を自分で数えた値)。
 * 従来方式は legacy(画面に並ぶ数)のまま
 */
export const shownCount = (k: LpLook, pub: number, legacy: number): number => (k.styled ? (k.counts?.[0] ?? pub) : legacy);

/**
 * 新方式: 個数に合わせたカードの幅(core/columns.ts の cardCols。項目の間 --lp-gap-* を引いて等分)。1 件は横長 1 枚(最大 560)・2 件は 2 列・3 件は 3 列・4 件は 2×2・5 件以上は 3 列(枠が狭いと 2 列)。
 * 従来方式はこれまでの幅(cardWidth)のまま
 */
const CARD_W_PAIR = "w-full @2xl:w-[calc((100%_-_var(--lp-gap-sp))_/_2)] @3xl:w-[calc((100%_-_var(--lp-gap-pc))_/_2)]";
export const cardWidthN = (k: LpLook, n: number): string =>
  !k.styled ? cardWidth : n <= 1 ? "w-full max-w-[560px]" : n === 2 || n === 4 ? CARD_W_PAIR : n === 3 ? "w-full @3xl:w-[calc((100%_-_2_*_var(--lp-gap-pc))_/_3)]" : cardWidthGap;
/** 新方式の列数の印(data-lp-cols)。従来方式は何も足さない */
export const colsAttr = (k: LpLook, cols: number) => (k.styled ? { "data-lp-cols": cols } : null);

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
