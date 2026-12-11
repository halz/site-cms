// 料金・メニュー表(カテゴリごとの品名・価格)。
// 一覧 / 2 段組: 列の数は行の総数で決める(1 行は面に入れる / 2〜3 行は 1 列 / 4 行以上は 2 段組)。写真つき: カテゴリごとの行の数で決める
// (1 行は幅 560 の 1 枚 / 2 行は 2 列 / 3 行は 3 列 / 4 行以上は 2 列。1 行だけのカテゴリが、細いカードと大きな空きにならないように)。空の行・カテゴリは公開ページでは出さない。
// 色は --lp-*、余白は他のセクションと同じ(sectionPad)。スタイルがあるページ(新方式)では、役割の印(look)から lp-style.css が値をトークンで決める
import type { ReactNode } from "react";
import { EmptyHint, itemAttrs, LEGACY_LOOK, type LpLook, Photo, SectionHead, sectionPad, type SectionProps, wrap } from "@/lp/ui/section-kit";
import { isPriceRowShown, price as def, type PriceRow, type ShownPriceCategory, shownPriceCategories } from "./def";
import { priceListCols, pricePhotoCols } from "@/lp/core/columns";
import { altFor } from "@/lp/core/seo-alt";

type Text = SectionProps<"price">["text"];
type Shown = ShownPriceCategory;

const TAX_TEXT = { incl: "表示価格はすべて税込です", excl: "表示価格はすべて税別です" } as const;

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
  const spots = def.photos!(p, s.variant);
  const cats = shownPriceCategories(p.categories, editing); // 表示する行を選ぶ関数は def.ts(余白・帯の判定 core/rhythm.ts と同じ)
  const total = cats.reduce((n, c) => n + c.rows.length, 0);
  if (!total && !editing) return null;
  // 列数を決める行の数: 新方式は「公開ページに出る行の数」(core/rhythm.ts の counts = カテゴリごと。編集画面で打っている間は固定)。従来方式は、画面に並ぶ行の数のまま
  const pubOf = (c: Shown) => (k.styled ? (k.counts?.[c.ci] ?? c.rows.filter((r) => isPriceRowShown(r.row)).length) : c.rows.length);
  const pubTotal = k.styled ? (k.counts ? k.counts.reduce((a, b) => a + b, 0) : cats.reduce((a, c) => a + pubOf(c), 0)) : total;
  const pubCats = k.styled ? (k.counts ? k.counts.filter((x) => x > 0).length : cats.filter((c) => pubOf(c) > 0).length) : cats.length;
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
    // 新方式: 2 列まで(3 列だと品名が 1 字ずつ折り返す。core/columns.ts の pricePhotoCols)。行が奇数(3・5…)のときの最後の 1 枚は、全幅にせず、ほかと同じ幅(1 列分)で中央に置く(P6b F2)。従来方式は、3 行のとき 3 列のまま
    const one = (n: number) => n === 1 || (k.styled && n < 1); // 新方式は、行の無いカテゴリ(編集画面)も 1 枚の幅
    const gridOf = (n: number) => (one(n) ? "mx-auto w-full max-w-[560px]" : n === 3 && !k.styled ? "@3xl:grid-cols-3" : "@3xl:grid-cols-2");
    const narrow = pubTotal <= 1 ? "mx-auto w-full max-w-[560px]" : "";
    return (
      <section className={sectionPad} {...k.at("sec")}>
        <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
          {head}
          {empty}
          {/* 編集画面だけ、カテゴリの間・下に「＋ 追加」(重ね描き)が入る余白を取る(公開ページ・プレビューの見た目は変えない) */}
          <div className={editing ? "flex flex-col gap-16 pb-28" : "flex flex-col gap-10"}>
            {cats.map((c) => (
              <div key={c.ci} className={`flex flex-col gap-4 ${one(pubOf(c)) ? gridOf(1) : ""}`} {...itemAttrs(editing, "categories", c.ci, "カテゴリ")}>
                {(editing || c.cat.name.trim() || c.cat.note.trim()) && <CategoryHead sectionId={s.id} text={text} c={c} editing={editing} look={k} />}
                <div className={`grid grid-cols-1 gap-4 ${one(pubOf(c)) ? "" : gridOf(pubOf(c))}`} {...(k.styled ? { "data-lp-cols": pricePhotoCols(pubOf(c)) } : null)}>
                  {c.rows.map((r, ri) => (
                    <div key={r.ri} className={`flex items-start gap-4 rounded-2xl bg-(--lp-surface) p-4${k.styled && pubOf(c) >= 3 && c.rows.length % 2 === 1 && ri === c.rows.length - 1 ? " @3xl:col-span-2 @3xl:w-[calc((100%-1rem)/2)] @3xl:justify-self-center" : ""}`} {...k.at("card")} {...itemAttrs(editing, `categories.${c.ci}.rows`, r.ri, "品目")}>
                      <div className="size-[72px] shrink-0 overflow-hidden rounded-xl @3xl:size-[88px]" {...k.at("img")}>
                        <Photo src={r.row.photo} editing={editing} path={`${rowPath(c, r)}.photo`} label={`${r.ri + 1} 行目`} alt={altFor(spots, `${rowPath(c, r)}.photo`)} />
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
  const twoCols = k.styled ? priceListCols(s.variant, pubTotal, pubCats) === 2 : s.variant === "columns" && total >= 4 && (cats.length >= 2 || total >= 6);
  const byCategory = twoCols && (k.styled ? pubCats : cats.length) >= 2;
  const single = k.styled ? pubTotal === 1 && total === 1 : total === 1;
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
