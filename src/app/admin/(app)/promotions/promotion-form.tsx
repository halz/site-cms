"use client";

import { useActionState, useState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { yen } from "@/lib/domain/report";
import { MENU_CATEGORY_LABELS } from "@/lib/labels";
import { savePromotion, type PromotionFormState } from "./actions";

type MenuOption = { id: number; name: string; category: string; price: number };
type Initial = {
  id: number;
  name: string;
  setPrice: number;
  startDate: string | null;
  endDate: string | null;
  active: boolean;
  note: string | null;
  items: { slot: number; menuId: number }[];
};

const MAX_SLOTS = 4;

export function PromotionForm({ menus, promotion }: { menus: MenuOption[]; promotion?: Initial }) {
  const [state, action] = useActionState<PromotionFormState, FormData>(savePromotion.bind(null, promotion?.id ?? null), null);
  const [slots, setSlots] = useState<number[][]>(() => {
    if (!promotion) return [[], []];
    const n = Math.max(2, ...promotion.items.map((i) => i.slot + 1));
    return Array.from({ length: n }, (_, s) => promotion.items.filter((i) => i.slot === s).map((i) => i.menuId));
  });
  const [setPrice, setSetPrice] = useState<number | "">(promotion?.setPrice ?? "");

  const priceOf = (id: number) => menus.find((m) => m.id === id)?.price ?? 0;
  const filled = slots.filter((s) => s.length);
  const regularMin = filled.reduce((a, s) => a + Math.min(...s.map(priceOf)), 0);
  const regularMax = filled.reduce((a, s) => a + Math.max(...s.map(priceOf)), 0);

  const toggle = (slot: number, id: number) =>
    setSlots((all) => all.map((s, i) => (i !== slot ? s : s.includes(id) ? s.filter((x) => x !== id) : [...s, id])));

  const byCategory = [...new Set(menus.map((m) => m.category))];

  return (
    <KeepForm action={action} className="space-y-4">
      <input type="hidden" name="slotCount" value={slots.length} />
      <section className="card space-y-3">
        <div>
          <label className="label" htmlFor="name">プロモーション名</label>
          <input id="name" name="name" className="field" defaultValue={promotion?.name} placeholder="例: カット＋カラー セット" required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="startDate">開始日（任意）</label>
            <input id="startDate" name="startDate" type="date" className="field" defaultValue={promotion?.startDate ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="endDate">終了日（任意）</label>
            <input id="endDate" name="endDate" type="date" className="field" defaultValue={promotion?.endDate ?? ""} />
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="section-title mb-0">組み合わせ条件</h2>
          <p className="text-xs text-muted-foreground">
            各枠から1つずつ選ばれるとセット成立です。1つの枠に複数メニューを入れると「どれでもOK」（mix &amp; match）になります。
          </p>
        </div>
        {slots.map((slot, i) => (
          <div key={i} className="card">
            <div className="mb-2 flex items-center">
              <span className="flex size-6 items-center justify-center rounded-md bg-muted text-[12px] font-medium shadow-raised">{String.fromCharCode(65 + i)}</span>
              <span className="ml-2 text-[14px] font-medium">
                {slot.length ? slot.map((id) => menus.find((m) => m.id === id)?.name).join(" / ") : "メニューを選択"}
              </span>
              {slots.length > 2 && (
                <button type="button" className="btn-ghost ml-auto h-7 px-2.5 sm:h-6" onClick={() => setSlots((all) => all.filter((_, j) => j !== i))}>
                  枠を削除
                </button>
              )}
            </div>
            <div className="space-y-2">
              {byCategory.map((cat) => (
                <div key={cat} className="flex flex-wrap items-center gap-1.5">
                  <span className="w-20 shrink-0 text-[11px] text-muted-foreground">{MENU_CATEGORY_LABELS[cat] ?? cat}</span>
                  {menus
                    .filter((m) => m.category === cat)
                    .map((m) => {
                      const on = slot.includes(m.id);
                      return (
                        <label
                          key={m.id}
                          className="choice px-2.5 py-1.5 text-[12px]"
                        >
                          <input type="checkbox" name={`slot_${i}`} value={m.id} checked={on} onChange={() => toggle(i, m.id)} className="sr-only" />
                          {m.name} <span className="font-normal text-muted-foreground">{yen(m.price)}</span>
                        </label>
                      );
                    })}
                </div>
              ))}
            </div>
          </div>
        ))}
        {slots.length < MAX_SLOTS && (
          <button type="button" className="btn-ghost min-h-9 px-2" onClick={() => setSlots((all) => [...all, []])}>
            ＋ 枠を追加（3点セットなど）
          </button>
        )}
      </section>

      <section className="card space-y-3">
        <div className="grid grid-cols-2 items-end gap-3">
          <div>
            <label className="label" htmlFor="setPrice">セット価格（税込）</label>
            <input
              id="setPrice"
              name="setPrice"
              type="number"
              inputMode="numeric"
              className="field"
              value={setPrice}
              onChange={(e) => setSetPrice(e.target.value === "" ? "" : Number(e.target.value))}
              required
            />
          </div>
          {filled.length >= 2 && (
            <div className="pb-1 text-sm">
              <p className="text-muted-foreground">
                通常 {regularMin === regularMax ? yen(regularMin) : `${yen(regularMin)}〜${yen(regularMax)}`}
              </p>
              {setPrice !== "" &&
                (regularMax > Number(setPrice) ? (
                  <p className="font-semibold text-accent">
                    最大 {yen(regularMax - Number(setPrice))} お得
                  </p>
                ) : (
                  <p className="text-danger">通常価格以上です</p>
                ))}
            </div>
          )}
        </div>
        <div>
          <label className="label" htmlFor="note">メモ（任意）</label>
          <input id="note" name="note" className="field" defaultValue={promotion?.note ?? ""} placeholder="例: 秋のキャンペーン" />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={promotion?.active ?? true} className="checkbox" />
          有効にする（会計時に自動で適用）
        </label>
      </section>

      <FormError message={state?.error} />
      <SubmitButton className="btn-primary w-full sm:ml-auto sm:flex sm:w-fit sm:px-5">{promotion ? "保存" : "プロモーションを作成"}</SubmitButton>
    </KeepForm>
  );
}
