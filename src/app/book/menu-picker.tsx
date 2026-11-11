"use client";

import Link from "next/link";
import { useState } from "react";
import { yen } from "@/lib/domain/report";

export type PickerMenu = { id: number; name: string; category: string; price: number; durationMin: number; description: string | null; isSubscription?: boolean; note?: string };

/** メニューを選ぶ(複数可)。下に合計と「日時を選ぶ」を固定表示 */
export function MenuPicker({ groups, initial }: { groups: { label: string; menus: PickerMenu[] }[]; initial: number[] }) {
  const [selected, setSelected] = useState<number[]>(initial);
  const all = groups.flatMap((g) => g.menus);
  const chosen = all.filter((m) => selected.includes(m.id));
  const total = chosen.reduce((a, m) => a + m.price, 0);
  const minutes = chosen.reduce((a, m) => a + m.durationMin, 0);
  const toggle = (id: number) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <>
      <div className="space-y-5">
        {groups.map((g) => (
          <section key={g.label}>
            <h2 className="section-title">{g.label}</h2>
            <ul className="space-y-2">
              {g.menus.map((m) => {
                const on = selected.includes(m.id);
                return (
                  <li key={m.id}>
                    <label
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                        on ? "border-primary bg-accent-soft" : "border-border bg-card hover:bg-hover"
                      }`}
                    >
                      <input type="checkbox" checked={on} onChange={() => toggle(m.id)} className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className="min-w-0 flex-1 text-[15px] font-medium">{m.name}</span>
                          <span className="shrink-0 text-[15px] tabular-nums">{yen(m.price)}</span>
                        </span>
                        <span className="mt-0.5 block text-[12px] text-subtle">目安 {m.durationMin}分</span>
                        {m.isSubscription && (
                          <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px]">
                            <span className="rounded border border-[var(--tag-purple-border)] bg-[var(--tag-purple-bg)] px-1.5 text-[11px] text-[var(--tag-purple-text)]">サブスク</span>
                            {m.note && <span className="text-soft">{m.note}</span>}
                          </span>
                        )}
                        {m.description && <span className="mt-1 block text-[13px] leading-relaxed text-soft">{m.description}</span>}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          <div className="min-w-0 flex-1 text-[13px] leading-tight">
            {chosen.length ? (
              <>
                <span className="block truncate text-soft">{chosen.map((m) => m.name).join("・")}</span>
                <span className="font-semibold tabular-nums">
                  {yen(total)} ・ 約{minutes}分
                </span>
              </>
            ) : (
              <span className="text-subtle">メニューを選んでください（複数可）</span>
            )}
          </div>
          {chosen.length ? (
            <Link href={`/book/slot?m=${chosen.map((m) => m.id).join(",")}`} className="btn-primary h-11 px-5 text-[14px]">
              日時を選ぶ
            </Link>
          ) : (
            <span className="btn-primary h-11 px-5 text-[14px] opacity-40">日時を選ぶ</span>
          )}
        </div>
      </div>
    </>
  );
}
