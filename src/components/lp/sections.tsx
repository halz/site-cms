// LP のセクション(種類 × デザイン案)。フックは使わない(サーバーでもブラウザでも描ける)。
// 色は LpView が渡す CSS 変数(--lp-*)、幅の切り替えはコンテナクエリ(@3xl: = 枠の幅 768px 以上)。
import type { ReactNode } from "react";
import { type LpButton, type LpData, type LpSection, type LpSectionOf, resolveButton } from "@/lib/domain/lp";
import { yen } from "@/lib/domain/report";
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
    <a href={link.href} {...(link.external ? { target: "_blank", rel: "noopener noreferrer" } : {})} className={`${cls} transition-opacity hover:opacity-85`}>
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
      <div className={`flex flex-col gap-5 ${align}`}>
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
            <div className="absolute inset-0 -z-20">
              <Photo src={p.image} />
            </div>
            <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(0_0_0/0.62),rgb(0_0_0/0.18)_60%,rgb(0_0_0/0.05))]" aria-hidden />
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
          <div className="flex items-center px-6 py-16 @3xl:px-12 @3xl:py-20">{copy("items-start text-left")}</div>
          <div className="aspect-[4/3] @3xl:aspect-auto">
            <Photo src={p.image} editing={editing} />
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="relative isolate overflow-hidden bg-(--lp-surface)">
      {p.image && (
        <>
          <div className="absolute inset-0 -z-20">
            <Photo src={p.image} />
          </div>
          <div className="absolute inset-0 -z-10 bg-(--lp-bg)/75" aria-hidden />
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
            <span className="h-px w-12 bg-(--lp-accent)" aria-hidden />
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
        <span className="h-px w-12 bg-(--lp-accent)" aria-hidden />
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

function Access({ section: s, data, text }: SectionProps<"access">) {
  const p = s.props;
  const rows = shopRows(data, p.showHours);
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
