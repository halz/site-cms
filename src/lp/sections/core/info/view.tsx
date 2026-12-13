// 基本情報の表(項目名: 内容)。店舗情報(住所・電話・営業時間・定休日)を自動で先頭に入れられる。
// 行の数で並べ方を決める(1 行は大きな面 / 2〜3 行は幅 560 / 4 行以上は幅 760。2 カラムは 4 行以上で左右に割る)。空の行は公開ページでは出さない
import type { ReactNode } from "react";
import type { LpSources } from "@/lp/core/doc";
import { safeUrl } from "@/lp/core/kit";
import { splitPhone } from "@/lp/core/phone";
import { minToHm } from "@/lp/host/format";
import { EmptyHint, itemAttrs, LEGACY_LOOK, type LpLook, MapFrame, SectionHead, sectionPad, type SectionProps, wrap } from "@/lp/ui/section-kit";
import type { InfoKind, InfoRow } from "./def";

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];
const TEL = (v: string) => v.replace(/[^\d+]/g, "");
/** 電話番号に補足(「(受付は…)」など)が続くとき、番号の部分だけ途中で折り返さず、補足は番号のうしろに文として流す。補足がなければ文字のまま(HTML は変えない)。
 *  リンクは横並びの箱(44px の押せる範囲)なので、番号と補足は 1 つの箱にまとめて入れる(そのままだと、番号と補足が 2 列に並んで補足が細く折れる) */
function phoneText(v: string): ReactNode {
  const sp = splitPhone(v);
  if (!sp) return v;
  return (
    <span>
      {/* 番号は、空白で区切った一つ一つを途中で折り返さない(「+81 (0)3-1234-5678」は、幅が足りなければ空白のところで折れる。ハイフンの途中では折れない) */}
      {sp.head.split(/(\s+)/).map((part, i) => (i % 2 || !part ? part : <span key={i} className="whitespace-nowrap">{part}</span>))}
      {(/^\s/.test(sp.rest) ? "" : " ") + sp.rest}
    </span>
  );
}
const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** attrs = 編集画面の項目の印(自分で足した行だけ。店舗情報から自動で入る行には付けない) */
type Line = { key: string; label: ReactNode; value: ReactNode; empty: boolean; tel: boolean; attrs?: ReturnType<typeof itemAttrs> };
const linkClass = "underline decoration-(--lp-line) underline-offset-4";

/** 「設定 → 店舗情報」から自動で入る行(空の項目は出ない) */
function shopLines(data: Pick<LpSources, "shop">, k: LpLook): Line[] {
  const { shop } = data;
  const tel = TEL(shop.phone);
  const closed = [...shop.closedWeekdays].sort((a, b) => a - b).map((d) => WEEKDAYS[d]).filter(Boolean);
  const line = (key: string, label: string, value: ReactNode, isTel = false): Line => ({ key, label, value, empty: false, tel: isTel });
  return [
    ...(shop.address.trim() ? [line("address", "住所", <span key="a" className="whitespace-pre-line">{shop.address}</span>)] : []),
    ...(tel ? [line("tel", "電話", <a key="t" href={`tel:${tel}`} className={`${linkClass} tabular-nums${k.cls("lp-time")}`}>{phoneText(shop.phone)}</a>, true)] : []),
    line("hours", "営業時間", <span key="h" className={`tabular-nums${k.cls("lp-time")}`}>{minToHm(shop.openMin)}〜{minToHm(shop.closeMin)}</span>),
    ...(closed.length ? [line("closed", "定休日", `${closed.join("・")}曜日`)] : []),
  ];
}

/** 値を、種類に合わせてリンクにする(編集画面では文字を直せるよう、リンクにしない) */
function withLink(kind: InfoKind, value: string, node: ReactNode, editing: boolean, k: LpLook): ReactNode {
  if (editing) return node;
  const v = value.trim();
  if (kind === "tel" && TEL(v)) return <a href={`tel:${TEL(v)}`} className={`${linkClass} tabular-nums${k.cls("lp-time")}`}>{node}</a>;
  if (kind === "mail" && MAIL.test(v)) return <a href={`mailto:${v}`} className={linkClass}>{node}</a>;
  if (kind === "url" && safeUrl(v)) return <a href={safeUrl(v)} target="_blank" rel="noopener noreferrer" className={linkClass}>{node}</a>;
  return node;
}

export function Info({ section: s, data, text, editing = false, look: k = LEGACY_LOOK }: SectionProps<"info">) {
  const p = s.props;
  const custom = p.rows.map((row, i) => ({ row, i })).filter((x) => editing || x.row.value.trim());
  const lines: Line[] = [
    ...(p.shopRows ? shopLines(data, k) : []),
    ...custom.map(({ row, i }: { row: InfoRow; i: number }): Line => ({
      key: `r${i}`,
      // 項目名が空で値がある行は、値だけを表の全幅に出す(公開ページ)
      label: text({ sectionId: s.id, path: `rows.${i}.label`, value: row.label, as: "span" }),
      value: withLink(row.kind, row.value, text({ sectionId: s.id, path: `rows.${i}.value`, value: row.value, as: "span", className: row.kind === "tel" ? `tabular-nums${k.cls("lp-time")}` : "" }), editing, k),
      empty: !row.label.trim() && !editing,
      tel: row.kind === "tel",
      attrs: itemAttrs(editing, "rows", i, "項目"),
    })),
  ];
  // 並ぶ行の数(total)と、表の形を決める行の数(n): 新方式の n は「公開ページに出る行の数」(core/rhythm.ts の counts。編集画面で打っている間は固定)。従来方式は total のまま。
  // 1 行だけの大きな表示は、行が 1 つだけ並ぶとき(total が 1)に限る(編集画面で、空の行を消さない)
  const total = lines.length;
  const n = k.styled ? (k.counts?.[0] ?? (p.shopRows ? shopLines(data, k).length : 0) + p.rows.filter((r) => r.value.trim()).length) : total;
  const single1 = n === 1 && total === 1;
  if (!total && !editing) return null;
  const head = <SectionHead sectionId={s.id} text={text} eyebrow={p.eyebrow} autoEyebrow="INFO" heading={p.heading} lead={p.lead} editing={editing} look={k} />;
  const noteNode = text({ sectionId: s.id, path: "note", value: p.note, as: "p", className: "text-[13px] leading-[1.8] text-(--lp-muted)" });
  const empty = !total && <EmptyHint list="rows">項目はまだありません</EmptyHint>;

  const table = (ls: Line[], extra = "") => (
    <dl className={`border-t-2 border-(--lp-fg) ${extra}`}>
      {ls.map((l) => (
        <div key={l.key} className="grid grid-cols-[7.5em_1fr] gap-x-4 border-b border-(--lp-line) py-4 text-[15px] leading-[1.8] @3xl:grid-cols-[9em_1fr]" {...k.at("row")} {...l.attrs}>
          {l.empty ? null : <dt className="text-(--lp-muted)">{l.label}</dt>}
          <dd className={`${l.empty ? "col-span-2" : ""} ${l.tel ? "text-[17px] font-semibold" : ""}`}>{l.value}</dd>
        </div>
      ))}
    </dl>
  );
  // 1 行だけ: 項目名を小さく上に、値を大きく、面に入れる
  const single = (l: Line) => (
    <div className="flex flex-col gap-1 rounded-2xl bg-(--lp-surface) px-6 py-8 text-center" {...k.at("card")} {...l.attrs}>
      {!l.empty && <p className="text-[13px] text-(--lp-muted)">{l.label}</p>}
      <p className="text-[clamp(18px,3.4cqw,26px)] leading-snug font-semibold">{l.value}</p>
    </div>
  );
  const narrow = n <= 3 ? "max-w-[560px]" : "max-w-[760px]";

  if (s.variant === "panel") {
    const tel = TEL(data.shop.phone);
    const hasMap = Boolean(data.map.embedUrl);
    // 面: 地図があれば地図。無ければ、図形の地図と電話番号
    const panel = hasMap ? (
      <MapFrame data={data} className="aspect-[4/3] w-full overflow-hidden rounded-2xl @3xl:aspect-auto @3xl:h-full @3xl:min-h-64" look={k} />
    ) : (
      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 overflow-hidden rounded-2xl bg-(--lp-surface) px-6 text-(--lp-muted) @3xl:aspect-auto @3xl:h-full @3xl:min-h-64" {...k.at("flush")}>
        <svg viewBox="0 0 120 80" className="h-20 w-30" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" aria-hidden>
          <path d="M6 62 C30 50 38 70 62 56 S100 40 114 46" />
          <path d="M20 10 L34 74 M70 6 L84 70" opacity=".5" />
          <path d="M60 12a9 9 0 0 1 9 9c0 8-9 17-9 17s-9-9-9-17a9 9 0 0 1 9-9z" />
          <circle cx="60" cy="21" r="3" />
        </svg>
        {tel && (
          <a href={`tel:${tel}`} className={`text-[clamp(20px,3.6cqw,28px)] font-semibold tracking-[0.04em] text-(--lp-fg) tabular-nums${k.cls("lp-time")}`}>
            {data.shop.phone}
          </a>
        )}
      </div>
    );
    return (
      <section className={sectionPad} {...k.at("sec")}>
        <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
          {head}
          {empty}
          {total > 0 && (
            <div className="grid gap-8 @3xl:grid-cols-2 @3xl:gap-12">
              <div className="flex flex-col gap-4">
                {single1 ? single(lines[0]) : table(lines)}
                {noteNode}
              </div>
              <div className="flex flex-col gap-3">
                {panel}
                {data.map.directionsUrl && (
                  <a href={data.map.directionsUrl} target="_blank" rel="noopener noreferrer" className="self-start text-[14px] font-semibold text-(--lp-accent) underline decoration-(--lp-line) underline-offset-4">
                    Google マップで経路を見る →
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    );
  }

  // 表 / 2 カラム(4 行以上で、前半・後半に割る。前半を多く)
  const split = s.variant === "columns" && n >= 4 && total >= 2;
  const half = Math.ceil(total / 2);
  return (
    <section className={sectionPad} {...k.at("sec")}>
      <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
        {head}
        {empty}
        {total > 0 && (
          <div className={`mx-auto flex w-full flex-col gap-4 ${split ? "max-w-5xl" : narrow}`}>
            {single1 ? (
              single(lines[0])
            ) : split ? (
              <div className="grid @3xl:grid-cols-2 @3xl:gap-x-14">
                {table(lines.slice(0, half))}
                {table(lines.slice(half), "border-t-0 @3xl:border-t-2")}
              </div>
            ) : (
              table(lines)
            )}
            {noteNode}
          </div>
        )}
      </div>
    </section>
  );
}
