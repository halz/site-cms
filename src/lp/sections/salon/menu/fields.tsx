"use client";

import { AdminLink, type FieldsProps, MycrmFixNote } from "@/lp/editor/field-kit";
import { EyebrowField, TextField, Toggle } from "@/lp/editor/fields";
import { groupInReceivedOrder } from "./group";
import { MENU_CATEGORIES, MENU_CATEGORY_LABELS, yen } from "@/lp/host/format";

/** 編集画面の「内容」の欄 */
export function MenuFields({ section, doc, data, set }: FieldsProps<"menu">) {
  const p = section.props;
  // MyCRM とつないでいるときは、届いた順(公開ページと同じ)。つないでいないときは今までの固定の順
  const groups =
    data.managedBy === "mycrm"
      ? groupInReceivedOrder(data.menus).map((g) => ({ c: g.category, items: g.items }))
      : MENU_CATEGORIES.map((c) => ({ c: c as string, items: data.menus.filter((m) => m.category === c) })).concat([
          { c: "other", items: data.menus.filter((m) => !(MENU_CATEGORIES as readonly string[]).includes(m.category)) },
        ]);
  const toggleMenu = (id: number, show: boolean) => set("hiddenMenuIds", show ? p.hiddenMenuIds.filter((x) => x !== id) : [...p.hiddenMenuIds, id], false);
  return (
    <div className="space-y-4">
      {doc.theme.style !== undefined && <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />}
      <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
      <TextField label="説明文（任意）" value={p.lead} multiline rows={2} maxLength={400} onChange={(v) => set("lead", v)} />
      <TextField label="注記（任意）" value={p.note} multiline rows={2} maxLength={400} onChange={(v) => set("note", v)} />
      <Toggle label="所要時間を表示する" checked={p.showDuration} onChange={(v) => set("showDuration", v, false)} />
      <fieldset className="space-y-2 rounded-lg border border-border p-3">
        <legend className="px-1 text-[12px] text-soft">載せるメニュー</legend>
        {data.menus.length === 0 && <p className="text-[12px] text-subtle">メニューがありません。</p>}
        {groups
          .filter((g) => g.items.length)
          .map((g, gi) => (
            <div key={`${g.c}-${gi}`} className="space-y-1">
              <p className="text-[11px] font-medium tracking-wide text-subtle">{MENU_CATEGORY_LABELS[g.c] ?? g.c}</p>
              {g.items.map((m) => (
                <label key={m.id} className="flex items-center gap-2 text-[13px]">
                  <input type="checkbox" checked={!p.hiddenMenuIds.includes(m.id)} onChange={(e) => toggleMenu(m.id, e.target.checked)} className="size-4 accent-[var(--accent)]" />
                  <span className="min-w-0 flex-1 truncate">{m.name}</span>
                  <span className="text-[12px] text-subtle tabular-nums">{yen(m.price)}</span>
                </label>
              ))}
            </div>
          ))}
        <p className="pt-1 text-[12px] leading-relaxed text-soft">
          名前・料金・説明は{" "}
          <AdminLink to="menus" data={data} />{" "}
          の内容がそのまま出ます（変えると LP にも反映されます）。
        </p>
        <MycrmFixNote data={data} />
      </fieldset>
    </div>
  );
}
