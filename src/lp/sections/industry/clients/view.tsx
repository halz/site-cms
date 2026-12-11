// 取引先(P7a)。お取引先の名前・ロゴを並べる(許可のある範囲で)。
// 名前: 文字のチップ(種別があれば札)/ ロゴ: 3:2 のタイルに高さ 40px のロゴ(縦横比を保つ。ロゴが無い項目は名前の文字)/ 種別ごと: 種別の見出し(h3)+ 名前(2 種別以上は 2 列、間 56px。種別が空の項目は最後のグループ。ほかに種別があるときだけ、見出し「その他」を付ける)
// 列数は core/columns.ts の clientsCols(PC。スマホは 2 列・1 件は 1 列)。新方式は、公開ページに出る件数(core/rhythm.ts の counts。編集画面で打っている間は固定)。
// 名前もロゴも空の項目は公開ページでは出さない。ロゴだけの項目はロゴを出す(名前が空のロゴの alt は空)。ロゴの alt は名前
import { clientsCols } from "@/lp/core/columns";
import { groupByKind } from "@/lp/core/industry";
import { Footnote, IndSection, Tag } from "@/lp/ui/industry-kit";
import { EmptyHint, itemAttrs, LEGACY_LOOK, photoAttrs, SectionHead, type SectionProps, shownCount, shownItems } from "@/lp/ui/section-kit";
import { type ClientsItem, clientsFilled } from "./def";

export function Clients({ section: s, text, editing = false, look: k = LEGACY_LOOK }: SectionProps<"clients">) {
  const p = s.props;
  const shown = shownItems(p.items, editing, clientsFilled);
  if (!shown.length && !editing) return null;
  const pub = p.items.filter(clientsFilled);
  const n = shownCount(k, pub.length, shown.length);
  const head = <SectionHead sectionId={s.id} text={text} eyebrow={p.eyebrow} autoEyebrow="CLIENTS" heading={p.heading} lead={p.lead} editing={editing} look={k} />;
  const empty = !p.items.length && <EmptyHint list="items">お取引先の名前を書きます(許可のある範囲で)</EmptyHint>;
  const foot = <Footnote sectionId={s.id} text={text} value={p.footnote} k={k} />;

  const name = (i: number, v: string, cls = "") => text({ sectionId: s.id, path: `items.${i}.name`, value: v, as: "p", className: `lp-ind-cname-text text-[14px] leading-snug font-semibold [overflow-wrap:anywhere]${k.cls("lp-strong")} ${cls}` });
  const logo = (i: number, it: ClientsItem) =>
    // eslint-disable-next-line @next/next/no-img-element -- お客様がアップロードした画像。サイズが決まっていないので img で出す
    it.logo ? <img src={it.logo} alt={it.name.trim()} className="lp-ind-logo" {...(editing ? photoAttrs(`items.${i}.logo`, `取引先 ${i + 1} 番目のロゴ`, false) : null)} /> : null;
  /** 名前が空でロゴだけのとき(名前・種別ごとのデザイン)は、ロゴを出す */
  const nameOrLogo = (i: number, it: ClientsItem) => (it.name.trim() || editing || !it.logo ? name(i, it.name) : logo(i, it));

  let content;
  if (s.variant === "logos") {
    content = (
      <ul className="lp-ind-cl lp-ind-cl-logos" data-lp-cols={clientsCols(n)} {...k.at("gap")}>
        {shown.map(({ item: it, i }) => (
          <li key={i} className="lp-ind-ltile" {...k.at("shape")} {...itemAttrs(editing, "items", i, "取引先")}>
            {editing ? (
              <>
                {it.logo ? logo(i, it) : (
                  <span className="lp-ind-logo-slot" {...photoAttrs(`items.${i}.logo`, `取引先 ${i + 1} 番目のロゴ`, true)}>
                    ロゴを選ぶ
                  </span>
                )}
                {name(i, it.name, "text-center")}
              </>
            ) : it.logo ? (
              logo(i, it)
            ) : (
              name(i, it.name, "text-center")
            )}
          </li>
        ))}
      </ul>
    );
  } else if (s.variant === "kinds") {
    const groups = groupByKind(shown, k.styled ? "その他" : undefined);
    // 種別の数(見出しのある種別): 新方式は counts(打っている間は固定)
    const hasKinds = groups.some((g) => g.kind);
    const kinds = k.styled ? (k.counts?.[1] ?? new Set(pub.map((x) => x.kind.trim()).filter(Boolean)).size) : groups.filter((g) => g.kind).length;
    content = (
      <div className="lp-ind-kinds" data-lp-cols={kinds >= 2 ? 2 : 1}>
        {groups.map((g) => (
          <section key={g.kind || "none"} className="lp-ind-kgrp">
            {(g.kind || hasKinds) && <h3 className={`lp-ind-kgrp-h text-[15px] leading-snug font-semibold [overflow-wrap:anywhere]${k.cls("lp-h3")}`}>{g.kind || "その他"}</h3>}
            <ul className="lp-ind-kn">
              {g.items.map(({ item: it, i }) => (
                <li key={i} {...itemAttrs(editing, "items", i, "取引先")}>
                  {nameOrLogo(i, it)}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    );
  } else {
    content = (
      <ul className="lp-ind-cl" data-lp-cols={clientsCols(n)} {...k.at("gap")}>
        {shown.map(({ item: it, i }) => (
          <li key={i} className="lp-ind-cname" {...itemAttrs(editing, "items", i, "取引先")}>
            {nameOrLogo(i, it)}
            {(it.kind.trim() || editing) && (
              <Tag k={k}>{text({ sectionId: s.id, path: `items.${i}.kind`, value: it.kind, as: "span" })}</Tag>
            )}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <IndSection type="clients" k={k}>
      {head}
      {empty}
      {shown.length > 0 && content}
      {foot}
    </IndSection>
  );
}
