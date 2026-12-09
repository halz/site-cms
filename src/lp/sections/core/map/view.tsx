// Google マップ(地図と、経路のボタン。Instagram・Google 連携)
import { Headline, EmptyHint, h2, LEGACY_LOOK, MapFrame, sectionPad, type SectionProps, wrap } from "@/lp/ui/section-kit";

export function GoogleMap({ section: s, data, text, editing, look: k = LEGACY_LOOK }: SectionProps<"map">) {
  const p = s.props;
  const { embedUrl, directionsUrl } = data.map;
  if (!embedUrl && !directionsUrl && !editing) return null;
  const pill = "inline-flex min-h-12 items-center justify-center rounded-full px-7 py-3 text-[15px] leading-tight font-semibold tracking-[0.04em] transition-opacity hover:opacity-85";
  // 行き先が無いボタンは、公開ページでは出さない(編集画面では薄く出して、文字を直せるようにする)
  const linkButton = (href: string | null, path: "directionsLabel", value: string, cls: string) => {
    if ((!href || !value.trim()) && !editing) return null;
    const label = text({ sectionId: s.id, path, value, as: "span" });
    return href ? (
      <a href={href} target="_blank" rel="noopener noreferrer" className={`${pill} ${cls}`} {...k.at("btn")} data-lp-btn>
        {label}
      </a>
    ) : (
      <span className={`${pill} ${cls} opacity-45`} {...k.at("btn")} title="行き先が未設定のため、お客様には表示されないボタンです">
        {label}
      </span>
    );
  };
  const buttons = (
    <div className={`flex flex-wrap gap-3 ${s.variant === "split" ? "" : "justify-center"}`}>
      {linkButton(directionsUrl, "directionsLabel", p.directionsLabel, "bg-(--lp-accent) text-(--lp-accent-fg)")}
    </div>
  );
  const heading = <Headline section={s} look={k} text={text} editing={editing}>{text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}</Headline>;
  const address = p.showAddress && data.shop.address.trim() ? <p className="text-[15px] leading-relaxed whitespace-pre-line">{data.shop.address}</p> : null;
  const note = text({ sectionId: s.id, path: "note", value: p.note, as: "p", className: "text-[14px] leading-relaxed text-(--lp-muted)" });
  const hint =
    editing && !embedUrl ? (
      <EmptyHint>{directionsUrl ? "地図の埋め込みは提供側の設定がまだのため、公開ページには経路のボタンだけが出ます" : "設定 → 店舗情報 で住所を入れると、地図と経路のボタンが出ます"}</EmptyHint>
    ) : null;
  const map = (cls: string) => hint ?? <MapFrame data={data} className={`w-full overflow-hidden rounded-2xl ${cls}`} look={k} />;

  if (s.variant === "split") {
    return (
      <section className={sectionPad} {...k.at("sec")}>
        <div className={`${wrap} grid items-center gap-8 @3xl:grid-cols-[2fr_3fr] @3xl:gap-12`}>
          <div className="flex flex-col gap-4">
            {heading}
            {data.shop.name.trim() && <p className="text-[15px] text-(--lp-muted)">{data.shop.name}</p>}
            {address}
            {note}
            {buttons}
          </div>
          {map("aspect-[4/3]")}
        </div>
      </section>
    );
  }
  if (s.variant === "card") {
    return (
      <section className={sectionPad} {...k.at("sec")}>
        <div className={wrap}>
          <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 rounded-3xl bg-(--lp-surface) px-6 py-10 text-center @3xl:px-12 @3xl:py-14" {...k.at("flush")}>
            {heading}
            {map("aspect-[4/3] @3xl:aspect-[16/9]")}
            {address}
            {note}
            {buttons}
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className={sectionPad} {...k.at("sec")}>
      <div className={`${wrap} flex flex-col items-center gap-6 text-center`}>
        {heading}
        {map("aspect-[4/3] @3xl:aspect-[21/9]")}
        {address}
        {note}
        {buttons}
      </div>
    </section>
  );
}

