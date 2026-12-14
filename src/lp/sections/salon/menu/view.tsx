// メニュー・料金(MyCRM から取り込んだメニューを自動で反映)
import type { LpSources } from "@/lp/core/doc";
import { MENU_CATEGORIES, menuCategoryLabel, yen } from "@/lp/host/format";
import { groupInReceivedOrder } from "./group";
import { LeadHint, Headline, h2, LEGACY_LOOK, sectionPad, type SectionProps, wrap } from "@/lp/ui/section-kit";

export function groupMenus(menus: LpSources["menus"], hidden: number[], receivedOrder = false) {
  const shown = menus.filter((m) => !hidden.includes(m.id));
  // MyCRM とつないでいるとき: 届いた順のまま(カテゴリは最初に出てきた順)。知らないカテゴリ名もそのまま名前で出す
  if (receivedOrder) return groupInReceivedOrder(shown).map((g) => ({ ...g, label: menuCategoryLabel(g.category) }));
  const known = MENU_CATEGORIES as readonly string[];
  const order = [...known, ...new Set(shown.map((m) => m.category).filter((c) => !known.includes(c)))];
  return order.map((c) => ({ category: c, label: menuCategoryLabel(c), items: shown.filter((m) => m.category === c) })).filter((g) => g.items.length > 0);
}

export function Menu({ section: s, data, text, editing, look: k = LEGACY_LOOK }: SectionProps<"menu">) {
  const p = s.props;
  const groups = groupMenus(data.menus, p.hiddenMenuIds, data.managedBy === "mycrm");
  const duration = (min: number) => (p.showDuration ? <span className="shrink-0 text-[12px] whitespace-nowrap text-(--lp-muted)">約 {min} 分</span> : null);
  return (
    <section className={`${sectionPad} bg-(--lp-surface)`} {...k.at("sec")}>
      <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
        <div className="flex flex-col items-center gap-4 text-center" {...k.at("head")}>
          <Headline section={s} look={k} text={text} editing={editing}>{text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}</Headline>
          {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: `max-w-2xl text-[15px] text-(--lp-muted)${k.cls("lp-lead")}` })}
          <LeadHint look={k} editing={editing} heading={p.heading} lead={p.lead} />
        </div>
        {groups.length === 0 && <p className={`text-center text-[14px] text-(--lp-muted)${k.cls("lp-aligned")}`}>メニューは準備中です。</p>}
        {s.variant === "cards" ? (
          <div className="flex flex-col gap-10">
            {groups.map((g) => (
              <div key={g.category} className="flex flex-col gap-4">
                <h3 className="text-[13px] leading-none font-semibold tracking-[0.18em] text-(--lp-accent)">{g.label}</h3>
                <ul className="grid gap-3 @2xl:grid-cols-2 @5xl:grid-cols-3" {...k.at("gap")}>
                  {g.items.map((m) => (
                    <li key={m.id} className="flex flex-col gap-2 rounded-2xl bg-(--lp-bg) p-5" {...k.at("shape")}>
                      <p className={`text-[16px] leading-snug font-semibold [overflow-wrap:anywhere]${k.cls("lp-strong")}`}>{m.name}</p>
                      {m.description && <p className="text-[13px] leading-relaxed whitespace-pre-line text-(--lp-muted)">{m.description}</p>}
                      <p className="mt-auto flex items-baseline justify-between gap-3 pt-2">
                        {duration(m.durationMin) ?? <span />}
                        <span className={`shrink-0 text-[18px] leading-none font-semibold whitespace-nowrap tabular-nums${k.cls("lp-latin")}`}>{yen(m.price)}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <div className={s.variant === "columns" ? "grid w-full gap-10 @3xl:grid-cols-2 @3xl:gap-x-14" : "mx-auto flex w-full max-w-3xl flex-col gap-10"}>
            {groups.map((g) => (
              <div key={g.category}>
                <h3 className="border-b border-(--lp-fg) pb-3 text-[13px] leading-none font-semibold tracking-[0.18em]">{g.label}</h3>
                <ul>
                  {g.items.map((m) => (
                    <li key={m.id} className="border-b border-(--lp-line) py-4" {...k.at("row")}>
                      <div className="flex items-baseline gap-3">
                        <p className={`min-w-0 text-[15px] leading-snug font-medium [overflow-wrap:anywhere] @3xl:text-[16px]${k.cls("lp-strong")}`}>{m.name}</p>
                        <span className="min-w-4 flex-1 border-b border-dotted border-(--lp-muted)/50" aria-hidden />
                        {duration(m.durationMin)}
                        <p className={`shrink-0 text-[16px] leading-none font-semibold whitespace-nowrap tabular-nums${k.cls("lp-latin")}`}>{yen(m.price)}</p>
                      </div>
                      {m.description && <p className="mt-1.5 text-[13px] leading-relaxed whitespace-pre-line text-(--lp-muted)">{m.description}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
        {text({ sectionId: s.id, path: "note", value: p.note, as: "p", className: `text-center text-[12px] leading-relaxed text-(--lp-muted)${k.cls("lp-aligned")}` })}
      </div>
    </section>
  );
}

