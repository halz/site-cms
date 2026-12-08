// 料金・メニュー表(カテゴリごとの品名・価格)。
// 一覧 / 2 段組: 列の数は行の総数で決める(1 行は面に入れる / 2〜3 行は 1 列 / 4 行以上は 2 段組)。写真つき: カテゴリごとの行の数で決める
// (1 行は幅 560 の 1 枚 / 2 行は 2 列 / 3 行は 3 列 / 4 行以上は 2 列。1 行だけのカテゴリが、細いカードと大きな空きにならないように)。空の行・カテゴリは公開ページでは出さない。
// 色は --lp-*、余白は他のセクションと同じ(sectionPad)。スタイルがあるページ(新方式)では、役割の印(look)から lp-style.css が値をトークンで決める
import type { ReactNode } from "react";
import { EmptyHint, itemAttrs, LEGACY_LOOK, type LpLook, Photo, SectionHead, sectionPad, type SectionProps, shownItems, wrap } from "@/lp/ui/section-kit";
import type { PriceCategory, PriceRow } from "./def";

type Text = SectionProps<"price">["text"];
type Shown = { cat: PriceCategory; ci: number; rows: { row: PriceRow; ri: number }[] };

const TAX_TEXT = { incl: "表示価格はすべて税込です", excl: "表示価格はすべて税別です" } as const;

/** 公開ページでは、品名の空の行・行の無いカテゴリを除く(編集画面では全部出す) */
function shownCategories(cats: PriceCategory[], editing: boolean): Shown[] {
  return cats
    .map((cat, ci) => ({ cat, ci, rows: shownItems(cat.rows, editing, (r) => Boolean(r.name.trim())).map(({ item, i }) => ({ row: item, ri: i })) }))
    .filter((c) => editing || c.rows.length > 0);
}

function Tag({ children, look: k }: { children: ReactNode; look: LpLook }) {
  return (
    <span className="shrink-0 rounded-full border border-(--lp-accent) px-2 py-0.5 text-[11px] leading-none font-semibold text-(--lp-accent)" {...k.at("chip")}>
      {children}
    </span>
  );
}

/** 価格の表示(価格・「〜」・単位)。価格が空の行(公開ページ)は何も出さない */
function PriceText({ sectionId, text, row, path, editing, look: k }: { sectionId: string; text: Text; row: PriceRow; path: string; editing: boolean; look: LpLook }) {
  if (!row.price.trim() && !editing) return null;
  return (
    <span className={`flex shrink-0 items-baseline gap-1 text-[17px] leading-snug font-semibold tabular-nums${k.cls("lp-latin")}`}>
      {text({ sectionId, path: `${path}.price`, value: row.price, as: "span" })}
      {row.from && <span className="text-[13px]">〜</span>}
      {row.unit.trim() && <span className="text-[12px] font-normal text-(--lp-muted)">/ {row.unit}</span>}
    </span>
  );
}

/** 品名の下の 1 行(所要時間・説明) */
function Meta({ sectionId, text, row, path, editing }: { sectionId: string; text: Text; row: PriceRow; path: string; editing: boolean }) {
  if (!editing && !row.duration.trim() && !row.desc.trim()) return null;
  return (
    <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[13px] leading-[1.7] text-(--lp-muted)">
      {text({ sectionId, path: `${path}.duration`, value: row.duration, as: "span", className: "tabular-nums" })}
      {text({ sectionId, path: `${path}.desc`, value: row.desc, as: "span" })}
    </div>
  );
}

function CategoryHead({ sectionId, text, c, editing, look: k }: { sectionId: string; text: Text; c: Shown; editing: boolean; look: LpLook }) {
  if (!editing && !c.cat.name.trim() && !c.cat.note.trim()) return null;
  return (
    <div className="mb-1 flex flex-wrap items-baseline gap-x-3 border-b-2 border-(--lp-fg) pb-2">
      {text({ sectionId, path: `categories.${c.ci}.name`, value: c.cat.name, as: "p", className: `text-[16px] leading-snug font-semibold tracking-[0.06em]${k.cls("lp-h3")}` })}
      {text({ sectionId, path: `categories.${c.ci}.note`, value: c.cat.note, as: "p", className: "text-[13px] text-(--lp-muted)" })}
    </div>
  );
}

export function Price({ section: s, text, editing = false, look: k = LEGACY_LOOK }: SectionProps<"price">) {
  const p = s.props;
  const cats = shownCategories(p.categories, editing);
  const total = cats.reduce((n, c) => n + c.rows.length, 0);
  if (!total && !editing) return null;
  const tax = p.taxLabel === "none" ? null : TAX_TEXT[p.taxLabel];
  const head = (
    <div className="flex flex-col items-center gap-4" {...k.at("start")}>
      <SectionHead sectionId={s.id} text={text} eyebrow={p.eyebrow} autoEyebrow="PRICE" heading={p.heading} lead={p.lead} editing={editing} look={k} />
      {tax && <p className="text-[13px] font-semibold text-(--lp-accent)">{tax}</p>}
    </div>
  );
  const empty = !p.categories.length && <EmptyHint list="categories">カテゴリはまだありません</EmptyHint>;
  const footnote = text({ sectionId: s.id, path: "footnote", value: p.footnote, as: "p", className: "text-[13px] leading-[1.8] text-(--lp-muted)" });
  const rowPath = (c: Shown, r: { ri: number }) => `categories.${c.ci}.rows.${r.ri}`;

  if (s.variant === "photo") {
    // 写真つき 1 行: 行ごとのカードを格子に並べる(写真が無い行は無地の面)。列の数はカテゴリごとの行の数で決める
    const gridOf = (n: number) => (n === 1 ? "mx-auto w-full max-w-[560px]" : n === 3 ? "@3xl:grid-cols-3" : "@3xl:grid-cols-2");
    const narrow = total <= 1 ? "mx-auto w-full max-w-[560px]" : "";
    return (
      <section className={sectionPad} {...k.at("sec")}>
        <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
          {head}
          {empty}
          {/* 編集画面だけ、カテゴリの間・下に「＋ 追加」(重ね描き)が入る余白を取る(公開ページ・プレビューの見た目は変えない) */}
          <div className={editing ? "flex flex-col gap-16 pb-28" : "flex flex-col gap-10"}>
            {cats.map((c) => (
              <div key={c.ci} className={`flex flex-col gap-4 ${c.rows.length === 1 ? gridOf(1) : ""}`} {...itemAttrs(editing, "categories", c.ci, "カテゴリ")}>
                {(editing || c.cat.name.trim() || c.cat.note.trim()) && <CategoryHead sectionId={s.id} text={text} c={c} editing={editing} look={k} />}
                <div className={`grid grid-cols-1 gap-4 ${c.rows.length === 1 ? "" : gridOf(c.rows.length)}`}>
                  {c.rows.map((r) => (
                    <div key={r.ri} className="flex items-start gap-4 rounded-2xl bg-(--lp-surface) p-4" {...k.at("card")} {...itemAttrs(editing, `categories.${c.ci}.rows`, r.ri, "品目")}>
                      <div className="size-[72px] shrink-0 overflow-hidden rounded-xl @3xl:size-[88px]" {...k.at("img")}>
                        <Photo src={r.row.photo} editing={editing} path={`${rowPath(c, r)}.photo`} label={`${r.ri + 1} 行目`} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                            {text({ sectionId: s.id, path: `${rowPath(c, r)}.name`, value: r.row.name, as: "p", className: `text-[16px] leading-snug font-semibold${k.cls("lp-strong")}` })}
                            {r.row.tag.trim() && <Tag look={k}>{r.row.tag}</Tag>}
                          </div>
                          <PriceText sectionId={s.id} text={text} row={r.row} path={rowPath(c, r)} editing={editing} look={k} />
                        </div>
                        <Meta sectionId={s.id} text={text} row={r.row} path={rowPath(c, r)} editing={editing} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {footnote && <div className={`${narrow} text-center${k.cls("lp-aligned")}`}>{footnote}</div>}
        </div>
      </section>
    );
  }

  // 一覧 / 2 段組: 品名 ……… 価格。行が 1 つだけなら面に入れる(1 行だけの線は薄いため)
  const twoCols = s.variant === "columns" && total >= 4 && (cats.length >= 2 || total >= 6);
  const byCategory = twoCols && cats.length >= 2;
  const single = total === 1;
  const li = (c: Shown, r: { row: PriceRow; ri: number }) => (
    <li key={r.ri} className="break-inside-avoid border-b border-(--lp-line) py-3.5" {...k.at("row")} {...itemAttrs(editing, `categories.${c.ci}.rows`, r.ri, "品目")}>
      <div className="flex items-baseline gap-3">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          {text({ sectionId: s.id, path: `${rowPath(c, r)}.name`, value: r.row.name, as: "p", className: `text-[16px] leading-snug font-semibold${k.cls("lp-strong")}` })}
          {r.row.tag.trim() && <Tag look={k}>{r.row.tag}</Tag>}
        </div>
        {(editing || r.row.price.trim()) && <span className="mb-1 min-w-4 flex-1 self-end border-b border-dotted border-(--lp-muted)/50" aria-hidden />}
        <PriceText sectionId={s.id} text={text} row={r.row} path={rowPath(c, r)} editing={editing} look={k} />
      </div>
      <Meta sectionId={s.id} text={text} row={r.row} path={rowPath(c, r)} editing={editing} />
    </li>
  );
  return (
    <section className={sectionPad} {...k.at("sec")}>
      <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
        {head}
        {empty}
        <div className={`mx-auto flex w-full flex-col gap-6 ${twoCols ? "max-w-5xl" : "max-w-[720px]"}`} {...k.at("full")}>
          {/* 編集画面だけ、カテゴリの下に「＋ 追加」(重ね描き)が入る余白を取る */}
          <div className={`${byCategory ? "@3xl:columns-2 @3xl:gap-x-16" : ""} ${single ? "rounded-2xl bg-(--lp-surface) px-6 py-4" : ""}${editing ? " pb-28" : ""}`} {...(single ? k.at("card") : null)}>
            {cats.map((c) => (
              <div key={c.ci} className={`break-inside-avoid ${editing ? (byCategory ? "mb-14" : "mb-14 last:mb-0") : byCategory ? "mb-8" : "mb-8 last:mb-0"}`} {...itemAttrs(editing, "categories", c.ci, "カテゴリ")}>
                <CategoryHead sectionId={s.id} text={text} c={c} editing={editing} look={k} />
                <ul className={twoCols && !byCategory ? "@3xl:columns-2 @3xl:gap-x-16" : ""}>{c.rows.map((r) => li(c, r))}</ul>
              </div>
            ))}
          </div>
          {footnote}
        </div>
      </div>
    </section>
  );
}
