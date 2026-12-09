// 対応エリア(P7a)。地名を、まとまり(グループ)ごとに並べる。地名の欄は 1 つの文章(読点・カンマ・改行で区切る)で、保存するとき「、」に統一する。
// 地名は切らずに全文を出し、長いものは折り返す(1 か所の文字数の上限は無い。欄全体の 400 字まで)。段が 1 つのタグは、最大 760px を中央
// タグ: 左にまとまりの名前・右に地名のタグ(1 か所だけのときは大きなタグ)/ 階層のカード: まとまりごとのカード(先頭は強調 = 薄い色の地 + 強調色の枠 + 見出しの文字の色。色だけに頼らず、見出しの文字でも示す)/ 一覧: 地名を文字だけで 3〜4 列(スマホは 2 列)
// 地名が 1 か所も無いまとまりは出さない(名前だけのまとまりも出さない)。同じ名前はまとまりの中で 1 つにまとめ、残ったまとまりの数で列数を決める(core/columns.ts の areaTierCols・areaListCols)。全部が空ならセクションごと出さない
// 編集画面は、地名の欄を 1 つの文章としてその場で打てるよう、タグ・一覧の代わりに文章の欄を出す(打つたびに作り直さない)
import { areaListCols, areaTierCols } from "@/lp/core/columns";
import { Footnote, IndSection } from "@/lp/ui/industry-kit";
import { EmptyHint, itemAttrs, LEGACY_LOOK, SectionHead, type SectionProps, shownCount } from "@/lp/ui/section-kit";
import { splitPlaces } from "@/lp/core/industry";
import { areaShown } from "./def";

export function Area({ section: s, text, editing = false, look: k = LEGACY_LOOK }: SectionProps<"area">) {
  const p = s.props;
  const pubGroups = areaShown(p.groups);
  // 編集画面は、地名がまだ無いまとまりも出す(番号を保ったまま埋められるように)
  const shown = editing ? p.groups.map((group, i) => ({ group, i, places: splitPlaces(group.places) })) : pubGroups;
  if (!shown.length && !editing) return null;
  const n = shownCount(k, pubGroups.length, shown.length);
  const head = <SectionHead sectionId={s.id} text={text} eyebrow={p.eyebrow} autoEyebrow="AREA" heading={p.heading} lead={p.lead} editing={editing} look={k} />;
  const empty = !p.groups.length && <EmptyHint list="groups">市区町村名を、読点で区切って書きます</EmptyHint>;
  const foot = <Footnote sectionId={s.id} text={text} value={p.footnote} k={k} />;

  const label = (i: number, v: string) =>
    editing || v.trim() ? (
      <h3 className={`lp-ind-alabel-h text-[16px] leading-snug font-semibold [overflow-wrap:anywhere]${k.cls("lp-h3")}`}>{text({ sectionId: s.id, path: `groups.${i}.label`, value: v, as: "span" })}</h3>
    ) : null;
  const note = (i: number, v: string) => text({ sectionId: s.id, path: `groups.${i}.note`, value: v, as: "p", className: "lp-ind-anote text-[13px] leading-snug [overflow-wrap:anywhere]" });
  /** 編集画面の地名の欄(1 つの文章。区切りは「、」「,」改行) */
  const edit = (i: number, v: string) => text({ sectionId: s.id, path: `groups.${i}.places`, value: v, as: "p", className: "lp-ind-places-edit text-[14px] leading-[1.9] [overflow-wrap:anywhere]" });
  /** 一覧の地名の数(新方式は、公開ページに出る数 = counts。打っている間は固定) */
  const placesN = (i: number, places: string[]) => (k.styled ? (k.counts?.[1 + i] ?? places.length) : places.length);

  if (s.variant === "tiers") {
    return (
      <IndSection type="area" k={k}>
        {head}
        {empty}
        {shown.length > 0 && (
          <ul className="lp-ind-flex" data-lp-cols={areaTierCols(n)} {...k.at("gap")}>
            {shown.map(({ group: g, i, places }, kk) => (
              <li key={i} className="lp-ind-tier rounded-2xl bg-(--lp-surface) p-6" data-first={kk === 0 ? "" : undefined} {...k.at("card")} {...itemAttrs(editing, "groups", i, "エリア")}>
                <div className="lp-ind-alabel">
                  {label(i, g.label)}
                  {note(i, g.note)}
                </div>
                {editing ? (
                  edit(i, g.places)
                ) : (
                  <ul className="lp-ind-plist">
                    {places.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
        {foot}
      </IndSection>
    );
  }

  const list = s.variant === "list";
  return (
    <IndSection type="area" k={k}>
      {head}
      {empty}
      {shown.length > 0 && (
        <div className={`lp-ind-arows${!list && n <= 1 ? " lp-ind-arows-one" : ""}`} data-lp-cols={1}>
          {shown.map(({ group: g, i, places }) => (
            <div key={i} className="lp-ind-arow" {...k.at("row")} {...itemAttrs(editing, "groups", i, "エリア")}>
              <div className="lp-ind-alabel">
                {label(i, g.label)}
                {note(i, g.note)}
              </div>
              {editing ? (
                edit(i, g.places)
              ) : list ? (
                <ul className="lp-ind-plain" data-lp-cols={areaListCols(placesN(i, places))}>
                  {places.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              ) : (
                <ul className="lp-ind-chips">
                  {places.map((x) => (
                    <li key={x} className={`lp-ind-pchip${places.length === 1 ? " lp-ind-pchip-lg" : ""}`} {...k.at("chip")}>
                      {x}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
      {foot}
    </IndSection>
  );
}
