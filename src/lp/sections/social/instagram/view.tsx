// Instagram(接続した Instagram の新しい投稿。Instagram・Google 連携)
import { LeadHint, Headline, EmptyHint, h2, LEGACY_LOOK, sectionPad, type SectionProps, wrap } from "@/lp/ui/section-kit";

export function Instagram({ section: s, data, text, editing, look: k = LEGACY_LOOK }: SectionProps<"instagram">) {
  const p = s.props;
  const ig = data.instagram;
  const posts = (ig?.posts ?? []).slice(0, p.count);
  // 投稿が無くても、アカウント名があれば「フォロー」のボタンだけの帯として出す(接続しない使い方)
  const followOnly = Boolean(ig) && p.showButton && p.buttonLabel.trim() !== "";
  if (!posts.length && !editing && !followOnly) return null;
  const scroll = s.variant === "scroll";
  const tile = (post: (typeof posts)[number]) =>
    post.src === null ? (
      // 画像の URL が返らなかった動画(著作権のある音源つきなど)の代わりのタイル。投稿へのリンクにする
      <a href={post.permalink} target="_blank" rel="noopener noreferrer" className="lp-ig-ph block aspect-square overflow-hidden rounded-xl bg-(--lp-surface)" {...k.at("img")} aria-label={post.alt ? `Instagram の動画を開く: ${post.alt}` : "Instagram の動画を開く"}>
        <span className="lp-ig-ph-play" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="20" height="20" focusable="false">
            <path d="M8 5.5v13l11-6.5z" fill="currentColor" />
          </svg>
        </span>
        {post.video && <span className="lp-ig-ph-tag">リール</span>}
      </a>
    ) : (
      <a href={post.permalink} target="_blank" rel="noopener noreferrer" className="block aspect-square overflow-hidden rounded-xl bg-(--lp-surface)" {...k.at("img")} aria-label={post.alt ? `Instagram の投稿: ${post.alt}` : "Instagram の投稿"}>
        {/* eslint-disable-next-line @next/next/no-img-element -- 取り込んだ写真をそのまま出す */}
        <img src={post.src} alt={post.alt} loading="lazy" className="size-full object-cover transition-transform duration-300 hover:scale-[1.03]" />
      </a>
    );
  return (
    <section className={sectionPad} {...k.at("sec")}>
      <div className={`${scroll ? "" : wrap} flex flex-col gap-8`} {...k.at("stack")}>
        <div className={`flex flex-col items-center gap-3 text-center ${scroll ? wrap : ""}`} {...k.at("head")}>
          <Headline section={s} look={k} text={text} editing={editing}>{text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}</Headline>
          {ig && <p className="text-[14px] text-(--lp-muted)">@{ig.username}</p>}
          {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: `max-w-2xl text-[15px] text-(--lp-muted)${k.cls("lp-lead")}` })}
          <LeadHint look={k} editing={editing} heading={p.heading} lead={p.lead} />
        </div>
        {!posts.length && editing && (
          <EmptyHint>
            {ig?.connected
              ? "Instagram の投稿を取り込むと、ここに並びます（設定 → Instagram 連携 で「今すぐ取り込む」）"
              : ig
                ? "投稿を並べるには、設定 → Instagram 連携 で Instagram を接続してください（いまはフォローのボタンだけが出ます）"
                : "設定 → Instagram 連携 でアカウント名を入れるか接続すると、ここに出ます"}
          </EmptyHint>
        )}
        {posts.length > 0 &&
          (scroll ? (
            <ul className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 pb-2 @3xl:px-10" {...k.at("gap")} data-lpm-row>
              {posts.map((post) => (
                <li key={post.id} className="w-[60%] shrink-0 snap-start @3xl:w-[280px]">
                  {tile(post)}
                </li>
              ))}
            </ul>
          ) : (
            <ul className="grid grid-cols-3 gap-1.5 @3xl:gap-3" {...k.at("gap")}>
              {posts.map((post) => (
                <li key={post.id}>{tile(post)}</li>
              ))}
            </ul>
          ))}
        {ig && p.showButton && (editing || p.buttonLabel.trim()) && (
          <div className={`flex justify-center ${scroll ? wrap : ""}`}>
            <a
              href={ig.profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-(--lp-accent) px-8 py-3 text-[15px] leading-tight font-semibold tracking-[0.06em] text-(--lp-accent) transition-opacity hover:opacity-85"
              {...k.at("btn")}
              data-lp-btn
            >
              {text({ sectionId: s.id, path: "buttonLabel", value: p.buttonLabel, as: "span" })}
            </a>
          </div>
        )}
      </div>
    </section>
  );
}

