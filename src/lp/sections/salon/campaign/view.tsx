// キャンペーン(自由に書く告知 + 「プロモーション」のセット価格)
import { autoEyebrow, showsEyebrow } from "@/lp/core/chapters";
import { withEyebrowJa } from "@/lp/core/eyebrow-ja";
import { altFor } from "@/lp/core/seo-alt";
import { yen } from "@/lp/host/format";
import { balance, Button, LEGACY_LOOK, Photo, sectionPad, type SectionProps, wrap } from "@/lp/ui/section-kit";
import { campaign as def } from "./def";

export function Campaign({ section: s, data, text, editing, look: k = LEGACY_LOOK }: SectionProps<"campaign">) {
  const p = s.props;
  const promos = p.showPromotions ? data.promotions.filter((x) => !p.hiddenPromotionIds.includes(x.id)) : [];
  const banner = s.variant === "banner";
  // 色帯の上の文字は、新方式では薄くしない(不透明度 100%。帯の文字色 accent-fg のまま)
  const muted = banner ? (k.styled ? "" : "opacity-85") : "text-(--lp-muted)";
  const list = (
    <>
      {promos.length > 0 && (
        <ul className="flex w-full flex-col gap-2 text-left">
          {promos.map((x) => (
            <li
              key={x.id}
              className={`flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl px-5 py-4 ${banner ? (k.styled ? "bg-(--lp-bg) text-(--lp-fg)" : "bg-(--lp-accent-fg) text-(--lp-fg)") : "bg-(--lp-bg)"}`}
              {...k.at("shape")}
            >
              <div className="min-w-0 flex-1">
                <p className={`text-[15px] font-semibold${k.cls("lp-strong")}`}>{x.name}</p>
                <p className="text-[12px] text-(--lp-muted)">{x.menuText}</p>
              </div>
              <p className="flex items-baseline gap-2 tabular-nums">
                {x.regularPrice > x.setPrice && <span className={`text-[13px] text-(--lp-muted) line-through${k.cls("lp-latin")}`}>{yen(x.regularPrice)}</span>}
                <span className={`text-[20px] font-semibold text-(--lp-accent)${k.cls("lp-latin")}`}>{yen(x.setPrice)}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
      {editing && p.showPromotions && !data.promotions.length && (
        <p className={`text-[13px] ${muted}`}>（いま使えるプロモーションはありません。「プロモーション」で作ると、ここに自動で出ます）</p>
      )}
    </>
  );
  // 英字ラベル: 空のとき、新方式の公開ページは種類から「CAMPAIGN」を補う(保存はしない。編集画面は、空の欄のまま打てる)
  const eyebrowCls = `text-[12px] leading-none font-semibold tracking-[0.28em] ${banner ? (k.styled ? "text-current" : "opacity-80") : "text-(--lp-accent)"}${k.cls("lp-eyebrow")}`;
  const eyebrow =
    k.styled && !editing && !p.eyebrow.trim() && showsEyebrow(s) ? (
      <p className={withEyebrowJa(eyebrowCls, autoEyebrow("campaign") ?? "")}>{autoEyebrow("campaign")}</p>
    ) : (
      text({ sectionId: s.id, path: "eyebrow", value: p.eyebrow, as: "p", className: eyebrowCls })
    );
  const copy = (align: string) => (
    <div className={`flex w-full flex-col gap-4 ${align}`}>
      {eyebrow}
      {text({ sectionId: s.id, path: "title", value: p.title, as: "h2", className: `text-[clamp(24px,5cqw,40px)] leading-[1.35] font-semibold tracking-[0.03em] ${balance}` })}
      {text({ sectionId: s.id, path: "period", value: p.period, as: "p", className: `inline-block self-auto rounded-full border px-4 py-1 text-[13px] ${banner ? "border-(--lp-accent-fg)/50" : "border-(--lp-line)"}` })}
      {text({ sectionId: s.id, path: "body", value: p.body, as: "p", className: `max-w-xl text-[15px] leading-[1.9] ${muted}${k.cls("lp-body")}` })}
      {list}
      <Button button={p.button} data={data} tone={banner ? "invert" : "accent"} sectionId={s.id} text={text} editing={editing} look={k} />
    </div>
  );
  if (s.variant === "image") {
    return (
      <section className={sectionPad} {...k.at("sec")}>
        <div className={`${wrap} grid items-center gap-8 @3xl:grid-cols-2 @3xl:gap-14`}>
          <div className="aspect-[4/3] overflow-hidden rounded-2xl @3xl:aspect-square" {...k.at("img")}>
            <Photo src={p.image} editing={editing} path="image" label="キャンペーンの写真" alt={altFor(def.photos!(p, s.variant), "image")} />
          </div>
          {copy("items-start text-left")}
        </div>
      </section>
    );
  }
  if (s.variant === "card") {
    return (
      <section className={sectionPad} {...k.at("sec")}>
        <div className={wrap}>
          <div className="mx-auto flex max-w-3xl flex-col items-center rounded-3xl border-2 border-(--lp-accent) bg-(--lp-surface) px-6 py-12 text-center @3xl:px-14" {...k.at("flush")}>
            {copy("items-center text-center")}
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="bg-(--lp-accent) text-(--lp-accent-fg)">
      <div className={`${wrap} mx-auto flex max-w-3xl flex-col items-center py-16 text-center @3xl:py-20`} {...k.at("sec")}>
        {copy("items-center text-center")}
      </div>
    </section>
  );
}

