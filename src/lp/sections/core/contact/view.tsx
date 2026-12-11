// 予約・問い合わせ。連絡手段(電話・LINE・ネット予約・メール・Instagram)を複数並べる。手段そのものは「サイトの設定」の 1 か所から選ぶ(ref)。
// ボタン: 大きなボタンを横に(主なボタンは塗り・他は枠線。1 つ = 幅 320 / 2〜3 つ = 横に並べる / 4 つ = 2×2 / 5〜6 つ = 3 列)。ボタンの下に番号・受付時間
// 手段のカード: 1 枚 = 横長 / 2 枚 = 2 列 / 3 枚 = 3 列 / 4 枚 = 2×2 / 5〜6 枚 = 3 列(真ん中にそろう)/ 左右: 左に見出しの面、右に手段の行
// いま使えない手段(電話番号が未設定・予約サイトが未設定など)は、公開ページでは出さない。ひとつも出せなければセクションごと出さない(固定のボタンも出ない)
// 行き先は resolveContacts が作る tel: / mailto: / http(s) だけ。外のサイトは新しいタブ(noopener noreferrer)
import type { ReactNode } from "react";
import { cardCols } from "@/lp/core/columns";
import { altFor } from "@/lp/core/seo-alt";
import { type LpContactLink, resolveContacts } from "@/lp/core/doc";
import { ContactIcon, CONTACT_ACTIONS } from "@/lp/ui/contact-icons";
import { EmptyHint, itemAttrs, LEGACY_LOOK, Photo, SectionHead, sectionPad, type SectionProps, wrap } from "@/lp/ui/section-kit";
import { contact as def, type ContactMethodItem } from "./def";

type Row = { item: ContactMethodItem; i: number; link: LpContactLink | null; primary: boolean };

const ext = (l: LpContactLink) => (l.external ? { target: "_blank", rel: "noopener noreferrer" } : {});

export function Contact({ section: s, data, text, editing = false, look: k = LEGACY_LOOK }: SectionProps<"contact">) {
  const p = s.props;
  const links = new Map(resolveContacts(data).map((l) => [l.id, l]));
  const all = p.methods.map((item, i) => ({ item, i, link: links.get(item.ref) ?? null }));
  const usable = all.filter((x) => x.link);
  // 主なボタン: primary の先頭 1 つ。どれも primary でなければ、先頭
  const primaryI = (usable.find((x) => x.item.primary) ?? usable[0])?.i;
  const rows: Row[] = (editing ? all : usable).map((x) => ({ ...x, primary: x.i === primaryI }));
  // 列数を決める手段の数(n): 新方式は「公開ページに出る数」(core/rhythm.ts の counts。編集画面で打っている間は固定)。従来方式は、画面に並ぶ数のまま。
  // 何か並ぶか(total)は、画面に並ぶ数で決める
  const total = rows.length;
  const n = k.styled ? (k.counts?.[0] ?? usable.length) : total;
  if (!total && !editing) return null;
  const head = (align: "center" | "left" = "center") => <SectionHead sectionId={s.id} text={text} eyebrow={p.eyebrow} autoEyebrow="CONTACT" heading={p.heading} lead={p.lead} align={align} editing={editing} look={k} />;
  const empty = !p.methods.length && <EmptyHint list="methods">連絡手段はまだありません</EmptyHint>;

  const labelOf = (r: Row) => r.item.label.trim() || r.link?.label || "連絡手段";
  const note = (r: Row, cls = "") => text({ sectionId: s.id, path: `methods.${r.i}.note`, value: r.item.note, as: "p", className: `[overflow-wrap:anywhere] text-[13px] leading-[1.7] text-(--lp-muted) ${cls}` });
  /** 使えない手段(編集画面だけ)。サイトの設定で登録するよう案内する */
  const unset = (r: Row, cls: string) => (
    <div key={r.i} className={`flex min-w-0 flex-col gap-1 rounded-2xl border border-dashed border-(--lp-line) p-5 opacity-60 ${cls}`} {...k.at("shape")}>
      <p className={`text-[14px] font-semibold${k.cls("lp-strong")}`}>{r.item.label.trim() || "連絡手段"}</p>
      <p className="text-[12px] text-(--lp-muted)">{r.item.ref ? "この手段は、いま使えません（サイトの設定で登録・確認してください）" : "手段を選んでください（サイドバーの「内容」）"}</p>
      {note(r)}
    </div>
  );

  const btn = (r: Row, wide = true) => {
    const l = r.link!;
    const tone = r.primary ? "bg-(--lp-accent) text-(--lp-accent-fg)" : "border-2 border-(--lp-accent) text-(--lp-accent)";
    return (
      <a href={l.href} {...ext(l)} className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 py-3 text-[15px] leading-tight font-semibold tracking-[0.04em] transition-opacity hover:opacity-85 ${wide ? "w-full" : ""} ${tone}`} {...k.at("btn")} data-lp-btn>
        <ContactIcon kind={l.kind} className="size-5 shrink-0" />
        <span className="[overflow-wrap:anywhere]">{labelOf(r)}</span>
      </a>
    );
  };
  const value = (r: Row, cls: string) => (r.link?.display ? <p className={`[overflow-wrap:anywhere] ${cls}`}>{r.link.display}</p> : null);

  // ---- 手段のカード ----
  if (s.variant === "cards") {
    // 新方式: 幅は項目の間(--lp-gap-pc。スタイルの密度で変わる)を引いて等分する(従来方式は固定の 16px で計算した幅のまま)
    const w = k.styled
      ? n <= 1 ? "w-full max-w-[560px]" : n === 2 || n === 4 ? "w-full @3xl:w-[calc((100%_-_var(--lp-gap-pc))_/_2)]" : "w-full @3xl:w-[calc((100%_-_2_*_var(--lp-gap-pc))_/_3)]"
      : n === 1 ? "w-full max-w-[560px]" : n === 2 || n === 4 ? "w-full @3xl:w-[calc(50%-8px)]" : "w-full @3xl:w-[calc(33.333%-11px)]";
    return (
      <section className={sectionPad} {...k.at("sec")}>
        <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
          {head()}
          {empty}
          {total > 0 && (
            <ul className="flex flex-wrap justify-center gap-4" {...k.at("gap")} {...(k.styled ? { "data-lp-cols": cardCols(n) } : null)}>
              {rows.map((r) =>
                r.link ? (
                  <li key={r.i} className={`flex min-w-0 flex-col gap-3 rounded-2xl bg-(--lp-surface) p-6 ${w}`} {...k.at("card")} {...itemAttrs(editing, "methods", r.i, "連絡手段")}>
                    <p className={`flex items-center gap-2 text-[14px] font-semibold text-(--lp-muted)${k.cls("lp-strong")}`}>
                      <ContactIcon kind={r.link.kind} className="size-5 shrink-0 text-(--lp-accent)" />
                      <span className="[overflow-wrap:anywhere]">{labelOf(r)}</span>
                    </p>
                    {value(r, r.link.kind === "tel" ? `text-[clamp(22px,3.8cqw,28px)] leading-tight font-semibold tabular-nums${k.cls("lp-time")}` : "text-[16px] leading-snug font-semibold")}
                    {(r.item.note.trim() || editing) && note(r)}
                    <a
                      href={r.link.href}
                      {...ext(r.link)}
                      className={`mt-auto inline-flex min-h-12 items-center justify-center rounded-full px-6 py-3 text-[15px] leading-tight font-semibold tracking-[0.04em] transition-opacity hover:opacity-85 ${r.primary ? "bg-(--lp-accent) text-(--lp-accent-fg)" : "border-2 border-(--lp-accent) text-(--lp-accent)"}`}
                      {...k.at("btn")}
                      data-lp-btn
                    >
                      {CONTACT_ACTIONS[r.link.kind]}
                    </a>
                  </li>
                ) : (
                  <li key={r.i} className={`flex min-w-0 ${w}`} {...itemAttrs(editing, "methods", r.i, "連絡手段")}>
                    {unset(r, "w-full")}
                  </li>
                ),
              )}
            </ul>
          )}
        </div>
      </section>
    );
  }

  // ---- 左右 ----
  if (s.variant === "split") {
    const panel: ReactNode = (
      <div className="flex min-w-0 flex-col gap-6 overflow-hidden rounded-2xl bg-(--lp-surface)" {...k.at("flush")}>
        {(p.image || editing) && (
          <div className="aspect-[16/9] w-full">
            <Photo src={p.image} editing={editing} path="image" label="左の写真" alt={altFor(def.photos!(p, s.variant), "image")} />
          </div>
        )}
        <div className={`px-6 pb-8 ${p.image || editing ? "" : "pt-8"}`}>{head("left")}</div>
      </div>
    );
    return (
      <section className={sectionPad} {...k.at("sec")}>
        <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
          <div className="mx-auto grid w-full max-w-5xl gap-8 @3xl:grid-cols-2 @3xl:items-center @3xl:gap-12">
            {panel}
            <div className="flex min-w-0 flex-col">
              {empty}
              {total > 0 && (
                <ul className="border-t-2 border-(--lp-fg)">
                  {rows.map((r) =>
                    r.link ? (
                      <li key={r.i} className="border-b border-(--lp-line)" {...itemAttrs(editing, "methods", r.i, "連絡手段")}>
                        <a href={r.link.href} {...ext(r.link)} className="flex min-w-0 items-center gap-4 py-4 transition-opacity hover:opacity-80" {...k.at("row")} data-lp-btn>
                          <span className={`flex size-11 shrink-0 items-center justify-center rounded-full ${r.primary ? "bg-(--lp-accent) text-(--lp-accent-fg)" : "border-2 border-(--lp-accent) text-(--lp-accent)"}`} {...k.at("chip")}>
                            <ContactIcon kind={r.link.kind} className="size-5" />
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className={`text-[15px] leading-snug font-semibold [overflow-wrap:anywhere]${k.cls("lp-strong")}`}>{labelOf(r)}</span>
                            {value(r, `text-[15px] leading-snug tabular-nums${k.cls("lp-time")}`)}
                          </span>
                          <span className="shrink-0 text-[13px] font-semibold text-(--lp-accent)" aria-hidden>
                            <span className="hidden @md:inline">{CONTACT_ACTIONS[r.link.kind]} </span>→
                          </span>
                        </a>
                        {(r.item.note.trim() || editing) && <div className="pb-3 pl-15">{note(r)}</div>}
                      </li>
                    ) : (
                      <li key={r.i} className="py-3" {...k.at("row")} {...itemAttrs(editing, "methods", r.i, "連絡手段")}>
                        {unset(r, "")}
                      </li>
                    ),
                  )}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  // ---- ボタン ----
  // 新方式: 4 つ以上の幅は項目の間(--lp-gap-pc。スタイルの密度で変わる)を引いて等分する(従来方式は固定の 16px で計算した幅のまま)
  const pc2 = k.styled ? "w-full @3xl:w-[calc((100%_-_var(--lp-gap-pc))_/_2)]" : "w-full @3xl:w-[calc(50%-8px)]";
  const pc3 = k.styled ? "w-full @3xl:w-[calc((100%_-_2_*_var(--lp-gap-pc))_/_3)]" : "w-full @3xl:w-[calc(33.333%-11px)]";
  const grid = n <= 1 ? "w-full max-w-[320px]" : n === 2 ? "w-full @3xl:w-[calc(50%-8px)] @3xl:max-w-[320px]" : n === 3 ? "w-full @3xl:w-[calc(33.333%-11px)] @3xl:max-w-[280px]" : n === 4 ? pc2 : pc3;
  return (
    <section className={sectionPad} {...k.at("sec")}>
      <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
        {head()}
        {empty}
        {total > 0 && (
          <ul className={`mx-auto flex w-full flex-wrap justify-center gap-x-4 gap-y-6 ${n === 4 ? "max-w-[640px]" : "max-w-4xl"}`} {...k.at("gap")} {...(k.styled ? { "data-lp-cols": cardCols(n) } : null)}>
            {rows.map((r) =>
              r.link ? (
                <li key={r.i} className={`flex min-w-0 flex-col items-center gap-2 text-center ${grid}`} {...itemAttrs(editing, "methods", r.i, "連絡手段")}>
                  {btn(r)}
                  {value(r, `text-[14px] leading-snug text-(--lp-fg) tabular-nums${k.cls("lp-time")}`)}
                  {(r.item.note.trim() || editing) && note(r)}
                </li>
              ) : (
                <li key={r.i} className={`flex min-w-0 ${grid}`} {...itemAttrs(editing, "methods", r.i, "連絡手段")}>
                  {unset(r, "w-full")}
                </li>
              ),
            )}
          </ul>
        )}
      </div>
    </section>
  );
}
