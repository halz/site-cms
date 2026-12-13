// アクセス・営業時間(店舗情報から自動で反映)
import type { ReactNode } from "react";
import type { LpSources } from "@/lp/core/doc";
import { phoneDigits } from "@/lp/core/phone";
import { minToHm } from "@/lp/host/format";
import { phoneText } from "@/lp/ui/phone-text";
import { Headline, h2, LEGACY_LOOK, type LpLook, MapFrame, sectionPad, type SectionProps, wrap } from "@/lp/ui/section-kit";

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

function shopRows(data: Pick<LpSources, "shop">, showHours: boolean, k: LpLook): { label: string; value: ReactNode }[] {
  const { shop } = data;
  const tel = phoneDigits(shop.phone);
  const closed = [...shop.closedWeekdays].sort((a, b) => a - b).map((d) => WEEKDAYS[d]).filter(Boolean);
  return [
    ...(shop.address.trim() ? [{ label: "住所", value: <span className="whitespace-pre-line">{shop.address}</span> }] : []),
    ...(tel ? [{ label: "電話", value: <a href={`tel:${tel}`} className={`underline decoration-(--lp-line) underline-offset-4 tabular-nums${k.cls("lp-time")}`}>{phoneText(shop.phone)}</a> }] : []),
    ...(showHours ? [{ label: "営業時間", value: <span className={`tabular-nums${k.cls("lp-time")}`}>{minToHm(shop.openMin)}〜{minToHm(shop.closeMin)}</span> }] : []),
    ...(showHours && closed.length ? [{ label: "定休日", value: `${closed.join("・")}曜日` }] : []),
  ];
}

function Directions({ data }: { data: Pick<LpSources, "map"> }) {
  if (!data.map.directionsUrl) return null;
  return (
    <a
      href={data.map.directionsUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 self-start text-[14px] font-semibold text-(--lp-accent) underline decoration-(--lp-line) underline-offset-4"
    >
      Google マップで経路を見る
      <span aria-hidden>→</span>
    </a>
  );
}

export function Access({ section: s, data, text, editing, look: k = LEGACY_LOOK }: SectionProps<"access">) {
  const p = s.props;
  const rows = shopRows(data, p.showHours, k);
  const showMap = p.showMap && Boolean(data.map.embedUrl || data.map.directionsUrl);
  const list = (
    <dl className="w-full">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[5.5em_1fr] gap-4 border-b border-(--lp-line) py-4 text-[15px] first:border-t" {...k.at("row")}>
          <dt className="text-(--lp-muted)">{r.label}</dt>
          <dd>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
  const heading = <Headline section={s} look={k} text={text} editing={editing}>{text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}</Headline>;
  const note = text({ sectionId: s.id, path: "note", value: p.note, as: "p", className: "text-[13px] leading-relaxed text-(--lp-muted)" });
  if (s.variant === "card") {
    return (
      <section className={sectionPad} {...k.at("sec")}>
        <div className={wrap}>
          <div className="mx-auto flex max-w-2xl flex-col items-center gap-7 rounded-3xl bg-(--lp-surface) px-6 py-10 text-center @3xl:px-12 @3xl:py-14" {...k.at("card")}>
            {heading}
            {data.shop.name.trim() && <p className={`text-[17px] leading-none font-semibold tracking-[0.08em]${k.cls("lp-h3")}`}>{data.shop.name}</p>}
            <div className="w-full text-left">{list}</div>
            {showMap && <MapFrame data={data} className="aspect-[4/3] w-full overflow-hidden rounded-2xl @3xl:aspect-[16/9]" look={k} />}
            {showMap && <Directions data={data} />}
            {note}
          </div>
        </div>
      </section>
    );
  }
  if (s.variant === "map") {
    // 地図を横いっぱいに大きく出し、その下に店の情報
    return (
      <section className={sectionPad} {...k.at("sec")}>
        <div className={`${wrap} flex flex-col gap-8`} {...k.at("stack")}>
          <div className="flex flex-col items-center gap-3 text-center" {...k.at("head")}>
            {heading}
            {data.shop.name.trim() && <p className="text-[15px] text-(--lp-muted)">{data.shop.name}</p>}
          </div>
          {showMap && <MapFrame data={data} className="aspect-[4/3] w-full overflow-hidden rounded-2xl @3xl:aspect-[21/9]" look={k} />}
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            {list}
            {showMap && <Directions data={data} />}
            {note}
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className={sectionPad} {...k.at("sec")}>
      <div className={`${wrap} grid gap-8 @3xl:grid-cols-[2fr_3fr] @3xl:gap-14`}>
        <div className="flex flex-col gap-3" {...k.at("head")}>
          {heading}
          {data.shop.name.trim() && <p className="text-[15px] text-(--lp-muted)">{data.shop.name}</p>}
        </div>
        <div className="flex flex-col gap-5">
          {list}
          {showMap && <MapFrame data={data} className="aspect-[4/3] w-full overflow-hidden rounded-2xl" look={k} />}
          {showMap && <Directions data={data} />}
          {note}
        </div>
      </div>
    </section>
  );
}

