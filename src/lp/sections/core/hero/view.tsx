// メインビジュアル
import { balance, Button, h2, LEGACY_LOOK, Photo, photoAttrs, type SectionProps, wrap } from "@/lp/ui/section-kit";

export function Hero({ section: s, data, text, editing, look: k = LEGACY_LOOK }: SectionProps<"hero">) {
  const p = s.props;
  // スタイルがあるページ(新方式)で写真が無い「写真を大きく」は、色の面(accent)の上に載る = 文字は accent-fg(写真の上だけが白)
  const onBand = k.styled && !p.image;
  // onPhoto = 写真の上に白い文字で載せる(「写真を大きく」)
  // behind = 写真が文字の後ろにある(中央寄せ・写真を大きく、で写真を入れたとき。左右分割は写真が横なので含まない)。
  // 新方式では、その上の導入文は補助の薄い色にせず、見出しと同じ文字色にする(P5c。デザイナーの G2: 柄・薄い紫の上で読めない)。従来方式は変えない
  const copy = (align: string, onPhoto = false, centered = false, behind = false) => {
    const same = k.styled && behind;
    // 英字ラベルの色は従来のまま(PR #14 と同じ: 中央+写真は lp-eyebrow の色・飾り、写真を大きく+写真は白 85%)。変えるのは導入文だけ
    const muted = onPhoto ? (onBand ? "text-current" : "text-white/85") : "text-(--lp-muted)";
    const leadMuted = onPhoto ? (onBand ? "text-current" : same ? "text-white" : "text-white/85") : same ? "text-current" : "text-(--lp-muted)";
    // 写真・色の面の上は、文字色が決まっている: 英字ラベルは lp-eyebrow(色・地の飾りがある)ではなく書体だけ(lp-latin)、要約は本文(lp-body。色なし)にする
    const eyebrow = onPhoto ? "lp-latin" : "lp-eyebrow";
    // lp-lead は色(補助の色)を決めるので、見出しと同じ色にするときは、色を決めない lp-body(大きさ・行の高さは同じ)
    const lead = onPhoto || same ? "lp-body" : "lp-lead";
    return (
      <div className={`flex flex-col gap-5 ${align}`} data-lpm-hero {...(centered ? k.at("start", "col") : null)}>
        {text({ sectionId: s.id, path: "eyebrow", value: p.eyebrow, as: "p", className: `text-[12px] leading-none font-medium tracking-[0.28em] ${muted}${k.cls(eyebrow, "lp-nonum")}` })}
        {text({ sectionId: s.id, path: "title", value: p.title, as: "h1", className: `text-[clamp(30px,7.4cqw,60px)] leading-[1.3] font-semibold tracking-[0.03em] ${balance}` })}
        {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: `max-w-xl text-[15px] leading-[2] text-pretty @3xl:text-[16px] ${leadMuted}${k.cls(lead)}` })}
        <Button button={p.button} data={data} tone={onBand && onPhoto ? "invert" : "accent"} sectionId={s.id} text={text} editing={editing} look={k} />
      </div>
    );
  };
  if (s.variant === "compact") {
    // 小さなメインビジュアル: 写真なし・ボタンなし。ページの見出し(h1)は 1 ページに 1 つ。高さは中身 + 余白(最小 168px / 広い画面 220px)
    return (
      <section className="bg-(--lp-surface)">
        <div className={`${wrap} flex min-h-[168px] items-end pt-20 pb-10 @3xl:min-h-[220px] @3xl:pt-24 @3xl:pb-14`}>
          <div className="flex flex-col gap-3 text-left" data-lpm-hero>
            {text({ sectionId: s.id, path: "eyebrow", value: p.eyebrow, as: "p", className: `text-[12px] leading-none font-medium tracking-[0.28em] text-(--lp-muted)${k.cls("lp-eyebrow", "lp-nonum")}` })}
            {text({ sectionId: s.id, path: "title", value: p.title, as: "h1", className: h2 })}
            {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: `max-w-xl text-[15px] leading-[1.9] text-pretty text-(--lp-muted)${k.cls("lp-lead")}` })}
          </div>
        </div>
      </section>
    );
  }
  if (s.variant === "photo") {
    return (
      <section className={`relative isolate overflow-hidden bg-(--lp-accent) ${onBand ? "text-(--lp-accent-fg)" : "text-white"}`}>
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
        <div className={`${wrap} flex min-h-[520px] items-end pt-32 pb-14 @3xl:min-h-[680px] @3xl:pb-20`} {...k.at("hero", "heroPhoto")}>{copy("items-start text-left", true, false, Boolean(p.image))}</div>
      </section>
    );
  }
  if (s.variant === "split") {
    return (
      <section className="bg-(--lp-surface)">
        <div className="mx-auto grid w-full max-w-6xl @3xl:min-h-[560px] @3xl:grid-cols-2" {...k.at("heroMin")}>
          <div className="flex items-center px-6 py-16 @3xl:px-12 @3xl:py-20" {...k.at("heroPad")} data-lp-split-text>
            {copy("items-start text-left")}
          </div>
          <div className="aspect-[4/3] overflow-hidden @3xl:aspect-auto" {...k.at("img", "heroImg")} data-lp-split-photo>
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
      <div className={`${wrap} flex min-h-[460px] items-center justify-center py-20 @3xl:min-h-[600px]`} {...k.at("hero", "startx")}>{copy("items-center text-center", false, true, Boolean(p.image))}</div>
    </section>
  );
}

