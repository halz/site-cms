// 流れ(ステップを順に並べる)。
// 縦: 番号の丸 + 縦線(5 個以上は PC で左右 2 列)/ 横: カードを横に並べる(4 個以上は PC 4 列、枠が 896px 未満は 2 列)/ 写真つき: 画像枠つきのカード。
// 番号は 2 個以上のときだけ出す(1 個だけの「流れ」に 1 番は要らない。どのデザイン案も同じ)。写真つきは、写真があってもカードの角に番号を重ねる。
// 写真つきで、どのステップにも写真が無いときは、番号の面を低くする(縦に間延びしない)
// 見出しも説明も空のステップは公開ページでは出さず、番号を詰める。所要時間が空なら札を出さない
import type { CSSProperties } from "react";
import { EmptyHint, itemAttrs, Photo, photoAttrs, SectionHead, sectionPad, type SectionProps, shownItems, wrap } from "@/lp/ui/section-kit";

const pad2 = (n: number) => String(n).padStart(2, "0");

export function Flow({ section: s, text, editing = false }: SectionProps<"flow">) {
  const p = s.props;
  const steps = shownItems(p.steps, editing, (x) => Boolean(x.title.trim() || x.body.trim()));
  if (!steps.length && !editing) return null;
  const n = steps.length;
  const head = <SectionHead sectionId={s.id} text={text} eyebrow={p.eyebrow} autoEyebrow="FLOW" heading={p.heading} lead={p.lead} editing={editing} />;
  const empty = !p.steps.length && <EmptyHint list="steps">ステップはサイドバーの「内容」で追加できます</EmptyHint>;
  const title = (i: number, v: string) => text({ sectionId: s.id, path: `steps.${i}.title`, value: v, as: "p", className: "text-[17px] leading-snug font-semibold" });
  const body = (i: number, v: string) => text({ sectionId: s.id, path: `steps.${i}.body`, value: v, as: "p", className: "text-[14px] leading-[1.9] text-(--lp-muted)" });
  const duration = (i: number, v: string) =>
    editing || v.trim() ? (
      <span className="inline-flex self-start rounded-full border border-(--lp-accent) px-2.5 py-0.5 text-[12px] leading-snug font-semibold text-(--lp-accent)">
        {text({ sectionId: s.id, path: `steps.${i}.duration`, value: v, as: "span" })}
      </span>
    ) : null;

  if (s.variant === "horizontal" || s.variant === "photo") {
    const photo = s.variant === "photo";
    const cols =
      n <= 1
        ? "mx-auto w-full max-w-[560px]"
        : n === 2
          ? "@3xl:grid-cols-2"
          : n === 3
            ? "@3xl:grid-cols-3"
            : photo && n === 4
              ? "@3xl:grid-cols-2"
              : "@3xl:grid-cols-2 @4xl:grid-cols-4"; // 4 個(横)・5 個以上: 枠が 896px 以上で 4 列
    const compact = photo && n >= 5; // スマホでは画像枠を、小さな番号の面に縮める
    const numbered = n >= 2;
    const anyPhoto = steps.some(({ item }) => Boolean(item.image));
    return (
      <section className={sectionPad}>
        <div className={`${wrap} flex flex-col gap-10`}>
          {head}
          {empty}
          <ol className={`grid grid-cols-1 gap-4 ${cols}`}>
            {steps.map(({ item: st, i }, k) => (
              <li key={i} className={`flex flex-col overflow-hidden rounded-2xl bg-(--lp-surface) ${photo ? "" : "gap-3 p-6"}`} {...itemAttrs(editing, "steps", i, "ステップ")}>
                {photo && (st.image || numbered || editing) && (
                  <div className={`relative w-full ${st.image || anyPhoto ? "aspect-[4/3]" : "h-20"} ${compact ? "hidden @3xl:block" : ""}`}>
                    {st.image ? (
                      <>
                        <Photo src={st.image} editing={editing} path={`steps.${i}.image`} label={`流れ ${k + 1} 番目`} />
                        {numbered && (
                          <span className="absolute top-3 left-3 flex size-10 items-center justify-center rounded-full bg-(--lp-accent) text-[15px] leading-none font-semibold text-(--lp-accent-fg) tabular-nums" aria-hidden>
                            {pad2(k + 1)}
                          </span>
                        )}
                      </>
                    ) : (
                      <div
                        className={`flex size-full items-center justify-center bg-[linear-gradient(135deg,var(--lp-surface),var(--lp-line))] leading-none font-semibold text-(--lp-accent) tabular-nums ${anyPhoto ? "text-[clamp(44px,7cqw,64px)]" : "text-[40px]"}`}
                        {...(editing ? photoAttrs(`steps.${i}.image`, `流れ ${k + 1} 番目`, true) : { "aria-hidden": true })}
                      >
                        {pad2(k + 1)}
                      </div>
                    )}
                  </div>
                )}
                <div className={`flex flex-1 flex-col gap-3 ${photo ? "p-5" : ""}`}>
                  {/* 番号: 横は「STEP 01」/ 写真つきは画像の面・角の番号(スマホで 5 個以上は、画像を畳むので小さな番号の面)。二重には出さない */}
                  {numbered && !photo && <p className="text-[12px] leading-none font-semibold tracking-[0.2em] text-(--lp-accent)">STEP {pad2(k + 1)}</p>}
                  {numbered && photo && compact && (
                    <span className="flex size-14 items-center justify-center rounded-xl bg-(--lp-bg) text-[22px] leading-none font-semibold text-(--lp-accent) tabular-nums @3xl:hidden">{pad2(k + 1)}</span>
                  )}
                  {title(i, st.title)}
                  {body(i, st.body)}
                  <div className="mt-auto pt-1">{duration(i, st.duration)}</div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    );
  }

  // 縦: 5 個以上は PC で左右 2 列(前半を多く)。1 個だけは、番号の無い 1 枚
  const two = n >= 5;
  const perCol = two ? Math.ceil(n / 2) : n;
  if (n === 1) {
    const { item: st, i } = steps[0];
    return (
      <section className={sectionPad}>
        <div className={`${wrap} flex flex-col gap-10`}>
          {head}
          <div className="mx-auto flex w-full max-w-[640px] flex-col gap-3 rounded-2xl bg-(--lp-surface) p-6" {...itemAttrs(editing, "steps", i, "ステップ")}>
            {title(i, st.title)}
            {body(i, st.body)}
            {duration(i, st.duration)}
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className={sectionPad}>
      <div className={`${wrap} flex flex-col gap-10`}>
        {head}
        {empty}
        <ol
          className={`mx-auto grid w-full ${two ? "max-w-5xl @3xl:grid-flow-col @3xl:grid-rows-(--flow-rows) @3xl:gap-x-14" : "max-w-[640px]"}`}
          style={two ? ({ "--flow-rows": `repeat(${perCol}, auto)` } as CSSProperties) : undefined}
        >
          {steps.map(({ item: st, i }, k) => {
            const last = k === n - 1;
            const colEnd = two && (k + 1) % perCol === 0; // PC で列の末尾(線を引かない)
            return (
              <li key={i} className={`relative flex gap-4 ${last ? "pb-0" : colEnd ? "pb-8 @3xl:pb-0" : "pb-8"}`} {...itemAttrs(editing, "steps", i, "ステップ")}>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-(--lp-accent) text-[15px] leading-none font-semibold text-(--lp-accent-fg) tabular-nums" aria-hidden>
                  {k + 1}
                </span>
                {!last && <span className={`absolute top-10 bottom-0 left-5 w-px -translate-x-1/2 bg-(--lp-line) ${colEnd ? "@3xl:hidden" : ""}`} aria-hidden />}
                <div className="flex min-w-0 flex-1 flex-col gap-2 pt-1.5">
                  {title(i, st.title)}
                  {body(i, st.body)}
                  {duration(i, st.duration)}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
