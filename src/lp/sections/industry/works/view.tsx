// 施工事例(P7b)。事例を並べ、業種や種類で絞り込む。内容: 題名・札 2 つ(軸 = 業種・種類)・仕様の表(最大 4 行)・写真(任意)・番号。
// グリッド: 4:3 の写真の上に番号・題名・札・仕様の表(写真が無い事例は面。どの事例にも無ければ低い帯) / 一覧表: 写真なしの罫線の表(PC は横に仕様を並べ、スマホは縦に積む)/ ビフォーアフター: BEFORE・AFTER の 2 枚。
// 列数は core/columns.ts(worksGridCols・worksCompareCols。数えるのは絞り込み前の、公開ページに出る事例の数 = core/rhythm.ts の counts。編集画面で打っている間は固定)。
// 絞り込みは スクリプトなし: <input type="radio"> + CSS の :has()(ui/lp-industry.css)。1 回に絞り込める軸は 1 つ(「すべて」・業種の値・種類の値のどれか 1 つ)なので、合う事例が必ず 1 件以上ある(0 件の画面は作れない)。
// 最初の件数(グリッド 6・表 8・ビフォーアフター 4)と「ほかの事例も見る」は、札(分類)があるかどうかと関係なく、公開ページの事例が最初の件数を超えるときに効く(分類が空・1 種類だけで札が出ないときも)。
// :has() が使えないブラウザは、札とボタンを出さず、全部の事例を見せる。編集画面は絞り込みを動かさない(全事例を出し、札は押せない見本)。
// 空の扱い: 題名も写真も空の事例は公開ページでは出さない(一覧表は写真を持たないので、題名が空の事例は出ない)。仕様の表は、項目名が空の行・値が空の行は出さない。札は空なら出さない。
import type { CSSProperties, ReactNode } from "react";
import { worksCompareCols, worksGridCols } from "@/lp/core/columns";
import { altFor } from "@/lp/core/seo-alt";
import { IndSection, Tag } from "@/lp/ui/industry-kit";
import { EmptyHint, itemAttrs, type LpLook, type LpTextRender, LEGACY_LOOK, photoAttrs, SectionHead, type SectionProps, shownCount, shownItems } from "@/lp/ui/section-kit";
import { type WorksAxes, worksAxes, worksAxisNo, type WorksItem, worksFilled, worksFilterShown, WORKS_INITIAL, works as def } from "./def";

/** 漢数字(和のスタイルの番号。10 まで。11 以降は数字のまま) */
const KANJI = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
const COL_WEIGHT = [1.1, 1, 1.8, 0.7];

type Ctx = { sectionId: string; text: LpTextRender; k: LpLook; editing: boolean };

/**
 * 番号。pos = 公開ページに出る事例の中の順(絞り込んでも変わらない)。no(固定の番号)があれば、書いたとおり。
 * 書き方はスタイルの data-lp-num(CSS)で決まる: 「No.12」(none・plain・big。big は大きな英字)/ 数字だけを丸に入れる(badge)/ 漢数字を枠に入れる(kanji。10 まで。11 以降は数字)。
 * 漢数字を出すときも、読み上げは数字(漢数字は aria-hidden。数字は見えないだけで残す)
 */
function WorkNo({ pos, no, k }: { pos: number; no: string; k: LpLook }) {
  const fixed = no.trim();
  return (
    <span className={`lp-ind-wno${k.cls("lp-num")}`} data-fixed={fixed ? "" : undefined}>
      {!fixed && pos <= 10 && (
        <span className="lp-ind-wno-k" aria-hidden>
          {KANJI[pos]}
        </span>
      )}
      <span className="lp-ind-wno-n">{fixed || pos}</span>
    </span>
  );
}

/** 写真の枠(4:3)。写真があれば写真、無ければ面(中に番号と種類名。strip = 低い帯)。label = 編集画面の写真の呼び名 */
function WorkFace({ c, src, strip, path, label, alt = "", tag, children }: { c: Ctx; src: string | null; strip: boolean; path: string; label: string; alt?: string; tag?: string; children?: ReactNode }) {
  const mark = c.editing ? photoAttrs(path, label, src === null) : null;
  return (
    <div className={`lp-ind-face lp-ind-wface${strip && !src ? " lp-ind-face-strip" : ""}`} {...c.k.at("img")}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- お客様がアップロードした画像。サイズが決まっていないので img で出す
        <img src={src} alt={alt} className="size-full object-cover" {...mark} />
      ) : (
        <div className="lp-ind-wface-in" {...mark}>
          {children}
        </div>
      )}
      {tag && (
        <span className="lp-ind-pl" data-after={tag === "AFTER" ? "" : undefined}>
          {tag}
        </span>
      )}
    </div>
  );
}

/** 仕様の表(お客様・エリア・内容・工期。項目名が空の行・値が空の行は出さない。4 行とも空なら表そのものを出さない) */
function Spec({ c, i, it, labels }: { c: Ctx; i: number; it: WorksItem; labels: string[] }) {
  const rows = labels.map((l, ki) => ({ l: l.trim(), ki, v: it.spec[ki] })).filter((r) => r.l && (c.editing || r.v.trim()));
  if (!rows.length) return null;
  return (
    <dl className="lp-ind-wspec">
      {rows.map((r) => (
        <div key={r.ki}>
          <dt>{r.l}</dt>
          <dd>{c.text({ sectionId: c.sectionId, path: `items.${i}.spec.${r.ki}`, value: r.v, as: "span" })}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Works({ section: s, text, editing = false, look: k = LEGACY_LOOK }: SectionProps<"works">) {
  const p = s.props;
  const spots = def.photos!(p, s.variant);
  const filled = (x: WorksItem) => worksFilled(x, s.variant);
  const shown = shownItems(p.items, editing, filled);
  if (!shown.length && !editing) return null;
  const c: Ctx = { sectionId: s.id, text, k, editing };
  const pub = p.items.filter(filled);
  // 列数を決める件数(n): 新方式は公開ページに出る件数(絞り込み前。編集画面で打っている間は固定)。従来方式は、画面に並ぶ件数
  const n = shownCount(k, pub.length, shown.length);
  const head = <SectionHead sectionId={s.id} text={text} eyebrow={p.eyebrow} autoEyebrow="WORKS" heading={p.heading} lead={p.lead} editing={editing} look={k} />;
  const empty = !p.items.length && <EmptyHint list="items">事例はまだありません</EmptyHint>;
  const variant = s.variant === "table" || s.variant === "compare" ? s.variant : "grid";

  // 絞り込みの札: 公開ページに出る事例の値から作る(編集画面も同じ見本を出すが、押せない)
  const axes = worksAxes(pub);
  const filter = worksFilterShown(pub.length, axes);
  const initial = WORKS_INITIAL[variant];
  // 「ほかの事例」: 札が出るかどうか(filter)とは別。公開ページの事例が最初の件数を超えるときだけ
  const more = !editing && pub.length > initial ? pub.length - initial : 0;

  const no = (kk: number) => <WorkNo pos={kk + 1} no={shown[kk].item.no} k={k} />;
  const title = (i: number, v: string) =>
    editing || v.trim() ? (
      <h3 className={`text-[17px] leading-snug font-semibold [overflow-wrap:anywhere]${k.cls("lp-h3")}`}>{text({ sectionId: s.id, path: `items.${i}.title`, value: v, as: "span" })}</h3>
    ) : null;
  const tag = (i: number, key: "tagA" | "tagB", v: string) =>
    editing || v.trim() ? (
      <li key={key}>
        <Tag k={k}>{text({ sectionId: s.id, path: `items.${i}.${key}`, value: v, as: "span" })}</Tag>
      </li>
    ) : null;
  // 写真が無い事例(面に番号と種類名を出す)の札は、最初の軸(業種)だけ。種類(面に出す字)を札でくり返さない(新方式の公開ページ・プレビューだけ。従来方式の HTML は変えない。編集画面は、どちらの欄も直せるよう両方出す)
  const tags = (i: number, it: WorksItem, plateOnly = false) => {
    const plate = plateOnly && k.styled;
    const kindOnPlate = (it.tagB.trim() || it.tagA.trim()) || "";
    const a = tag(i, "tagA", plate && !editing && it.tagA.trim() === kindOnPlate ? "" : it.tagA);
    const b = tag(i, "tagB", plate && !editing ? "" : it.tagB);
    return a || b ? (
      <ul className="lp-ind-tags">
        {a}
        {b}
      </ul>
    ) : null;
  };
  // 絞り込みの目印(公開ページだけ): 値の番号(軸に無い値・空は空)
  const attrs = (it: WorksItem) => (editing ? null : { "data-a": worksAxisNo(axes.a, it.tagA) || "", "data-b": worksAxisNo(axes.b, it.tagB) || "" });

  let body: ReactNode = null;
  if (shown.length) {
    if (variant === "table") {
      // 一覧表: 本物の表(見出しの行・行の見出しつき)。表の部品は display を変えるので、役割(role)も付ける
      const cols = p.specLabels.map((l, ki) => ({ l: l.trim(), ki })).filter((x) => x.l && (editing || shown.some(({ item }) => item.spec[x.ki].trim())));
      const wsum = cols.reduce((a, x) => a + COL_WEIGHT[x.ki], 0);
      const grid = ["minmax(0,1.5fr)", ...cols.map((x) => `minmax(0,${((3 * COL_WEIGHT[x.ki]) / wsum).toFixed(3)}fr)`)].join(" ");
      body = (
        <table className="lp-ind-wtable" role="table" data-lp-cols={1} data-solo={shown.length === 1 ? "" : undefined} style={{ "--lp-wgrid": cols.length ? grid : "minmax(0,1fr)" } as CSSProperties}>
          <thead className="lp-ind-wthead" role="rowgroup">
            <tr className="lp-ind-wtr" role="row">
              <th scope="col" role="columnheader">
                事例
              </th>
              {cols.map((x) => (
                <th key={x.ki} scope="col" role="columnheader">
                  {x.l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {shown.map(({ item: it, i }, kk) => (
              <tr key={i} className="lp-ind-wtr lp-ind-work" role="row" {...attrs(it)} {...itemAttrs(editing, "items", i, "事例")}>
                <th scope="row" role="rowheader" className="lp-ind-wt">
                  {no(kk)}
                  {title(i, it.title)}
                  {tags(i, it)}
                </th>
                {cols.map((x) => {
                  const v = it.spec[x.ki];
                  return (
                    <td key={x.ki} role="cell" className="lp-ind-wc" data-empty={v.trim() ? undefined : ""}>
                      <span className="lp-ind-wcl" aria-hidden>
                        {x.l}
                      </span>
                      <span className="lp-ind-wcv">{text({ sectionId: s.id, path: `items.${i}.spec.${x.ki}`, value: v, as: "span" })}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      );
    } else {
      const compare = variant === "compare";
      const anyPhoto = shown.some(({ item }) => Boolean(item.image) || (compare && Boolean(item.imageBefore)));
      const cols = compare ? worksCompareCols(n) : worksGridCols(n);
      body = (
        <ul className="lp-ind-flex lp-ind-wlist" data-lp-cols={cols} data-solo={n === 1 ? "" : undefined} {...k.at("gap")}>
          {shown.map(({ item: it, i }, kk) => {
            const pair = compare && Boolean(it.imageBefore);
            const hasPhoto = Boolean(it.image) || pair;
            const kind = (it.tagB.trim() || it.tagA.trim()) || "";
            // 写真が無い事例の面(番号と種類名)。どの事例にも写真が無いときは低い帯
            const plate = (
              <>
                {no(kk)}
                {kind && (
                  <span className="lp-ind-wkind" aria-hidden>
                    {kind}
                  </span>
                )}
              </>
            );
            return (
              <li key={i} className="lp-ind-wcard lp-ind-pcard lp-ind-work rounded-2xl bg-(--lp-surface)" {...attrs(it)} {...k.at("flush")} {...itemAttrs(editing, "items", i, "事例")}>
                {pair ? (
                  <div className="lp-ind-pair">
                    <WorkFace c={c} src={it.imageBefore} strip={false} path={`items.${i}.imageBefore`} label={`事例 ${kk + 1} 番目の BEFORE`} alt={altFor(spots, `items.${i}.imageBefore`)} tag="BEFORE" />
                    <WorkFace c={c} src={it.image} strip={false} path={`items.${i}.image`} label={`事例 ${kk + 1} 番目の AFTER`} alt={altFor(spots, `items.${i}.image`)} tag="AFTER" />
                  </div>
                ) : (
                  <WorkFace c={c} src={it.image} strip={!anyPhoto} path={`items.${i}.image`} label={`事例 ${kk + 1} 番目`} alt={altFor(spots, `items.${i}.image`)}>
                    {plate}
                  </WorkFace>
                )}
                <div className="lp-ind-wbody">
                  {hasPhoto && no(kk)}
                  {title(i, it.title)}
                  {tags(i, it, !hasPhoto)}
                  <Spec c={c} i={i} it={it} labels={p.specLabels} />
                </div>
              </li>
            );
          })}
        </ul>
      );
    }
  }

  return (
    <IndSection type="works" k={k}>
      {head}
      {empty}
      {shown.length > 0 && (
        <div className="lp-works" data-v={variant} data-editing={editing ? "" : undefined}>
          {filter && <Filter sectionId={s.id} axes={axes} labels={p.axisLabels} editing={editing} styled={k.styled} />}
          {body}
          {more > 0 && (
            <>
              <input className="lp-wf-more-in sr-only" type="checkbox" id={`m-${s.id}`} />
              <label className="lp-wf-more" htmlFor={`m-${s.id}`} {...k.at("btn")}>
                <span className="lp-wf-more-on">ほかの事例も見る（{more} 件）</span>
                <span className="lp-wf-more-off">{k.styled ? "表示を減らす" : <>最初の {initial} 件だけにもどす</>}</span>
              </label>
            </>
          )}
        </div>
      )}
    </IndSection>
  );
}

/**
 * 絞り込みの札(ラジオ)。ラジオは見えない。札(label)と同じ高さ(輪郭の分だけ上下に広い)・幅 1px で、札の中央に重ねる(lp-wf-c)。矢印キーで札を移ると、ブラウザが焦点のラジオまで行をスクロールする(スクリプトなし)。✓ は選んだ札の左の余白に重ねるので、選んでも札の幅は変わらない。「すべて」は最初の行に置く。1 つのグループ(name = f-セクション ID)なので、選べるのは 1 つだけ(軸をまたいで 1 つ。矢印キーで移れる)。
 * 編集画面は動かさず(絞り込みで、編集中の事例が消えないように)、押せない見本と案内を出す
 */
function Filter({ sectionId, axes, labels, editing, styled }: { sectionId: string; axes: WorksAxes; labels: string[]; editing: boolean; styled: boolean }) {
  const name = `f-${sectionId}`;
  const rows = ([["a", axes.a, labels[0]], ["b", axes.b, labels[1]]] as const).filter(([, vals]) => vals.length > 0);
  if (editing) {
    return (
      <div className="lp-wf lp-wf-edit">
        {rows.map(([key, vals, label], ri) => (
          <div key={key} className="lp-wf-row">
            <span className="lp-wf-k">{label.trim()}</span>
            <div className="lp-wf-chips" inert>
              {ri === 0 && <span className="lp-wf-chip">すべて</span>}
              {vals.map((v) => (
                <span key={v} className="lp-wf-chip">
                  {v}
                </span>
              ))}
            </div>
          </div>
        ))}
        <p className="lp-wf-note">公開ページで、お客様がここから絞り込めます（編集中は動きません）。</p>
      </div>
    );
  }
  return (
    <fieldset className="lp-wf">
      <legend className="sr-only">事例を絞り込む</legend>
      {rows.map(([key, vals, label], ri) => (
        // 新方式(P8 の前の修正 F10): 名前は、札の横スクロールの列(lp-wf-chips)につける「{軸の名前}でしぼりこむ」(軸の名前が空なら「しぼりこむ」)。従来方式は、これまでのまま(行に付ける)
        <div key={key} className="lp-wf-row" {...(styled ? null : { role: "group", "aria-label": label.trim() || "絞り込み" })}>
          <span className="lp-wf-k" aria-hidden>
            {label.trim()}
          </span>
          <div className="lp-wf-chips" {...(styled ? { role: "group", "aria-label": label.trim() ? `${label.trim()}でしぼりこむ` : "しぼりこむ" } : null)}>
            {ri === 0 && (
              <span className="lp-wf-c">
                <input className="lp-wf-in" type="radio" name={name} id={`${name}-all`} data-f="all" defaultChecked />
                <label htmlFor={`${name}-all`}>すべて</label>
              </span>
            )}
            {vals.map((v, vi) => (
              <span key={v} className="lp-wf-c">
                <input className="lp-wf-in" type="radio" name={name} id={`${name}-${key}${vi + 1}`} data-f={`${key}${vi + 1}`} />
                <label htmlFor={`${name}-${key}${vi + 1}`}>{v}</label>
              </span>
            ))}
          </div>
        </div>
      ))}
    </fieldset>
  );
}
