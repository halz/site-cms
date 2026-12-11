// 人・スタッフ。
// カード: 人数で並べ方を決める(1 人 = 横長 1 枚 / 2・4 人 = 2 列の横型 / 3 人 = 3 列 / 5 人以上 = スマホ 2 列の小型・PC 3〜4 列。少ない数は左に寄らず真ん中にそろう)
// 1 人を大きく: 先頭の 1 人を左に大きな写真・右に文章。2 人目以降は下の小さなカード / 一覧: 写真なしの行(8 人以上は PC 2 列)
// 写真が無い人は、名前の 1 文字目の面。名前が空の人は公開ページでは出さない(肩書だけの人も出さない)
// 札(経験年数・資格)・SNS のリンクは、空なら出さない。SNS は http(s) のリンクだけ(新しいタブで開く)
import { peopleCols } from "@/lp/core/columns";
import { altFor } from "@/lp/core/seo-alt";
import { EmptyHint, itemAttrs, LEGACY_LOOK, Photo, photoAttrs, SectionHead, sectionPad, type SectionProps, shownItems, wrap } from "@/lp/ui/section-kit";
import { people as def, PEOPLE_LINK_LABELS, type PeopleItem } from "./def";

type Shown = { item: PeopleItem; i: number };

/** 新方式: 折り返して並べる項目(flex-wrap)の幅。項目の間(--lp-gap-sp / --lp-gap-pc。スタイルの密度で変わる)を引いて等分する。従来方式は固定の 16px で計算した幅のまま */
const W = {
  sp2: "w-[calc((100%_-_var(--lp-gap-sp))_/_2)]",
  tab2: "@2xl:w-[calc((100%_-_var(--lp-gap-sp))_/_2)]",
  pc2: "@3xl:w-[calc((100%_-_var(--lp-gap-pc))_/_2)]",
  pc3: "@3xl:w-[calc((100%_-_2_*_var(--lp-gap-pc))_/_3)]",
  pc4: "@4xl:w-[calc((100%_-_3_*_var(--lp-gap-pc))_/_4)]",
};

export function People({ section: s, text, editing = false, look: k = LEGACY_LOOK }: SectionProps<"people">) {
  const p = s.props;
  const spots = def.photos!(p, s.variant);
  const people = shownItems(p.items, editing, (x) => Boolean(x.name.trim()));
  if (!people.length && !editing) return null;
  // 列数を決める人数(n): 新方式は「公開ページに出る人数」(core/rhythm.ts の counts。編集画面で打っている間は固定)。従来方式は、画面に並ぶ人数のまま
  const n = k.styled ? (k.counts?.[0] ?? p.items.filter((x) => x.name.trim()).length) : people.length;
  const head = <SectionHead sectionId={s.id} text={text} eyebrow={p.eyebrow} autoEyebrow="STAFF" heading={p.heading} lead={p.lead} editing={editing} look={k} />;
  const empty = !p.items.length && <EmptyHint list="items">人はまだありません</EmptyHint>;

  // 編集画面では、省略(行数の制限)も、スマホで畳むこともしない(全部の文字を見ながら直せるように)
  const clamp = (c: string) => (editing ? "" : c);
  const name = (i: number, v: string, cls: string) => text({ sectionId: s.id, path: `items.${i}.name`, value: v, as: "p", className: `[overflow-wrap:anywhere] ${cls}` });
  const role = (i: number, v: string, cls = "") => text({ sectionId: s.id, path: `items.${i}.role`, value: v, as: "p", className: `[overflow-wrap:anywhere] text-[13px] leading-snug text-(--lp-muted) ${cls}` });
  const bio = (i: number, v: string, cls = "text-[14px]") => text({ sectionId: s.id, path: `items.${i}.bio`, value: v, as: "p", className: `[overflow-wrap:anywhere] leading-[1.9] text-(--lp-muted) ${cls}` });
  /** 札(空は出さない。編集画面では 3 つとも欄を出して、書き込めるようにする) */
  const facts = (i: number, it: PeopleItem, center = false) => {
    const rows = it.facts.map((f, fi) => ({ f, fi })).filter((x) => editing || x.f.trim());
    if (!rows.length) return null;
    return (
      <ul className={`flex flex-wrap gap-1.5 ${center ? "justify-center" : ""}`}>
        {rows.map(({ f, fi }) => (
          <li key={fi} className="max-w-full rounded-full border border-(--lp-line) px-2.5 py-0.5 text-[12px] leading-snug [overflow-wrap:anywhere] text-(--lp-fg)" {...k.at("chip")}>
            {text({ sectionId: s.id, path: `items.${i}.facts.${fi}`, value: f, as: "span" })}
          </li>
        ))}
      </ul>
    );
  };
  const links = (it: PeopleItem, center = false) => {
    const ls = it.links.filter((l) => l.url);
    if (!ls.length) return null;
    return (
      <ul className={`flex flex-wrap gap-x-4 gap-y-1 ${center ? "justify-center" : ""}`}>
        {ls.map((l, li) => (
          <li key={li}>
            <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-[13px] font-semibold text-(--lp-accent) underline decoration-(--lp-line) underline-offset-4">
              {PEOPLE_LINK_LABELS[l.kind]} →
            </a>
          </li>
        ))}
      </ul>
    );
  };
  const avatar = (it: PeopleItem, i: number, size: string) =>
    it.photo ? (
      <div className={`${size} shrink-0 overflow-hidden rounded-full`} {...k.at("img")}>
        <Photo src={it.photo} editing={editing} path={`items.${i}.photo`} label={`${i + 1} 人目`} alt={altFor(spots, `items.${i}.photo`)} />
      </div>
    ) : (
      // カード・小さなカードは地の色が面なので、丸は地の色(--lp-bg)で出す(同じ色だと丸が見えない)
      <span className={`${size} flex shrink-0 items-center justify-center rounded-full bg-(--lp-bg) text-[clamp(20px,3cqw,28px)] font-semibold text-(--lp-muted)`} {...k.at("img")} {...(editing ? photoAttrs(`items.${i}.photo`, `${i + 1} 人目`, true) : { "aria-hidden": true })}>
        {it.name.trim().slice(0, 1) || "・"}
      </span>
    );

  // ---- 一覧(写真なし) ----
  if (s.variant === "list") {
    const two = n >= 8;
    const row = ({ item: it, i }: Shown) => (
      <li key={i} className="flex flex-col gap-1.5 border-b border-(--lp-line) py-5" {...k.at("row")} {...itemAttrs(editing, "items", i, "人")}>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {name(i, it.name, `text-[17px] leading-snug font-semibold${k.cls("lp-h3")}`)}
          {(it.role.trim() || editing) && <div className="rounded-full bg-(--lp-surface) px-2.5 py-0.5" {...k.at("chip")}>{role(i, it.role)}</div>}
        </div>
        {(it.bio.trim() || editing) && bio(i, it.bio, `text-[14px]${k.cls("lp-body")} ${clamp("line-clamp-4")}`)}
        {facts(i, it)}
        {links(it)}
      </li>
    );
    return (
      <section className={sectionPad} {...k.at("sec")}>
        <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
          {head}
          {empty}
          {people.length > 0 && (
            <ul className={`mx-auto grid w-full border-t-2 border-(--lp-fg) ${two ? "max-w-5xl @3xl:grid-cols-2 @3xl:gap-x-14" : "max-w-[760px]"}`}>
              {people.map(row)}
            </ul>
          )}
        </div>
      </section>
    );
  }

  // ---- 1 人を大きく ----
  if (s.variant === "feature") {
    // 0 人(編集画面だけ)のときは先頭の人がいない: 見出しと追加の案内だけを出す
    if (!people.length) {
      return (
        <section className={sectionPad} {...k.at("sec")}>
          <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
            {head}
            {empty}
          </div>
        </section>
      );
    }
    const [first, ...rest] = people;
    const f = first.item;
    const restN = k.styled ? Math.max(n - 1, 0) : rest.length;
    const restW = k.styled
      ? restN <= 1 ? "w-full max-w-[560px]" : restN === 2 ? `w-full ${W.pc2}` : restN === 3 ? `w-full ${W.tab2} ${W.pc3}` : `${W.sp2} ${W.pc3} ${W.pc4}`
      : rest.length === 1 ? "w-full max-w-[560px]" : rest.length === 2 ? "w-full @3xl:w-[calc(50%-8px)]" : rest.length === 3 ? "w-full @2xl:w-[calc(50%-8px)] @3xl:w-[calc(33.333%-11px)]" : "w-[calc(50%-8px)] @3xl:w-[calc(33.333%-11px)] @4xl:w-[calc(25%-12px)]";
    return (
      <section className={sectionPad} {...k.at("sec")}>
        <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
          {head}
          {empty}
          {people.length > 0 && (
            <div className="flex flex-col gap-8">
              <div className="mx-auto grid w-full max-w-4xl items-center gap-6 @3xl:grid-cols-2 @3xl:gap-10" {...itemAttrs(editing, "items", first.i, "人")}>
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-(--lp-surface)" {...k.at("img")}>
                  {f.photo ? (
                    <Photo src={f.photo} editing={editing} path={`items.${first.i}.photo`} label={`${first.i + 1} 人目`} alt={altFor(spots, `items.${first.i}.photo`)} />
                  ) : (
                    <span className="flex size-full items-center justify-center bg-[linear-gradient(135deg,var(--lp-surface),var(--lp-line))] text-[clamp(64px,14cqw,120px)] leading-none font-semibold text-(--lp-muted)" {...(editing ? photoAttrs(`items.${first.i}.photo`, `${first.i + 1} 人目`, true) : { "aria-hidden": true })}>
                      {f.name.trim().slice(0, 1) || "・"}
                    </span>
                  )}
                </div>
                <div className="flex min-w-0 flex-col gap-3">
                  {role(first.i, f.role)}
                  {name(first.i, f.name, "text-[clamp(22px,4cqw,30px)] leading-snug font-semibold")}
                  {(f.bio.trim() || editing) && bio(first.i, f.bio, `text-[15px]${k.cls("lp-body")}`)}
                  {facts(first.i, f)}
                  {links(f)}
                </div>
              </div>
              {rest.length > 0 && (
                <ul className="flex flex-wrap justify-center gap-4" {...k.at("gap")}>
                  {rest.map(({ item: it, i }) => (
                    <li key={i} className={`flex min-w-0 gap-4 rounded-2xl bg-(--lp-surface) p-5 ${restW}`} {...k.at("card")} {...itemAttrs(editing, "items", i, "人")}>
                      {avatar(it, i, "size-14")}
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        {name(i, it.name, `text-[16px] leading-snug font-semibold${k.cls("lp-h3")}`)}
                        {role(i, it.role)}
                        {(it.bio.trim() || editing) && bio(i, it.bio, `text-[13px] ${clamp("line-clamp-3")}`)}
                        {facts(i, it)}
                        {links(it)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </section>
    );
  }

  // ---- カード ----
  const mini = n >= 5; // スマホでは 2 列の小型(丸 64px + 名前 + 肩書)
  const horizontal = n === 1 || n === 2 || n === 4; // 横型: 写真が左・文字が右
  const width = k.styled
    ? n === 1
      ? "w-full max-w-[640px]"
      : n === 2 || n === 4
        ? `w-full ${W.pc2}`
        : n === 3
          ? `w-full ${W.pc3}`
          : n <= 6
            ? `${W.sp2} ${W.pc3}`
            : `${W.sp2} ${W.pc3} ${W.pc4}`
    : n === 1
      ? "w-full max-w-[640px]"
      : n === 2 || n === 4
        ? "w-full @3xl:w-[calc(50%-8px)]"
        : n === 3
          ? "w-full @3xl:w-[calc(33.333%-11px)]"
          : n <= 6
            ? "w-[calc(50%-8px)] @3xl:w-[calc(33.333%-11px)]"
            : "w-[calc(50%-8px)] @3xl:w-[calc(33.333%-11px)] @4xl:w-[calc(25%-12px)]";
  return (
    <section className={sectionPad} {...k.at("sec")}>
      <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
        {head}
        {empty}
        {people.length > 0 && (
          <ul className="flex flex-wrap justify-center gap-4" {...k.at("gap")} {...(k.styled ? { "data-lp-cols": peopleCols(n) } : null)}>
            {people.map(({ item: it, i }) => (
              <li key={i} className={`flex min-w-0 rounded-2xl bg-(--lp-surface) p-5 ${width} ${mini ? "flex-col items-center gap-2 text-center @3xl:p-6" : horizontal ? "gap-4" : "flex-col items-center gap-3 text-center @3xl:p-6"}`} {...k.at("card")} {...itemAttrs(editing, "items", i, "人")}>
                {avatar(it, i, mini ? "size-16" : "size-[72px]")}
                <div className={`flex min-w-0 flex-col gap-1.5 ${horizontal && !mini ? "flex-1" : "items-center"}`}>
                  {role(i, it.role)}
                  {name(i, it.name, `text-[16px] leading-snug font-semibold${k.cls("lp-h3")}`)}
                  {(it.bio.trim() || editing) && bio(i, it.bio, `text-[13px] ${editing ? "" : mini ? "hidden @3xl:block @3xl:line-clamp-2" : "line-clamp-4"}`)}
                  <div className={mini && !editing ? "hidden @3xl:block" : ""}>{facts(i, it, !horizontal)}</div>
                  <div className={mini && !editing ? "hidden @3xl:block" : ""}>{links(it, !horizontal)}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
