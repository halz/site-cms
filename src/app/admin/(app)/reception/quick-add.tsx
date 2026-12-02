"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { yen } from "@/lib/domain/report";
import { hmToMin, minToHm } from "@/lib/domain/time";
import { MENU_CATEGORY_LABELS } from "@/lib/labels";
import { quickWalkIn, type FormState } from "../reservations/actions";

type MenuOption = { id: number; name: string; category: string; price: number; durationMin: number };

/** 受付待ちのカード上でメニューと開始時刻を選び、その場で当日の予約を登録する(登録と同時に来店済みになる) */
export function QuickAdd({
  checkinId,
  customerId,
  date,
  start,
  menus,
  slotStepMin,
}: {
  checkinId: number;
  customerId: number;
  date: string;
  start: string;
  menus: MenuOption[];
  slotStepMin: number;
}) {
  const [state, action] = useActionState<FormState, FormData>(quickWalkIn, null);
  const [menuIds, setMenuIds] = useState<number[]>([]);
  const [startHm, setStartHm] = useState(start);
  const selected = menus.filter((m) => menuIds.includes(m.id));
  const duration = selected.reduce((a, m) => a + m.durationMin, 0);
  const price = selected.reduce((a, m) => a + m.price, 0);
  const startMin = hmToMin(startHm);
  const grouped = new Map<string, MenuOption[]>();
  for (const m of menus) grouped.set(m.category, [...(grouped.get(m.category) ?? []), m]);
  const full = `/admin/reservations/new?${new URLSearchParams({ date, start: startHm, customer: String(customerId), channel: "walk_in", checkin: String(checkinId) })}`;

  return (
    <KeepForm action={action} className="space-y-2.5">
      <input type="hidden" name="checkinId" value={checkinId} />
      <input type="hidden" name="customerId" value={customerId} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="channel" value="walk_in" />
      <input type="hidden" name="durationMin" value={duration || ""} />
      <div>
        <p className="mb-1 text-[12px] text-subtle">メニュー</p>
        <div className="space-y-1.5">
          {[...grouped.entries()].map(([cat, list]) => (
            <div key={cat} className="flex flex-wrap gap-1.5">
              {list.map((m) => {
                const on = menuIds.includes(m.id);
                return (
                  <label key={m.id} className="choice px-2.5 py-1.5 text-[12px]" title={MENU_CATEGORY_LABELS[m.category] ?? m.category}>
                    <input type="checkbox" name="menuIds" value={m.id} checked={on} onChange={() => setMenuIds((ids) => (on ? ids.filter((i) => i !== m.id) : [...ids, m.id]))} className="sr-only" />
                    {m.name}
                    <span className="text-[10px] font-normal text-subtle">{m.durationMin}分</span>
                  </label>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-end gap-2">
        <label className="block">
          <span className="label">開始</span>
          <input name="start" type="time" step={slotStepMin * 60} className="field h-9 w-[120px]" value={startHm} onChange={(e) => setStartHm(e.target.value)} required />
        </label>
        <p className="pb-1.5 text-[12px] text-soft">
          {selected.length ? (
            <>
              {startMin != null && `〜${minToHm(Math.min(24 * 60, startMin + duration))}`} ・ {duration}分 ・ {yen(price)}
            </>
          ) : (
            "メニューを選んでください"
          )}
        </p>
      </div>
      {state?.conflict && (
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" name="allowOverlap" className="checkbox" />
          上限を超えて登録する
        </label>
      )}
      <FormError message={state?.error} />
      <div className="flex gap-1.5">
        <SubmitButton className="btn-primary flex-1" disabled={!selected.length} pendingText="登録中…">
          予定に入れて来店済みにする
        </SubmitButton>
        <Link href={full} className="btn-ghost" title="お客様の変更やメモなど、詳しく入力する">
          詳細
        </Link>
      </div>
    </KeepForm>
  );
}
