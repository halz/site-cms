// LP のセクション(種類 × デザイン案)。フックは使わない(サーバーでもブラウザでも描ける)。
// 色は LpView が渡す CSS 変数(--lp-*)、幅の切り替えはコンテナクエリ(@3xl: = 枠の幅 768px 以上)。
// パララックス(lp-parallax.css)の目印: data-lp-bg-photo(メインビジュアルの背景の写真)・data-lp-bg-scrim(写真の上の、文字を読みやすくする幕)・data-lp-split-text / data-lp-split-photo(左右分割の左右)。
// 動き(lp-motion.css)の目印: data-lpm-hero(順に出す文字)・data-lpm-settle(落ち着く写真)・data-lpm-line(引かれる線)・
// data-lpm-stagger(ul・ol 以外の一覧)・data-lpm-row(横に流す一覧)・data-lp-btn(ボタン)。セクションの中身と ul・ol の一覧には目印なしで動きが付く
import type { ReactNode } from "react";
import { type LpButton, type LpData, type LpReview, type LpSection, type LpSectionOf, pickReviews, resolveButton, staffForLp } from "@/lib/domain/lp";
import { yen } from "@/lib/domain/report";
import { instagramProfileUrl } from "@/lib/domain/social";
import { minToHm } from "@/lib/domain/time";
import { MENU_CATEGORIES, MENU_CATEGORY_LABELS } from "@/lib/labels";

/**
 * 文章 1 か所の描き方。公開ページではただの文字、編集画面ではその場で打ち替えられる欄に差し替える。
 * path = セクションの props の中の場所(例: "title", "button.label")
 */
export type LpTextRender = (t: { sectionId: string; path: string; value: string; as: "h1" | "h2" | "p" | "span"; className?: string }) => ReactNode;

/** 公開ページ用: 空の文章は出さない。改行はそのまま改行にする */
export const plainText: LpTextRender = ({ value, as: As, className = "" }) => (value.trim() ? <As className={`whitespace-pre-line ${className}`}>{value}</As> : null);

/** editing = 編集画面で描く(空のボタン・表示されないボタン・未設定の写真も、場所が分かるように出す) */
type SectionProps<T extends LpSection["type"]> = { section: LpSectionOf<T>; data: LpData; text: LpTextRender; editing?: boolean };

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

const wrap = "mx-auto w-full max-w-5xl px-6 @3xl:px-10";
const sectionPad = "py-16 @3xl:py-24";
/** 見出しの折り返し: 行の長さを揃え、対応ブラウザでは文節の途中で折り返さない(「整え / る。」のような 1 文字残りを防ぐ) */
const balance = "text-balance [word-break:auto-phrase]";
const h2 = `text-[clamp(22px,4.2cqw,32px)] leading-[1.4] font-semibold tracking-[0.04em] ${balance}`;

function Button({
  button,
  data,
  tone = "accent",
  sectionId,
  text,
  editing = false,
}: {
  button: LpButton;
  data: LpData;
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

/** 写真の枠。写真が無いときは配色に合わせた淡い面を出す(編集画面では「写真を選ぶ」案内も) */
function Photo({ src, className = "", editing = false }: { src: string | null; className?: string; editing?: boolean }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- お客様がアップロードした画像。サイズが決まっていないので img で出す
    <img src={src} alt="" className={`size-full object-cover ${className}`} />
  ) : (
    <div className={`flex size-full items-center justify-center bg-[linear-gradient(135deg,var(--lp-surface),var(--lp-line))] ${className}`} aria-hidden>
      {editing && <span className="rounded-full bg-(--lp-bg)/80 px-4 py-2 text-[13px] text-(--lp-muted)">写真はサイドバーの「内容」で選べます</span>}
    </div>
  );
}

// ---- メインビジュアル ----

function Hero({ section: s, data, text, editing }: SectionProps<"hero">) {
  const p = s.props;
  // onPhoto = 写真の上に白い文字で載せる(「写真を大きく」)
  const copy = (align: string, onPhoto = false) => {
    const muted = onPhoto ? "text-white/85" : "text-(--lp-muted)";
    return (
      <div className={`flex flex-col gap-5 ${align}`} data-lpm-hero>
        {text({ sectionId: s.id, path: "eyebrow", value: p.eyebrow, as: "p", className: `text-[12px] leading-none font-medium tracking-[0.28em] ${muted}` })}
        {text({ sectionId: s.id, path: "title", value: p.title, as: "h1", className: `text-[clamp(30px,7.4cqw,60px)] leading-[1.3] font-semibold tracking-[0.03em] ${balance}` })}
        {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: `max-w-xl text-[15px] leading-[2] text-pretty @3xl:text-[16px] ${muted}` })}
        <Button button={p.button} data={data} sectionId={s.id} text={text} editing={editing} />
      </div>
    );
  };
  if (s.variant === "photo") {
    return (
      <section className="relative isolate overflow-hidden bg-(--lp-accent) text-white">
        {p.image && (
          <>
            <div className="absolute inset-0 -z-20" data-lpm-settle data-lp-bg-photo>
              <Photo src={p.image} />
            </div>
            <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(0_0_0/0.62),rgb(0_0_0/0.18)_60%,rgb(0_0_0/0.05))]" aria-hidden data-lp-bg-scrim />
          </>
        )}
        <div className={`${wrap} flex min-h-[520px] items-end pt-32 pb-14 @3xl:min-h-[680px] @3xl:pb-20`}>{copy("items-start text-left", true)}</div>
      </section>
    );
  }
  if (s.variant === "split") {
    return (
      <section className="bg-(--lp-surface)">
        <div className="mx-auto grid w-full max-w-6xl @3xl:min-h-[560px] @3xl:grid-cols-2">
          <div className="flex items-center px-6 py-16 @3xl:px-12 @3xl:py-20" data-lp-split-text>
            {copy("items-start text-left")}
          </div>
          <div className="aspect-[4/3] overflow-hidden @3xl:aspect-auto" data-lp-split-photo>
            <div className="size-full" data-lpm-settle>
              <Photo src={p.image} editing={editing} />
            </div>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="relative isolate overflow-hidden bg-(--lp-surface)">
      {p.image && (
        <>
          <div className="absolute inset-0 -z-20" data-lpm-settle data-lp-bg-photo>
            <Photo src={p.image} />
          </div>
          <div className="absolute inset-0 -z-10 bg-(--lp-bg)/75" aria-hidden data-lp-bg-scrim />
        </>
      )}
      <div className={`${wrap} flex min-h-[460px] items-center justify-center py-20 @3xl:min-h-[600px]`}>{copy("items-center text-center")}</div>
    </section>
  );
}

// ---- コンセプト ----

function Concept({ section: s, text, editing }: SectionProps<"concept">) {
  const p = s.props;
  const heading = text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 });
  const body = text({ sectionId: s.id, path: "body", value: p.body, as: "p", className: "text-[15px] leading-[2.1] @3xl:text-[16px]" });
  if (s.variant === "photo") {
    return (
      <section className={sectionPad}>
        <div className={`${wrap} grid items-center gap-8 @3xl:grid-cols-2 @3xl:gap-14`}>
          <div className="aspect-[4/3] overflow-hidden rounded-2xl @3xl:aspect-[4/5]">
            <Photo src={p.image} editing={editing} />
          </div>
          <div className="flex flex-col gap-6">
            {heading}
            <span className="h-px w-12 bg-(--lp-accent)" aria-hidden data-lpm-line />
            {body}
          </div>
        </div>
      </section>
    );
  }
  if (s.variant === "side") {
    return (
      <section className={sectionPad}>
        <div className={`${wrap} grid gap-6 @3xl:grid-cols-[2fr_3fr] @3xl:gap-14`}>
          <div className="border-t-2 border-(--lp-accent) pt-5">{heading}</div>
          <div className="@3xl:pt-5">{body}</div>
        </div>
      </section>
    );
  }
  return (
    <section className={sectionPad}>
      <div className={`${wrap} flex flex-col items-center gap-7 text-center`}>
        {heading}
        <span className="h-px w-12 bg-(--lp-accent)" aria-hidden data-lpm-line="center" />
        <div className="max-w-2xl">{body}</div>
      </div>
    </section>
  );
}

// ---- メニュー・料金(「設定 → メニュー・料金」から自動で反映) ----

function groupMenus(menus: LpData["menus"], hidden: number[]) {
  const shown = menus.filter((m) => !hidden.includes(m.id));
  const known = MENU_CATEGORIES as readonly string[];
  const order = [...known, ...new Set(shown.map((m) => m.category).filter((c) => !known.includes(c)))];
  return order.map((c) => ({ category: c, label: MENU_CATEGORY_LABELS[c] ?? c, items: shown.filter((m) => m.category === c) })).filter((g) => g.items.length > 0);
}

function Menu({ section: s, data, text }: SectionProps<"menu">) {
  const p = s.props;
  const groups = groupMenus(data.menus, p.hiddenMenuIds);
  const duration = (min: number) => (p.showDuration ? <span className="text-[12px] text-(--lp-muted)">約 {min} 分</span> : null);
  return (
    <section className={`${sectionPad} bg-(--lp-surface)`}>
      <div className={`${wrap} flex flex-col gap-10`}>
        <div className="flex flex-col items-center gap-4 text-center">
          {text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}
          {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: "max-w-2xl text-[15px] text-(--lp-muted)" })}
        </div>
        {groups.length === 0 && <p className="text-center text-[14px] text-(--lp-muted)">メニューは準備中です。</p>}
        {s.variant === "cards" ? (
          <div className="flex flex-col gap-10">
            {groups.map((g) => (
              <div key={g.category} className="flex flex-col gap-4">
                <h3 className="text-[13px] leading-none font-semibold tracking-[0.18em] text-(--lp-accent)">{g.label}</h3>
                <ul className="grid gap-3 @2xl:grid-cols-2 @5xl:grid-cols-3">
                  {g.items.map((m) => (
                    <li key={m.id} className="flex flex-col gap-2 rounded-2xl bg-(--lp-bg) p-5">
                      <p className="text-[16px] leading-snug font-semibold">{m.name}</p>
                      {m.description && <p className="text-[13px] leading-relaxed whitespace-pre-line text-(--lp-muted)">{m.description}</p>}
                      <p className="mt-auto flex items-baseline justify-between gap-3 pt-2">
                        {duration(m.durationMin) ?? <span />}
                        <span className="text-[18px] leading-none font-semibold tabular-nums">{yen(m.price)}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <div className={s.variant === "columns" ? "grid w-full gap-10 @3xl:grid-cols-2 @3xl:gap-x-14" : "mx-auto flex w-full max-w-3xl flex-col gap-10"}>
            {groups.map((g) => (
              <div key={g.category}>
                <h3 className="border-b border-(--lp-fg) pb-3 text-[13px] leading-none font-semibold tracking-[0.18em]">{g.label}</h3>
                <ul>
                  {g.items.map((m) => (
                    <li key={m.id} className="border-b border-(--lp-line) py-4">
                      <div className="flex items-baseline gap-3">
                        <p className="text-[15px] leading-snug font-medium @3xl:text-[16px]">{m.name}</p>
                        <span className="min-w-4 flex-1 border-b border-dotted border-(--lp-muted)/50" aria-hidden />
                        {duration(m.durationMin)}
                        <p className="text-[16px] leading-none font-semibold tabular-nums">{yen(m.price)}</p>
                      </div>
                      {m.description && <p className="mt-1.5 text-[13px] leading-relaxed whitespace-pre-line text-(--lp-muted)">{m.description}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
        {text({ sectionId: s.id, path: "note", value: p.note, as: "p", className: "text-center text-[12px] leading-relaxed text-(--lp-muted)" })}
      </div>
    </section>
  );
}

// ---- アクセス・営業時間(「設定 → 店舗・営業時間」から自動で反映) ----

function shopRows(data: LpData, showHours: boolean): { label: string; value: ReactNode }[] {
  const { shop } = data;
  const tel = shop.phone.replace(/[^\d+]/g, "");
  const closed = [...shop.closedWeekdays].sort((a, b) => a - b).map((d) => WEEKDAYS[d]).filter(Boolean);
  return [
    ...(shop.address.trim() ? [{ label: "住所", value: <span className="whitespace-pre-line">{shop.address}</span> }] : []),
    ...(tel ? [{ label: "電話", value: <a href={`tel:${tel}`} className="underline decoration-(--lp-line) underline-offset-4 tabular-nums">{shop.phone}</a> }] : []),
    ...(showHours ? [{ label: "営業時間", value: <span className="tabular-nums">{minToHm(shop.openMin)}〜{minToHm(shop.closeMin)}</span> }] : []),
    ...(showHours && closed.length ? [{ label: "定休日", value: `${closed.join("・")}曜日` }] : []),
  ];
}

/**
 * Google マップの地図。編集画面(live = false)では、地図を読み込まず目印だけを出す
 * (縮小表示がいくつも並ぶため・クリックでセクションを選べるようにするため)
 */
function MapFrame({ data, className }: { data: LpData; className: string }) {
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
  return <iframe src={embedUrl} title={`${data.shop.name}の地図`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen className={`${className} border-0 bg-(--lp-surface)`} />;
}

function Directions({ data }: { data: LpData }) {
  if (!data.map.directionsUrl) return null;
  return (
    <a
      href={data.map.directionsUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 self-start text-[14px] font-semibold text-(--lp-accent) underline decoration-(--lp-line) underline-offset-4"
    >
      Google マップで経路を見る
      <span aria-hidden>→</span>
    </a>
  );
}

function Access({ section: s, data, text }: SectionProps<"access">) {
  const p = s.props;
  const rows = shopRows(data, p.showHours);
  const showMap = p.showMap && Boolean(data.map.embedUrl || data.map.directionsUrl);
  const list = (
    <dl className="w-full">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[5.5em_1fr] gap-4 border-b border-(--lp-line) py-4 text-[15px] first:border-t">
          <dt className="text-(--lp-muted)">{r.label}</dt>
          <dd>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
  const heading = text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 });
  const note = text({ sectionId: s.id, path: "note", value: p.note, as: "p", className: "text-[13px] leading-relaxed text-(--lp-muted)" });
  if (s.variant === "card") {
    return (
      <section className={sectionPad}>
        <div className={wrap}>
          <div className="mx-auto flex max-w-2xl flex-col items-center gap-7 rounded-3xl bg-(--lp-surface) px-6 py-10 text-center @3xl:px-12 @3xl:py-14">
            {heading}
            <p className="text-[17px] leading-none font-semibold tracking-[0.08em]">{data.shop.name}</p>
            <div className="w-full text-left">{list}</div>
            {showMap && <MapFrame data={data} className="aspect-[4/3] w-full overflow-hidden rounded-2xl @3xl:aspect-[16/9]" />}
            {showMap && <Directions data={data} />}
            {note}
          </div>
        </div>
      </section>
    );
  }
  if (s.variant === "map") {
    // 地図を横いっぱいに大きく出し、その下に店の情報
    return (
      <section className={sectionPad}>
        <div className={`${wrap} flex flex-col gap-8`}>
          <div className="flex flex-col items-center gap-3 text-center">
            {heading}
            <p className="text-[15px] text-(--lp-muted)">{data.shop.name}</p>
          </div>
          {showMap && <MapFrame data={data} className="aspect-[4/3] w-full overflow-hidden rounded-2xl @3xl:aspect-[21/9]" />}
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            {list}
            {showMap && <Directions data={data} />}
            {note}
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className={sectionPad}>
      <div className={`${wrap} grid gap-8 @3xl:grid-cols-[2fr_3fr] @3xl:gap-14`}>
        <div className="flex flex-col gap-3">
          {heading}
          <p className="text-[15px] text-(--lp-muted)">{data.shop.name}</p>
        </div>
        <div className="flex flex-col gap-5">
          {list}
          {showMap && <MapFrame data={data} className="aspect-[4/3] w-full overflow-hidden rounded-2xl" />}
          {showMap && <Directions data={data} />}
          {note}
        </div>
      </div>
    </section>
  );
}

// ---- 予約ボタン ----

function Cta({ section: s, data, text, editing }: SectionProps<"cta">) {
  const p = s.props;
  const band = s.variant === "band";
  const heading = text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 });
  const body = text({ sectionId: s.id, path: "body", value: p.body, as: "p", className: `max-w-xl text-[15px] ${band ? "opacity-85" : "text-(--lp-muted)"}` });
  const button = <Button button={p.button} data={data} tone={band ? "invert" : "accent"} sectionId={s.id} text={text} editing={editing} />;
  if (s.variant === "split") {
    return (
      <section className={`${sectionPad} bg-(--lp-surface)`}>
        <div className={`${wrap} flex flex-col items-start gap-6 @3xl:flex-row @3xl:items-center @3xl:justify-between @3xl:gap-14`}>
          <div className="flex flex-col gap-3">
            {heading}
            {body}
          </div>
          <div className="shrink-0">{button}</div>
        </div>
      </section>
    );
  }
  const card = s.variant === "card";
  const inner = (
    <>
      {heading}
      {body}
      {button}
    </>
  );
  if (card) {
    return (
      <section className={sectionPad}>
        <div className={wrap}>
          <div className="flex flex-col items-center gap-5 rounded-3xl border border-(--lp-line) bg-(--lp-surface) px-6 py-12 text-center @3xl:py-16">{inner}</div>
        </div>
      </section>
    );
  }
  return (
    <section className="bg-(--lp-accent) text-(--lp-accent-fg)">
      <div className={`${wrap} flex flex-col items-center gap-5 py-16 text-center @3xl:py-20`}>{inner}</div>
    </section>
  );
}


// ---- 一覧のあるセクションで使う小物 ----

/** 編集画面で、空の一覧の場所を示す(公開ページでは出さない) */
function EmptyHint({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-(--lp-line) px-6 py-10 text-center text-[14px] text-(--lp-muted)">{children}</p>;
}

/** 写真が無い人の丸(名前の 1 文字目) */
function Initial({ name, className = "" }: { name: string; className?: string }) {
  return (
    <span className={`flex items-center justify-center bg-(--lp-surface) text-[clamp(20px,3cqw,28px)] font-semibold text-(--lp-muted) ${className}`} aria-hidden>
      {name.trim().slice(0, 1) || "・"}
    </span>
  );
}

const pad2 = (n: number) => String(n).padStart(2, "0");
const itemTitle = "text-[17px] leading-snug font-semibold tracking-[0.02em]";
const itemBody = "text-[14px] leading-[1.9] text-(--lp-muted)";

// ---- 選ばれる理由 ----

/** 一覧の項目: 公開ページでは中身の空の項目を出さない(編集画面では、番号を保ったまま全部出して埋められるようにする) */
function shownItems<T extends Record<string, unknown>>(items: T[], editing: boolean | undefined, filled: (x: T) => boolean): { item: T; i: number }[] {
  return items.map((item, i) => ({ item, i })).filter((x) => editing || filled(x.item));
}

/** 少ない数でも左に寄らず、真ん中にそろう並べ方(カード) */
const centeredCards = "flex flex-wrap justify-center gap-4";
const cardWidth = "w-full @2xl:w-[calc(50%-8px)] @4xl:w-[calc(33.333%-11px)]";

function Reasons({ section: s, text, editing }: SectionProps<"reasons">) {
  const p = s.props;
  const items = shownItems(p.items, editing, (x) => Boolean(x.title.trim() || x.body.trim()));
  if (!items.length && !editing) return null;
  const head = (align: string) => (
    <div className={`flex flex-col gap-4 ${align}`}>
      {text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}
      {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: "max-w-2xl text-[15px] text-(--lp-muted)" })}
    </div>
  );
  const title = (i: number, value: string) => text({ sectionId: s.id, path: `items.${i}.title`, value, as: "p", className: itemTitle });
  const body = (i: number, value: string) => text({ sectionId: s.id, path: `items.${i}.body`, value, as: "p", className: itemBody });
  const empty = !p.items.length && <EmptyHint>理由はサイドバーの「内容」で追加できます</EmptyHint>;

  if (s.variant === "numbered") {
    return (
      <section className={sectionPad}>
        <div className={`${wrap} flex flex-col gap-10`}>
          {head("items-center text-center")}
          {empty}
          <ol className="mx-auto flex w-full max-w-3xl flex-col">
            {items.map(({ item: it, i }, n) => (
              <li key={i} className="grid grid-cols-[3.2em_1fr] gap-4 border-b border-(--lp-line) py-6 first:border-t">
                <span className="text-[28px] leading-none font-semibold text-(--lp-accent) tabular-nums">{pad2(n + 1)}</span>
                <div className="flex flex-col gap-2">
                  {title(i, it.title)}
                  {body(i, it.body)}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    );
  }
  if (s.variant === "split") {
    return (
      <section className={sectionPad}>
        <div className={`${wrap} grid gap-8 @3xl:grid-cols-[2fr_3fr] @3xl:gap-14`}>
          <div className="border-t-2 border-(--lp-accent) pt-5">{head("items-start text-left")}</div>
          <div className="flex flex-col gap-8 @3xl:pt-5" data-lpm-stagger>
            {empty}
            {items.map(({ item: it, i }, n) => (
              <div key={i} className="flex flex-col gap-2">
                <p className="text-[12px] leading-none font-semibold tracking-[0.2em] text-(--lp-accent)">POINT {pad2(n + 1)}</p>
                {title(i, it.title)}
                {body(i, it.body)}
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className={sectionPad}>
      <div className={`${wrap} flex flex-col gap-10`}>
        {head("items-center text-center")}
        {empty}
        <ul className={centeredCards}>
          {items.map(({ item: it, i }, n) => (
            <li key={i} className={`flex flex-col gap-3 rounded-2xl bg-(--lp-surface) p-6 @3xl:p-8 ${cardWidth}`}>
              <span className="text-[13px] leading-none font-semibold tracking-[0.2em] text-(--lp-accent) tabular-nums">{pad2(n + 1)}</span>
              {title(i, it.title)}
              {body(i, it.body)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ---- スタッフ紹介(名前・役職は「設定 → スタッフ」から) ----

function Staff({ section: s, data, text, editing }: SectionProps<"staff">) {
  const p = s.props;
  const people = staffForLp(p, data.staff);
  if (!people.length && !editing) return null;
  const cards = s.variant === "cards";
  return (
    <section className={sectionPad}>
      <div className={`${wrap} flex flex-col gap-10`}>
        <div className="flex flex-col items-center gap-4 text-center">
          {text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}
          {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: "max-w-2xl text-[15px] text-(--lp-muted)" })}
        </div>
        {!people.length && <EmptyHint>スタッフは「設定 → スタッフ」で登録すると表示されます</EmptyHint>}
        <ul className={cards ? centeredCards : "flex flex-wrap justify-center gap-x-6 gap-y-10"}>
          {people.map((m) => (
            <li
              key={m.id}
              className={cards ? `flex flex-col overflow-hidden rounded-2xl bg-(--lp-surface) ${cardWidth}` : "flex w-[calc(50%-12px)] flex-col items-center gap-3 text-center @3xl:w-[calc(33.333%-16px)] @5xl:w-[calc(25%-18px)]"}
            >
              {cards ? (
                <div className="aspect-[4/5]">{m.photo ? <Photo src={m.photo} /> : <Initial name={m.name} className="size-full text-[48px]" />}</div>
              ) : (
                <div className="size-28 overflow-hidden rounded-full @3xl:size-36">{m.photo ? <Photo src={m.photo} /> : <Initial name={m.name} className="size-full" />}</div>
              )}
              <div className={cards ? "flex flex-col gap-1.5 p-5" : "flex flex-col gap-1"}>
                <p className="text-[17px] leading-snug font-semibold">{m.name}</p>
                {m.role && <p className="text-[12px] tracking-[0.12em] text-(--lp-muted)">{m.role}</p>}
                {m.instagram && (
                  <a
                    href={instagramProfileUrl(m.instagram)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[12px] text-(--lp-accent) underline decoration-(--lp-line) underline-offset-4"
                    aria-label={`${m.name}の Instagram（@${m.instagram}）`}
                  >
                    @{m.instagram}
                  </a>
                )}
                {m.bio && <p className={`mt-1 text-[13px] leading-[1.8] whitespace-pre-line text-(--lp-muted) ${cards ? "" : "max-w-[18em]"}`}>{m.bio}</p>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ---- Google の口コミ(ビジネスプロフィールから取り込んだ口コミをカードで。Instagram・Google 連携) ----

function Stars({ n, className = "" }: { n: number; className?: string }) {
  return (
    <span className={`tracking-[0.12em] ${className}`} aria-label={`星 ${n} つ（5 段階）`}>
      <span className="text-[#e8a317]">{"★".repeat(n)}</span>
      <span className="text-(--lp-line)">{"★".repeat(Math.max(0, 5 - n))}</span>
    </span>
  );
}

const reviewMonth = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}年${d.getMonth() + 1}月`;
};

function GoogleReviews({ section: s, data, text, editing }: SectionProps<"reviews">) {
  const p = s.props;
  const g = data.googleReviews;
  const items = g ? pickReviews(g.items, p.sort, p.count) : [];
  if (!items.length && !editing) return null;
  const scroll = s.variant === "scroll";
  const card = (r: LpReview) => (
    <article className="flex h-full flex-col gap-3 rounded-2xl bg-(--lp-surface) p-6">
      <Stars n={r.stars} className="text-[15px]" />
      <p className="line-clamp-[8] text-[14px] leading-[1.9] whitespace-pre-line">{r.text}</p>
      <p className="mt-auto flex items-center justify-between gap-3 pt-2 text-[12px] text-(--lp-muted)">
        <span className="truncate">{p.showNames && r.name ? r.name : "Google のユーザー"}</span>
        <span className="shrink-0 tabular-nums">{reviewMonth(r.date)}</span>
      </p>
    </article>
  );
  return (
    <section className={sectionPad}>
      <div className={`${scroll ? "" : wrap} flex flex-col gap-8`}>
        <div className={`flex flex-col items-center gap-3 text-center ${scroll ? wrap : ""}`}>
          {text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}
          {p.showSummary && g?.average != null && (
            <p className="flex items-center gap-2 text-[15px]">
              <Stars n={Math.round(g.average)} />
              <span className="font-semibold tabular-nums">{g.average.toFixed(1)}</span>
              {g.total != null && <span className="text-(--lp-muted)">（Google の口コミ {g.total.toLocaleString()} 件）</span>}
            </p>
          )}
          {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: "max-w-2xl text-[15px] text-(--lp-muted)" })}
        </div>
        {!items.length && (
          <EmptyHint>
            {g ? "本文のある Google の口コミがまだありません。口コミが届くと、ここに並びます" : "設定 → Google 連携 で Google ビジネスプロフィールを接続すると、口コミが並びます（提供側の Google の承認が必要です）"}
          </EmptyHint>
        )}
        {items.length > 0 &&
          (scroll ? (
            <ul className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 pb-2 @3xl:px-10" data-lpm-row>
              {items.map((r) => (
                <li key={r.id} className="w-[80%] shrink-0 snap-start @3xl:w-[340px]">
                  {card(r)}
                </li>
              ))}
            </ul>
          ) : (
            <ul className={centeredCards}>
              {items.map((r) => (
                <li key={r.id} className={cardWidth}>
                  {card(r)}
                </li>
              ))}
            </ul>
          ))}
        <div className={`flex flex-col items-center gap-2 ${scroll ? wrap : ""}`}>
          {g?.url && (editing || p.linkLabel.trim()) && (
            <a href={g.url} target="_blank" rel="noopener noreferrer" className="text-[14px] font-semibold text-(--lp-accent) underline decoration-(--lp-line) underline-offset-4">
              {text({ sectionId: s.id, path: "linkLabel", value: p.linkLabel, as: "span" })}
            </a>
          )}
          {/* 出どころの表示(Google の口コミであること) */}
          {items.length > 0 && <p className="text-[11px] text-(--lp-muted)">口コミは Google より（{p.sort === "rating" ? "新しい口コミの中から評価の高い順" : "新しい順"}）</p>}
        </div>
      </div>
    </section>
  );
}

// ---- Google マップ(地図と、経路のボタン。Instagram・Google 連携) ----

function GoogleMap({ section: s, data, text, editing }: SectionProps<"map">) {
  const p = s.props;
  const { embedUrl, directionsUrl } = data.map;
  if (!embedUrl && !directionsUrl && !editing) return null;
  const pill = "inline-flex min-h-12 items-center justify-center rounded-full px-7 py-3 text-[15px] leading-tight font-semibold tracking-[0.04em] transition-opacity hover:opacity-85";
  // 行き先が無いボタンは、公開ページでは出さない(編集画面では薄く出して、文字を直せるようにする)
  const linkButton = (href: string | null, path: "directionsLabel", value: string, cls: string) => {
    if ((!href || !value.trim()) && !editing) return null;
    const label = text({ sectionId: s.id, path, value, as: "span" });
    return href ? (
      <a href={href} target="_blank" rel="noopener noreferrer" className={`${pill} ${cls}`} data-lp-btn>
        {label}
      </a>
    ) : (
      <span className={`${pill} ${cls} opacity-45`} title="行き先が未設定のため、お客様には表示されないボタンです">
        {label}
      </span>
    );
  };
  const buttons = (
    <div className={`flex flex-wrap gap-3 ${s.variant === "split" ? "" : "justify-center"}`}>
      {linkButton(directionsUrl, "directionsLabel", p.directionsLabel, "bg-(--lp-accent) text-(--lp-accent-fg)")}
    </div>
  );
  const heading = text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 });
  const address = p.showAddress && data.shop.address.trim() ? <p className="text-[15px] leading-relaxed whitespace-pre-line">{data.shop.address}</p> : null;
  const note = text({ sectionId: s.id, path: "note", value: p.note, as: "p", className: "text-[14px] leading-relaxed text-(--lp-muted)" });
  const hint =
    editing && !embedUrl ? (
      <EmptyHint>{directionsUrl ? "地図の埋め込みは提供側の設定がまだのため、公開ページには経路のボタンだけが出ます" : "設定 → 店舗・営業時間 で住所を入れると、地図と経路のボタンが出ます"}</EmptyHint>
    ) : null;
  const map = (cls: string) => hint ?? <MapFrame data={data} className={`w-full overflow-hidden rounded-2xl ${cls}`} />;

  if (s.variant === "split") {
    return (
      <section className={sectionPad}>
        <div className={`${wrap} grid items-center gap-8 @3xl:grid-cols-[2fr_3fr] @3xl:gap-12`}>
          <div className="flex flex-col gap-4">
            {heading}
            <p className="text-[15px] text-(--lp-muted)">{data.shop.name}</p>
            {address}
            {note}
            {buttons}
          </div>
          {map("aspect-[4/3]")}
        </div>
      </section>
    );
  }
  if (s.variant === "card") {
    return (
      <section className={sectionPad}>
        <div className={wrap}>
          <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 rounded-3xl bg-(--lp-surface) px-6 py-10 text-center @3xl:px-12 @3xl:py-14">
            {heading}
            {map("aspect-[4/3] @3xl:aspect-[16/9]")}
            {address}
            {note}
            {buttons}
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className={sectionPad}>
      <div className={`${wrap} flex flex-col items-center gap-6 text-center`}>
        {heading}
        {map("aspect-[4/3] @3xl:aspect-[21/9]")}
        {address}
        {note}
        {buttons}
      </div>
    </section>
  );
}

// ---- Instagram(接続した Instagram の新しい投稿。Instagram・Google 連携) ----

function Instagram({ section: s, data, text, editing }: SectionProps<"instagram">) {
  const p = s.props;
  const ig = data.instagram;
  const posts = (ig?.posts ?? []).slice(0, p.count);
  // 投稿が無くても、アカウント名があれば「フォロー」のボタンだけの帯として出す(接続しない使い方)
  const followOnly = Boolean(ig) && p.showButton && p.buttonLabel.trim() !== "";
  if (!posts.length && !editing && !followOnly) return null;
  const scroll = s.variant === "scroll";
  const tile = (post: (typeof posts)[number]) => (
    <a href={post.permalink} target="_blank" rel="noopener noreferrer" className="block aspect-square overflow-hidden rounded-xl bg-(--lp-surface)" aria-label={post.alt ? `Instagram の投稿: ${post.alt}` : "Instagram の投稿"}>
      {/* eslint-disable-next-line @next/next/no-img-element -- 取り込んだ写真をそのまま出す */}
      <img src={post.src} alt={post.alt} loading="lazy" className="size-full object-cover transition-transform duration-300 hover:scale-[1.03]" />
    </a>
  );
  return (
    <section className={sectionPad}>
      <div className={`${scroll ? "" : wrap} flex flex-col gap-8`}>
        <div className={`flex flex-col items-center gap-3 text-center ${scroll ? wrap : ""}`}>
          {text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}
          {ig && <p className="text-[14px] text-(--lp-muted)">@{ig.username}</p>}
          {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: "max-w-2xl text-[15px] text-(--lp-muted)" })}
        </div>
        {!posts.length && editing && (
          <EmptyHint>
            {ig?.connected
              ? "Instagram の投稿を取り込むと、ここに並びます（設定 → Instagram 連携 で「今すぐ取り込む」）"
              : ig
                ? "投稿を並べるには、設定 → Instagram 連携 で Instagram を接続してください（いまはフォローのボタンだけが出ます）"
                : "設定 → Instagram 連携 でアカウント名を入れるか接続すると、ここに出ます"}
          </EmptyHint>
        )}
        {posts.length > 0 &&
          (scroll ? (
            <ul className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 pb-2 @3xl:px-10" data-lpm-row>
              {posts.map((post) => (
                <li key={post.id} className="w-[60%] shrink-0 snap-start @3xl:w-[280px]">
                  {tile(post)}
                </li>
              ))}
            </ul>
          ) : (
            <ul className="grid grid-cols-3 gap-1.5 @3xl:gap-3">
              {posts.map((post) => (
                <li key={post.id}>{tile(post)}</li>
              ))}
            </ul>
          ))}
        {ig && p.showButton && (editing || p.buttonLabel.trim()) && (
          <div className={`flex justify-center ${scroll ? wrap : ""}`}>
            <a
              href={ig.profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-(--lp-accent) px-8 py-3 text-[15px] leading-tight font-semibold tracking-[0.06em] text-(--lp-accent) transition-opacity hover:opacity-85"
              data-lp-btn
            >
              {text({ sectionId: s.id, path: "buttonLabel", value: p.buttonLabel, as: "span" })}
            </a>
          </div>
        )}
      </div>
    </section>
  );
}

// ---- ギャラリー ----

function Gallery({ section: s, text, editing }: SectionProps<"gallery">) {
  const p = s.props;
  if (!p.images.length && !editing) return null;
  const caption = (i: number, value: string) => text({ sectionId: s.id, path: `images.${i}.caption`, value, as: "p", className: "mt-2 text-[12px] leading-snug text-(--lp-muted)" });
  const scroll = s.variant === "scroll";
  return (
    <section className={sectionPad}>
      <div className={`${scroll ? "w-full" : wrap} flex flex-col gap-10`}>
        <div className={`${scroll ? wrap : ""} flex flex-col items-center gap-4 text-center`}>
          {text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}
          {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: "max-w-2xl text-[15px] text-(--lp-muted)" })}
        </div>
        {!p.images.length && (
          <div className={scroll ? wrap : ""}>
            <EmptyHint>写真はサイドバーの「内容」で追加できます</EmptyHint>
          </div>
        )}
        {scroll ? (
          <ul className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 pb-2 @3xl:px-10" data-lpm-row>
            {p.images.map((im, i) => (
              <li key={i} className="w-[72%] shrink-0 snap-start @3xl:w-[340px]">
                <div className="aspect-[4/5] overflow-hidden rounded-2xl">
                  <Photo src={im.src} />
                </div>
                {caption(i, im.caption)}
              </li>
            ))}
          </ul>
        ) : (
          <ul className="flex flex-wrap justify-center gap-2 @3xl:gap-3">
            {p.images.map((im, i) => (
              <li key={i} className="w-[calc(50%-4px)] @3xl:w-[calc(33.333%-8px)]">
                <div className="aspect-square overflow-hidden rounded-xl">
                  <Photo src={im.src} />
                </div>
                {caption(i, im.caption)}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

// ---- お客様の声(実際のご感想だけ。見本の声は入れない) ----

function Voices({ section: s, text, editing }: SectionProps<"voices">) {
  const p = s.props;
  const items = shownItems(p.items, editing, (x) => Boolean(x.text.trim()));
  if (!items.length && !editing) return null;
  const quote = (i: number, value: string) => text({ sectionId: s.id, path: `items.${i}.text`, value, as: "p", className: "text-[15px] leading-[1.9]" });
  const who = (i: number, name: string, attribute: string) => (
    <p className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
      {text({ sectionId: s.id, path: `items.${i}.name`, value: name, as: "span", className: "font-semibold" })}
      {text({ sectionId: s.id, path: `items.${i}.attribute`, value: attribute, as: "span", className: "text-(--lp-muted)" })}
    </p>
  );
  return (
    <section className={`${sectionPad} bg-(--lp-surface)`}>
      <div className={`${wrap} flex flex-col gap-10`}>
        {text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: `${h2} text-center` })}
        {!p.items.length && <EmptyHint>実際にいただいたご感想を、ご本人の了承を得て、サイドバーの「内容」で追加してください</EmptyHint>}
        {s.variant === "bubbles" ? (
          <ul className="mx-auto flex w-full max-w-3xl flex-col gap-8">
            {items.map(({ item: v, i }) => (
              <li key={i} className={`flex items-end gap-3 ${i % 2 ? "flex-row-reverse text-right" : ""}`}>
                <Initial name={v.name} className="size-11 shrink-0 rounded-full bg-(--lp-bg) text-[16px]" />
                <div className="flex max-w-[85%] flex-col gap-2">
                  <div className={`rounded-3xl bg-(--lp-bg) px-5 py-4 text-left ${i % 2 ? "rounded-br-md" : "rounded-bl-md"}`}>{quote(i, v.text)}</div>
                  <div className={i % 2 ? "self-end" : ""}>{who(i, v.name, v.attribute)}</div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <ul className={centeredCards}>
            {items.map(({ item: v, i }) => (
              <li key={i} className={`flex flex-col gap-4 rounded-2xl bg-(--lp-bg) p-6 ${cardWidth}`}>
                <span className="text-[40px] leading-[0.6] text-(--lp-accent)" aria-hidden>
                  “
                </span>
                {quote(i, v.text)}
                <div className="mt-auto border-t border-(--lp-line) pt-3">{who(i, v.name, v.attribute)}</div>
              </li>
            ))}
          </ul>
        )}
        {text({ sectionId: s.id, path: "note", value: p.note, as: "p", className: "text-center text-[12px] text-(--lp-muted)" })}
      </div>
    </section>
  );
}

// ---- キャンペーン(自由に書く告知 + 「プロモーション」のセット価格) ----

function Campaign({ section: s, data, text, editing }: SectionProps<"campaign">) {
  const p = s.props;
  const promos = p.showPromotions ? data.promotions.filter((x) => !p.hiddenPromotionIds.includes(x.id)) : [];
  const banner = s.variant === "banner";
  const muted = banner ? "opacity-85" : "text-(--lp-muted)";
  const list = (
    <>
      {promos.length > 0 && (
        <ul className="flex w-full flex-col gap-2 text-left">
          {promos.map((x) => (
            <li key={x.id} className={`flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl px-5 py-4 ${banner ? "bg-(--lp-accent-fg) text-(--lp-fg)" : "bg-(--lp-bg)"}`}>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold">{x.name}</p>
                <p className="text-[12px] text-(--lp-muted)">{x.menuText}</p>
              </div>
              <p className="flex items-baseline gap-2 tabular-nums">
                {x.regularPrice > x.setPrice && <span className="text-[13px] text-(--lp-muted) line-through">{yen(x.regularPrice)}</span>}
                <span className="text-[20px] font-semibold text-(--lp-accent)">{yen(x.setPrice)}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
      {editing && p.showPromotions && !data.promotions.length && (
        <p className={`text-[13px] ${muted}`}>（いま使えるプロモーションはありません。「プロモーション」で作ると、ここに自動で出ます）</p>
      )}
    </>
  );
  const copy = (align: string) => (
    <div className={`flex w-full flex-col gap-4 ${align}`}>
      {text({ sectionId: s.id, path: "eyebrow", value: p.eyebrow, as: "p", className: `text-[12px] leading-none font-semibold tracking-[0.28em] ${banner ? "opacity-80" : "text-(--lp-accent)"}` })}
      {text({ sectionId: s.id, path: "title", value: p.title, as: "h2", className: `text-[clamp(24px,5cqw,40px)] leading-[1.35] font-semibold tracking-[0.03em] ${balance}` })}
      {text({ sectionId: s.id, path: "period", value: p.period, as: "p", className: `inline-block self-auto rounded-full border px-4 py-1 text-[13px] ${banner ? "border-(--lp-accent-fg)/50" : "border-(--lp-line)"}` })}
      {text({ sectionId: s.id, path: "body", value: p.body, as: "p", className: `max-w-xl text-[15px] leading-[1.9] ${muted}` })}
      {list}
      <Button button={p.button} data={data} tone={banner ? "invert" : "accent"} sectionId={s.id} text={text} editing={editing} />
    </div>
  );
  if (s.variant === "image") {
    return (
      <section className={sectionPad}>
        <div className={`${wrap} grid items-center gap-8 @3xl:grid-cols-2 @3xl:gap-14`}>
          <div className="aspect-[4/3] overflow-hidden rounded-2xl @3xl:aspect-square">
            <Photo src={p.image} editing={editing} />
          </div>
          {copy("items-start text-left")}
        </div>
      </section>
    );
  }
  if (s.variant === "card") {
    return (
      <section className={sectionPad}>
        <div className={wrap}>
          <div className="mx-auto flex max-w-3xl flex-col items-center rounded-3xl border-2 border-(--lp-accent) bg-(--lp-surface) px-6 py-12 text-center @3xl:px-14">{copy("items-center text-center")}</div>
        </div>
      </section>
    );
  }
  return (
    <section className="bg-(--lp-accent) text-(--lp-accent-fg)">
      <div className={`${wrap} mx-auto flex max-w-3xl flex-col items-center py-16 text-center @3xl:py-20`}>{copy("items-center text-center")}</div>
    </section>
  );
}

// ---- よくある質問 ----

function Faq({ section: s, text, editing }: SectionProps<"faq">) {
  const p = s.props;
  const items = shownItems(p.items, editing, (x) => Boolean(x.q.trim()));
  if (!items.length && !editing) return null;
  const q = (i: number, value: string) => text({ sectionId: s.id, path: `items.${i}.q`, value, as: "span", className: "text-[15px] leading-relaxed font-semibold" });
  const a = (i: number, value: string) => text({ sectionId: s.id, path: `items.${i}.a`, value, as: "p", className: "text-[14px] leading-[1.9] text-(--lp-muted)" });
  const mark = (c: string, accent: boolean) => (
    <span className={`mt-0.5 shrink-0 text-[15px] leading-relaxed font-semibold ${accent ? "text-(--lp-accent)" : "text-(--lp-muted)"}`} aria-hidden>
      {c}
    </span>
  );
  return (
    <section className={sectionPad}>
      <div className={`${wrap} flex flex-col gap-10`}>
        {text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: `${h2} text-center` })}
        {!p.items.length && <EmptyHint>質問はサイドバーの「内容」で追加できます</EmptyHint>}
        <div className="mx-auto flex w-full max-w-3xl flex-col" data-lpm-stagger>
          {items.map(({ item: it, i }) =>
            // 開いて読むデザインは、公開ページでは押すと開く。編集画面では、文字を直せるよう開いたまま出す
            s.variant === "accordion" && !editing ? (
              <details key={i} className="group border-b border-(--lp-line) first:border-t">
                <summary className="flex cursor-pointer list-none items-start gap-3 py-5 [&::-webkit-details-marker]:hidden">
                  {mark("Q", true)}
                  <span className="flex-1">{q(i, it.q)}</span>
                  <span className="mt-1 text-(--lp-muted) transition-transform group-open:rotate-45" aria-hidden>
                    ＋
                  </span>
                </summary>
                <div className="flex gap-3 pb-5">
                  {mark("A", false)}
                  <div className="flex-1">{a(i, it.a)}</div>
                </div>
              </details>
            ) : (
              <div key={i} className="flex flex-col gap-3 border-b border-(--lp-line) py-5 first:border-t">
                <div className="flex gap-3">
                  {mark("Q", true)}
                  <span className="flex-1">{q(i, it.q)}</span>
                </div>
                <div className="flex gap-3">
                  {mark("A", false)}
                  <div className="flex-1">{a(i, it.a)}</div>
                </div>
              </div>
            ),
          )}
        </div>
      </div>
    </section>
  );
}

// ---- 振り分け ----

export function LpSectionView({ section, data, text, editing = false }: { section: LpSection; data: LpData; text: LpTextRender; editing?: boolean }) {
  switch (section.type) {
    case "hero":
      return <Hero section={section} data={data} text={text} editing={editing} />;
    case "concept":
      return <Concept section={section} data={data} text={text} editing={editing} />;
    case "menu":
      return <Menu section={section} data={data} text={text} editing={editing} />;
    case "access":
      return <Access section={section} data={data} text={text} editing={editing} />;
    case "cta":
      return <Cta section={section} data={data} text={text} editing={editing} />;
    case "reasons":
      return <Reasons section={section} data={data} text={text} editing={editing} />;
    case "staff":
      return <Staff section={section} data={data} text={text} editing={editing} />;
    case "gallery":
      return <Gallery section={section} data={data} text={text} editing={editing} />;
    case "voices":
      return <Voices section={section} data={data} text={text} editing={editing} />;
    case "campaign":
      return <Campaign section={section} data={data} text={text} editing={editing} />;
    case "faq":
      return <Faq section={section} data={data} text={text} editing={editing} />;
    case "instagram":
      return <Instagram section={section} data={data} text={text} editing={editing} />;
    case "map":
      return <GoogleMap section={section} data={data} text={text} editing={editing} />;
    case "reviews":
      return <GoogleReviews section={section} data={data} text={text} editing={editing} />;
  }
}

/** ページの最後に必ず出す店名・住所・電話 */
export function LpFooter({ data }: { data: LpData }) {
  const { shop } = data;
  return (
    <footer className="border-t border-(--lp-line) px-6 py-10 text-center text-[12px] leading-relaxed text-(--lp-muted)">
      <p className="text-[14px] font-semibold tracking-[0.1em] text-(--lp-fg)">{shop.name}</p>
      {shop.address.trim() && <p className="mt-2 whitespace-pre-line">{shop.address}</p>}
      {shop.phone.trim() && <p className="tabular-nums">TEL {shop.phone}</p>}
      <p className="mt-4">© {shop.name}</p>
    </footer>
  );
}
