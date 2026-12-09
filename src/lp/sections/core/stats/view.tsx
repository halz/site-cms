// 数字で見る(大きな数字 + 単位 + ラベル + 補足)。
// 並びは個数で決める(PC: 1・2・3・4・5 個はその列数、6 個は 3×2、7・8 個は 4 列で折り返し(最後の段は中央)。スマホは 2 列で、余る最後の 1 つは全幅)。
// 数字が空の項目は公開ページでは出さない。色の帯・写真の上は、自分で色を持つセクション(文字は不透明のまま)。
// 見出しを左寄せにするスタイル(力強い)では、数字の列も左寄せにして、見出しの左端と先頭の列の左端をそろえる(印 statlist・stat・statsp・statpc。lp-style.css)
import { statsCols } from "@/lp/core/columns";
import { EmptyHint, itemAttrs, LEGACY_LOOK, Photo, photoAttrs, SectionHead, sectionPad, type SectionProps, shownItems, wrap } from "@/lp/ui/section-kit";

const PC_WIDTH = ["", "@3xl:w-full", "@3xl:w-1/2", "@3xl:w-1/3", "@3xl:w-1/4", "@3xl:w-1/5"] as const;

export function Stats({ section: s, text, editing = false, look: k = LEGACY_LOOK }: SectionProps<"stats">) {
  const p = s.props;
  const items = shownItems(p.items, editing, (x) => Boolean(x.value.trim()));
  if (!items.length && !editing) return null;
  // 列数を決める個数(n): 新方式は「公開ページに出る個数」(core/rhythm.ts の counts。編集画面で打っている間は固定)。従来方式は、画面に並ぶ個数のまま。
  // 段の末尾・縦線の判定(total・ix)は、画面に並ぶ項目の位置で決める
  const total = items.length;
  const n = k.styled ? (k.counts?.[0] ?? p.items.filter((x) => x.value.trim()).length) : total;
  const cols = statsCols(n);
  const onPhoto = s.variant === "photo" && Boolean(p.image);
  const coloured = s.variant !== "row"; // 色の帯・写真の上(写真が無ければ色の帯)
  const single = n === 1;
  // 数字は 6 字(「3,000+」「¥8,888」)+ 単位 2 字まで入る。数字と単位は 1 行に収め(折り返さない)、大きさは「列の幅 ÷ 字数」から決める
  // (どの列も同じ大きさになり、数字の位置が揃う)。大きさは <p> に決め、数字は 1em・単位は 0.4em。
  // 100cqw は LP の幅、1024px は中身の最大幅(wrap)。そこから左右の余白と、列ごとの内側の余白(24px)を引いて、列の数で割る。
  // スマホは 2 列(1 列の内側 = 50cqw - 48px)
  const sp = "text-[clamp(20px,calc(10.5cqw_-_12px),48px)]";
  const valueSize = single
    ? "text-[clamp(50px,11cqw,88px)]"
    : cols >= 5
      ? `${sp} @3xl:text-[clamp(22px,calc((min(100cqw,_1024px)_-_220px)_/_24),44px)]`
      : cols === 4
        ? `${sp} @3xl:text-[clamp(28px,calc((min(100cqw,_1024px)_-_192px)_/_19.2),56px)]`
        : `${sp} @3xl:text-[clamp(32px,8cqw,64px)]`;
  // 新方式(スタイルがある): 数字の大きさの上限はスタイルのトークン(--lp-fs-num)。上の「列に収まる大きさ」は、はみ出さないための上限として --lp-stat-fit に持つ
  // (lp-style.css の lp-stat が、min(--lp-fs-num, --lp-stat-fit) にする)。従来方式は、上の text-[…] のまま
  const sp2 = "[--lp-stat-fit:clamp(20px,calc(10.5cqw_-_12px),48px)]";
  const valueFit = single
    ? "[--lp-stat-fit:clamp(50px,11cqw,88px)]"
    : cols >= 5
      ? `${sp2} @3xl:[--lp-stat-fit:clamp(22px,calc((min(100cqw,_1024px)_-_220px)_/_24),44px)]`
      : cols === 4
        ? `${sp2} @3xl:[--lp-stat-fit:clamp(28px,calc((min(100cqw,_1024px)_-_192px)_/_19.2),56px)]`
        : `${sp2} @3xl:[--lp-stat-fit:clamp(32px,8cqw,64px)]`;
  const unitSize = single ? "text-[clamp(20px,0.36em,32px)]" : "text-[max(12px,0.4em)]";
  const ink = coloured ? "" : "text-(--lp-accent)";
  const sub = coloured ? "" : "text-(--lp-muted)";
  const rule = coloured ? "border-current/35" : "border-(--lp-line)";

  const body = (
    <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
      <SectionHead sectionId={s.id} text={text} eyebrow={p.eyebrow} autoEyebrow="NUMBERS" heading={p.heading} lead={p.lead} invert={coloured} editing={editing} look={k} />
      {!p.items.length && <EmptyHint list="items">数字はまだありません</EmptyHint>}
      <ul className="flex flex-wrap justify-center" {...k.at("statlist")} {...(k.styled ? { "data-lp-cols": cols } : null)}>
        {items.map(({ item: it, i }, ix) => {
          // 縦の細線: 段の先頭には付けない(スマホは 2 列、PC は cols 列)
          const spFirst = ix % 2 === 0 || total === 1;
          const pcFirst = ix % cols === 0;
          const sp = single || (ix === total - 1 && total % 2 === 1) ? "w-full" : "w-1/2";
          return (
            <li key={i} className={`flex flex-col items-center gap-1.5 px-3 py-4 text-center ${rule} ${sp} ${PC_WIDTH[cols]} ${spFirst ? "border-l-0" : "border-l"} ${pcFirst ? "@3xl:border-l-0" : "@3xl:border-l"}`} {...itemAttrs(editing, "items", i, "数字")} {...k.at("stat", ...(spFirst ? (["statsp"] as const) : []), ...(pcFirst ? (["statpc"] as const) : []))}>
              <p className={`flex flex-wrap items-baseline justify-center gap-x-1 leading-none @3xl:flex-nowrap ${valueSize} ${ink}${k.styled ? ` ${valueFit}` : ""}${k.cls("lp-stat")}`}>
                {text({ sectionId: s.id, path: `items.${i}.value`, value: it.value, as: "span", className: `text-[1em] font-semibold tracking-tight whitespace-nowrap tabular-nums${k.cls("lp-latin")}` })}
                {text({ sectionId: s.id, path: `items.${i}.unit`, value: it.unit, as: "span", className: `${unitSize} font-semibold whitespace-nowrap` })}
              </p>
              {text({ sectionId: s.id, path: `items.${i}.label`, value: it.label, as: "p", className: `text-[14px] leading-snug font-semibold${k.cls("lp-strong")}` })}
              {text({ sectionId: s.id, path: `items.${i}.caption`, value: it.caption, as: "p", className: `text-[12px] leading-snug ${sub}` })}
            </li>
          );
        })}
      </ul>
    </div>
  );
  if (!coloured) return <section className={sectionPad} {...k.at("sec")}>{body}</section>;
  if (!onPhoto)
    return (
      <section className={`${sectionPad} bg-(--lp-accent) text-(--lp-accent-fg)${editing && s.variant === "photo" ? " relative isolate" : ""}`} {...k.at("sec")}>
        {/* 編集画面だけ: 写真のデザイン案で写真が未設定のとき、「写真を選ぶ」を出すための、見えない写真の場所(色の帯のまま) */}
        {editing && s.variant === "photo" && <div className="absolute inset-0 -z-20" {...photoAttrs("image", "背景の写真", true)} />}
        {body}
      </section>
    );
  return (
    <section className={`${sectionPad} relative isolate overflow-hidden bg-(--lp-accent) text-white`} {...k.at("sec")}>
      <div className="absolute inset-0 -z-20" data-lpm-settle data-lp-bg-photo>
        <Photo src={p.image} editing={editing} path="image" label="背景の写真" />
      </div>
      <div className="absolute inset-0 -z-10 bg-black/60" aria-hidden data-lp-bg-scrim />
      {body}
    </section>
  );
}
