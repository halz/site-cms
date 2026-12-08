// メインビジュアル
import { balance, Button, h2, Photo, photoAttrs, type SectionProps, wrap } from "@/lp/ui/section-kit";

export function Hero({ section: s, data, text, editing }: SectionProps<"hero">) {
  const p = s.props;
  // onPhoto = 写真の上に白い文字で載せる(「写真を大きく」)
  const copy = (align: string, onPhoto = false) => {
    const muted = onPhoto ? "text-white/85" : "text-(--lp-muted)";
    return (
      <div className={`flex flex-col gap-5 ${align}`} data-lpm-hero>
        {text({ sectionId: s.id, path: "eyebrow", value: p.eyebrow, as: "p", className: `text-[12px] leading-none font-medium tracking-[0.28em] ${muted}` })}
        {text({ sectionId: s.id, path: "title", value: p.title, as: "h1", className: `text-[clamp(30px,7.4cqw,60px)] leading-[1.3] font-semibold tracking-[0.03em] ${balance}` })}
        {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: `max-w-xl text-[15px] leading-[2] text-pretty @3xl:text-[16px] ${muted}` })}
        <Button button={p.button} data={data} sectionId={s.id} text={text} editing={editing} />
      </div>
    );
  };
  if (s.variant === "compact") {
    // 小さなメインビジュアル: 写真なし・ボタンなし。ページの見出し(h1)は 1 ページに 1 つ。高さは中身 + 余白(最小 168px / 広い画面 220px)
    return (
      <section className="bg-(--lp-surface)">
        <div className={`${wrap} flex min-h-[168px] items-end pt-20 pb-10 @3xl:min-h-[220px] @3xl:pt-24 @3xl:pb-14`}>
          <div className="flex flex-col gap-3 text-left" data-lpm-hero>
            {text({ sectionId: s.id, path: "eyebrow", value: p.eyebrow, as: "p", className: "text-[12px] leading-none font-medium tracking-[0.28em] text-(--lp-muted)" })}
            {text({ sectionId: s.id, path: "title", value: p.title, as: "h1", className: h2 })}
            {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: "max-w-xl text-[15px] leading-[1.9] text-pretty text-(--lp-muted)" })}
          </div>
        </div>
      </section>
    );
  }
  if (s.variant === "photo") {
    return (
      <section className="relative isolate overflow-hidden bg-(--lp-accent) text-white">
        {p.image && (
          <>
            <div className="absolute inset-0 -z-20" data-lpm-settle data-lp-bg-photo>
              <Photo src={p.image} editing={editing} path="image" label="背景の写真" />
            </div>
            <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(0_0_0/0.62),rgb(0_0_0/0.18)_60%,rgb(0_0_0/0.05))]" aria-hidden data-lp-bg-scrim />
          </>
        )}
        {/* 編集画面だけ: 写真が未設定のとき、「写真を選ぶ」を出すための、見えない写真の場所(色の面のまま) */}
        {editing && !p.image && <div className="absolute inset-0 -z-20" {...photoAttrs("image", "背景の写真", true)} />}
        <div className={`${wrap} flex min-h-[520px] items-end pt-32 pb-14 @3xl:min-h-[680px] @3xl:pb-20`}>{copy("items-start text-left", true)}</div>
      </section>
    );
  }
  if (s.variant === "split") {
    return (
      <section className="bg-(--lp-surface)">
        <div className="mx-auto grid w-full max-w-6xl @3xl:min-h-[560px] @3xl:grid-cols-2">
          <div className="flex items-center px-6 py-16 @3xl:px-12 @3xl:py-20" data-lp-split-text>
            {copy("items-start text-left")}
          </div>
          <div className="aspect-[4/3] overflow-hidden @3xl:aspect-auto" data-lp-split-photo>
            <div className="size-full" data-lpm-settle>
              <Photo src={p.image} editing={editing} path="image" label="メインの写真" />
            </div>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="relative isolate overflow-hidden bg-(--lp-surface)">
      {p.image && (
        <>
          <div className="absolute inset-0 -z-20" data-lpm-settle data-lp-bg-photo>
            <Photo src={p.image} editing={editing} path="image" label="背景の写真" />
          </div>
          <div className="absolute inset-0 -z-10 bg-(--lp-bg)/75" aria-hidden data-lp-bg-scrim />
        </>
      )}
      {editing && !p.image && <div className="absolute inset-0 -z-20" {...photoAttrs("image", "背景の写真", true)} />}
      <div className={`${wrap} flex min-h-[460px] items-center justify-center py-20 @3xl:min-h-[600px]`}>{copy("items-center text-center")}</div>
    </section>
  );
}

