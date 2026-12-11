// サービス一覧(P7a)。名前・説明・札で、取り扱いの内容を並べる。
// カード: 写真なし。頭文字のマーク(48px)+ 名前・説明・札(スマホは 1 列でマークが左・文章が右 / PC は 1 件のときだけ 560px の横並び。2 件以上は、マークが上)/ 一覧: 左に名前・右に説明と札の行(6 件以上は PC で 2 列)/ 写真つき: 4:3 の写真(任意。無い項目は頭文字の大きな面。どれにも無ければ低い帯。PC で 1 件のときだけ、写真を左 50%・文章を右に割る。縦横の向きは CSS の flex-direction)
// 列数は core/columns.ts の serviceCols(新方式は、公開ページに出る件数 = core/rhythm.ts の counts。編集画面で打っている間は固定)。
// 名前も説明も空の項目は公開ページでは出さない(件数・列数も数え直す)。名前が空で説明だけの項目は、説明だけ。頭文字は名前の先頭の 1 文字(名前が空ならマークなし)。札・注・写真は、空なら出さない
import { serviceCols, serviceListCols } from "@/lp/core/columns";
import { altFor } from "@/lp/core/seo-alt";
import { Face, Footnote, IndSection, Mark, Tag } from "@/lp/ui/industry-kit";
import { EmptyHint, itemAttrs, LEGACY_LOOK, SectionHead, type SectionProps, shownCount, shownItems } from "@/lp/ui/section-kit";
import { service as def, type ServiceItem, serviceFilled } from "./def";

export function Service({ section: s, text, editing = false, look: k = LEGACY_LOOK }: SectionProps<"service">) {
  const p = s.props;
  const spots = def.photos!(p, s.variant);
  const shown = shownItems(p.items, editing, serviceFilled);
  if (!shown.length && !editing) return null;
  // 列数を決める件数(n): 新方式は公開ページに出る件数(編集画面で打っている間は固定)。従来方式は、画面に並ぶ件数
  const n = shownCount(k, p.items.filter(serviceFilled).length, shown.length);
  const head = <SectionHead sectionId={s.id} text={text} eyebrow={p.eyebrow} autoEyebrow="SERVICE" heading={p.heading} lead={p.lead} editing={editing} look={k} />;
  const empty = !p.items.length && <EmptyHint list="items">サービスはまだありません</EmptyHint>;
  const foot = <Footnote sectionId={s.id} text={text} value={p.footnote} k={k} />;

  const name = (i: number, v: string) =>
    editing || v.trim() ? (
      <h3 className={`text-[17px] leading-snug font-semibold [overflow-wrap:anywhere]${k.cls("lp-h3")}`}>{text({ sectionId: s.id, path: `items.${i}.name`, value: v, as: "span" })}</h3>
    ) : null;
  const desc = (i: number, v: string) => text({ sectionId: s.id, path: `items.${i}.desc`, value: v, as: "p", className: `text-[14px] leading-[1.9] text-(--lp-muted) [overflow-wrap:anywhere]${k.cls("lp-body")}` });
  const tags = (i: number, it: ServiceItem) => {
    const rows = it.tags.map((t, ti) => ({ t, ti })).filter((x) => editing || x.t.trim());
    if (!rows.length) return null;
    return (
      <ul className="lp-ind-tags">
        {rows.map(({ t, ti }) => (
          <li key={ti}>
            <Tag k={k}>{text({ sectionId: s.id, path: `items.${i}.tags.${ti}`, value: t, as: "span" })}</Tag>
          </li>
        ))}
      </ul>
    );
  };
  const text3 = (i: number, it: ServiceItem) => (
    <div className="lp-ind-sbody">
      {name(i, it.name)}
      {desc(i, it.desc)}
      {tags(i, it)}
    </div>
  );

  if (s.variant === "list") {
    return (
      <IndSection type="service" k={k}>
        {head}
        {empty}
        {shown.length > 0 && (
          <ul className="lp-ind-slist" data-lp-cols={serviceListCols(n)}>
            {shown.map(({ item: it, i }) => (
              <li key={i} className="lp-ind-srow" {...k.at("row")} {...itemAttrs(editing, "items", i, "サービス")}>
                <div className="lp-ind-srow-name">{name(i, it.name)}</div>
                <div className="lp-ind-sbody">
                  {desc(i, it.desc)}
                  {tags(i, it)}
                </div>
              </li>
            ))}
          </ul>
        )}
        {foot}
      </IndSection>
    );
  }

  const photo = s.variant === "photo";
  const anyPhoto = shown.some(({ item }) => Boolean(item.image));
  return (
    <IndSection type="service" k={k}>
      {head}
      {empty}
      {shown.length > 0 && (
        <ul className="lp-ind-flex" data-lp-cols={serviceCols(n)} {...k.at("gap")}>
          {shown.map(({ item: it, i }, kk) =>
            photo ? (
              <li key={i} className="lp-ind-scard lp-ind-pcard overflow-hidden rounded-2xl bg-(--lp-surface)" {...k.at("flush")} {...itemAttrs(editing, "items", i, "サービス")}>
                <Face src={it.image} name={it.name} k={k} strip={!anyPhoto} editing={editing} path={`items.${i}.image`} label={`サービス ${kk + 1} 番目`} alt={altFor(spots, `items.${i}.image`)} />
                <div className="p-5">{text3(i, it)}</div>
              </li>
            ) : (
              <li key={i} className="lp-ind-scard rounded-2xl bg-(--lp-surface) p-6" {...k.at("card")} {...itemAttrs(editing, "items", i, "サービス")}>
                <Mark name={it.name} />
                {text3(i, it)}
              </li>
            ),
          )}
        </ul>
      )}
      {foot}
    </IndSection>
  );
}
