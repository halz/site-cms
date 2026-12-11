// お知らせ。新しい順に limit 件(カードは最大 4 件)だけ出し、staleDays より古いものは自動で隠す(今日の日付は data.today = 日本時間。どちらもサーバーで決まる)。
// 一覧: 日付 / 札 / 見出し / 本文の行(1 件だけのときは面に入れ、Instagram があれば右にリンク)/ カード: 1 件 = 横長 1 枚・2 件 = 2 列・3 件 = 3 列・4 件 = 2×2 /
// 最新を大きく: 公開されるものの先頭(日付がいちばん新しい 1 件)を左右に大きく(写真が無ければ日付を大きく)、残りを一覧の行で下に(編集画面では、残りは入力順)。
// 0 件のとき: Instagram があれば「最新の情報は Instagram で」の帯とボタン、無ければセクションごと出さない。
// 見出しが空のお知らせは出さない。日付が空なら日付の欄を出さない。編集画面では、全部を薄く含めて出し、公開ページに出ないものに印を付ける
import type { ReactNode } from "react";
import { cardCols } from "@/lp/core/columns";
import { altFor } from "@/lp/core/seo-alt";
import { EmptyHint, itemAttrs, LEGACY_LOOK, type LpLook, Photo, photoAttrs, SectionHead, sectionPad, type SectionProps, wrap } from "@/lp/ui/section-kit";
import { type NewsItem, newsPhotos, visibleNews } from "./def";

const dot = (d: string) => d.replace(/-/g, ".");
const linkClass = "underline decoration-(--lp-line) underline-offset-4";

export function News({ section: s, data, text, editing = false, look: k = LEGACY_LOOK }: SectionProps<"news">) {
  const p = s.props;
  const cap = s.variant === "cards" ? 4 : 5;
  const visible = visibleNews(p, data.today, cap);
  const on = new Set(visible.map((x) => x.i));
  const ig = data.instagram?.profileUrl ?? null;
  // 編集画面: 全部を並べる(公開ページに出ないものは薄く)。公開ページ: 出すものだけ
  const shown = editing ? p.items.map((item, i) => ({ item, i })) : visible;
  // 列数を決める件数(n): 新方式は「公開ページに出る件数」(core/rhythm.ts の counts。編集画面で打っている間は固定)。従来方式は、画面に並ぶ件数のまま。
  // 画面に何も並ばないか(total)は、画面に並ぶ件数で決める
  const total = shown.length;
  const n = k.styled ? (k.counts?.[0] ?? visible.length) : total;
  const head = <SectionHead sectionId={s.id} text={text} eyebrow={p.eyebrow} autoEyebrow="NEWS" heading={p.heading} lead={p.lead} editing={editing} look={k} />;

  if (!total) {
    // 0 件: Instagram があれば誘導の帯、無ければ出さない
    if (!ig && !editing) return null;
    return (
      <section className={sectionPad} {...k.at("sec")}>
        <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
          {head}
          {editing && <EmptyHint list="items">お知らせはまだありません</EmptyHint>}
          {!editing && ig && <IgBand href={ig} look={k} />}
        </div>
      </section>
    );
  }

  const off = (i: number) => (editing && !on.has(i) ? "opacity-45" : "");
  const offNote = (i: number) =>
    editing && !on.has(i) ? <span className="font-sans text-[11px] text-(--lp-muted)">公開ページには出ません（{p.items[i].title.trim() ? "古い・表示件数の外" : "見出しが空"}）</span> : null;
  const title = (i: number, it: NewsItem, cls: string) => {
    const t = text({ sectionId: s.id, path: `items.${i}.title`, value: it.title, as: "p", className: `[overflow-wrap:anywhere] ${cls}` });
    return it.url && !editing ? (
      <a href={it.url} {...(/^https?:/i.test(it.url) ? { target: "_blank", rel: "noopener noreferrer" } : {})} className={linkClass}>
        {t}
      </a>
    ) : (
      t
    );
  };
  const body = (i: number, it: NewsItem, cls = "") => text({ sectionId: s.id, path: `items.${i}.body`, value: it.body, as: "p", className: `[overflow-wrap:anywhere] text-[14px] leading-[1.8] text-(--lp-muted)${k.cls("lp-body")} ${cls}` });
  const tag = (i: number, it: NewsItem) =>
    it.tag.trim() || editing ? (
      <span className="inline-flex rounded-full border border-(--lp-accent) px-2.5 py-0.5 text-[12px] leading-snug font-semibold text-(--lp-accent)" {...k.at("chip")}>{text({ sectionId: s.id, path: `items.${i}.tag`, value: it.tag, as: "span" })}</span>
    ) : null;
  const date = (it: NewsItem) => (it.date ? <time dateTime={it.date} className={`text-[13px] text-(--lp-muted) tabular-nums${k.cls("lp-time")}`}>{dot(it.date)}</time> : null);

  // 一覧の 1 行(日付・札 → 見出し → 本文)
  const row = ({ item: it, i }: { item: NewsItem; i: number }, last: boolean) => (
    <li key={i} className={`flex flex-col gap-1.5 py-4 @3xl:grid @3xl:grid-cols-[7.5em_1fr] @3xl:gap-x-4 ${last ? "" : "border-b border-(--lp-line)"} ${off(i)}`} {...k.at("row")} {...itemAttrs(editing, "items", i, "お知らせ")}>
      <div className="flex flex-wrap items-center gap-2 @3xl:flex-col @3xl:items-start @3xl:gap-1.5">
        {date(it)}
        {tag(i, it)}
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        {title(i, it, `text-[16px] leading-snug font-semibold${k.cls("lp-strong")}`)}
        {(it.body.trim() || editing) && body(i, it)}
        {offNote(i)}
      </div>
    </li>
  );
  const rows = (xs: typeof shown, extra = "") => (
    <ul className={`border-t-2 border-(--lp-fg) ${extra}`} {...(extra.includes("mx-auto") ? k.at("full") : null)}>{xs.map((x, k) => row(x, k === xs.length - 1))}</ul>
  );

  let content: ReactNode;
  if (s.variant === "cards") {
    // 新方式: 幅は項目の間(--lp-gap-pc。スタイルの密度で変わる)を引いて等分する(従来方式は固定の 16px で計算した幅のまま)
    const w = k.styled
      ? n <= 1 ? "w-full max-w-[560px]" : n === 2 || n === 4 ? "w-full @3xl:w-[calc((100%_-_var(--lp-gap-pc))_/_2)]" : "w-full @3xl:w-[calc((100%_-_2_*_var(--lp-gap-pc))_/_3)]"
      : n === 1 ? "w-full max-w-[560px]" : n === 2 || n === 4 ? "w-full @3xl:w-[calc(50%-8px)]" : "w-full @3xl:w-[calc(33.333%-11px)]";
    content = (
      <ul className="flex flex-wrap justify-center gap-4" {...k.at("gap")} {...(k.styled ? { "data-lp-cols": cardCols(n) } : null)}>
        {shown.map(({ item: it, i }) => (
          <li key={i} className={`flex min-w-0 flex-col gap-2 rounded-2xl bg-(--lp-surface) p-6 ${w} ${off(i)}`} {...k.at("card")} {...itemAttrs(editing, "items", i, "お知らせ")}>
            <div className="flex flex-wrap items-center gap-2">
              {date(it)}
              {tag(i, it)}
            </div>
            {title(i, it, `text-[16px] leading-snug font-semibold${k.cls("lp-strong")}`)}
            {(it.body.trim() || editing) && body(i, it)}
            {offNote(i)}
          </li>
        ))}
      </ul>
    );
  } else if (s.variant === "latest") {
    // 大きく出すのは、公開ページと同じ 1 件(公開されるものの先頭 = 日付がいちばん新しいもの)。
    // 編集画面では、公開されるものが 1 件も無いときだけ、入力順の先頭を薄く出す。残りは入力順のまま(直接編集の行き先は項目の番号 i で決まる)
    const first = shown.find((x) => x.i === visible[0]?.i) ?? shown[0];
    const rest = shown.filter((x) => x.i !== first.i);
    const f = first.item;
    content = (
      <div className="flex flex-col gap-8">
        <div className={`mx-auto grid w-full max-w-4xl items-center gap-6 @3xl:grid-cols-2 @3xl:gap-10 ${off(first.i)}`} {...k.at("full")} {...itemAttrs(editing, "items", first.i, "お知らせ")}>
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-(--lp-surface)" {...k.at("img")}>
            {f.image ? (
              <Photo src={f.image} editing={editing} path={`items.${first.i}.image`} label="お知らせの写真" alt={altFor(newsPhotos(p, s.variant, data.today), `items.${first.i}.image`)} />
            ) : (
              <span className={`flex size-full items-center justify-center bg-[linear-gradient(135deg,var(--lp-surface),var(--lp-line))] px-4 text-center text-[clamp(28px,7cqw,56px)] leading-none font-semibold text-(--lp-accent) tabular-nums${k.cls("lp-latin")}`} {...(editing ? photoAttrs(`items.${first.i}.image`, "お知らせの写真", true) : { "aria-hidden": true })}>
                {f.date ? dot(f.date) : "NEWS"}
              </span>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {date(f)}
              {tag(first.i, f)}
            </div>
            {title(first.i, f, "text-[clamp(20px,3.6cqw,28px)] leading-snug font-semibold")}
            {(f.body.trim() || editing) && body(first.i, f, "text-[15px]")}
            {offNote(first.i)}
          </div>
        </div>
        {rest.length > 0 && rows(rest, "mx-auto w-full max-w-[760px]")}
      </div>
    );
  } else {
    // 一覧。1 件だけのときは、面に入れ、Instagram があれば右に誘導のリンク
    content =
      n === 1 && ig ? (
        <div className="mx-auto flex w-full max-w-[760px] flex-col gap-4 rounded-2xl bg-(--lp-surface) px-6 py-2 @3xl:flex-row @3xl:items-center @3xl:gap-6" {...k.at("flush", "full")}>
          <div className="min-w-0 flex-1">{rows(shown, "border-t-0")}</div>
          <a href={ig} target="_blank" rel="noopener noreferrer" className="shrink-0 pb-4 text-[14px] font-semibold text-(--lp-accent) underline decoration-(--lp-line) underline-offset-4 @3xl:pb-0">
            Instagram で最新情報 →
          </a>
        </div>
      ) : (
        rows(shown, "mx-auto w-full max-w-[760px]")
      );
  }
  return (
    <section className={sectionPad} {...k.at("sec")}>
      <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
        {head}
        {content}
      </div>
    </section>
  );
}

/** お知らせが 0 件のときの、Instagram への誘導(1 行の帯 + ボタン) */
function IgBand({ href, look: k }: { href: string; look: LpLook }) {
  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col items-center gap-4 rounded-2xl bg-(--lp-surface) px-6 py-8 text-center @3xl:flex-row @3xl:justify-between @3xl:text-left" {...k.at("card", "full")}>
      <p className="text-[15px] leading-[1.8]">最新の情報は Instagram でご案内しています。</p>
      <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-full bg-(--lp-accent) px-8 py-3 text-[15px] leading-tight font-semibold tracking-[0.06em] text-(--lp-accent-fg)" {...k.at("btn")} data-lp-btn>
        Instagram を見る
      </a>
    </div>
  );
}
