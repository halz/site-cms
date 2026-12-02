"use client";

import { useActionState, useMemo, useState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import type { ReservationChannel } from "@/db/schema";
import { applyPromotions, type PromoRule } from "@/lib/domain/promotions";
import { yen } from "@/lib/domain/report";
import { hmToMin, minToHm } from "@/lib/domain/time";
import { CHANNEL_LABELS, MENU_CATEGORY_LABELS } from "@/lib/labels";
import { saveReservation } from "./actions";

type PickerCustomer = { id: number; name: string; kana: string | null; phone: string | null };
type MenuOption = { id: number; name: string; category: string; price: number; durationMin: number };

export type ReservationFormValues = {
  id?: number;
  date: string;
  start: string;
  durationMin?: number;
  customerId?: number;
  menuIds: number[];
  channel: ReservationChannel;
  note?: string | null;
  checkinId?: number; // 受付待ちから作るとき(登録と同時に来店済みにする)
  staffId?: number | null; // 担当
  customLines?: { name: string; price: number; durationMin: number }[]; // 当日限りのカスタム行(編集時に保持する)
};

export function ReservationForm({
  customers,
  menus,
  initial,
  slotStepMin,
  rules,
  staff = [],
  subscriptionMenus = [],
  subscribers = {},
}: {
  customers: PickerCustomer[];
  menus: MenuOption[];
  /** サブスクメニュー(0 円)。加入中のお客様を選んだときだけ出す */
  subscriptionMenus?: MenuOption[];
  /** お客様 ID → 使えるサブスクメニューの ID */
  subscribers?: Record<number, number[]>;
  initial: ReservationFormValues;
  slotStepMin: number;
  rules: PromoRule[];
  staff?: { id: number; name: string }[]; // 2 人以上登録されているときだけ担当を選ぶ
}) {
  const [state, action] = useActionState(saveReservation, null);
  const [menuIds, setMenuIds] = useState<number[]>(initial.menuIds);
  const [manualDuration, setManualDuration] = useState<number | null>(initial.durationMin ?? null);
  const [start, setStart] = useState(initial.start);
  const [customerId, setCustomerId] = useState<number | undefined>(initial.customerId);
  // 選んだお客様が加入しているサブスクメニュー(既に予約に入っているものは残す)
  const subMenus = subscriptionMenus.filter((m) => (customerId != null && (subscribers[customerId] ?? []).includes(m.id)) || initial.menuIds.includes(m.id));
  const allMenus = [...subMenus, ...menus];

  const selected = allMenus.filter((m) => menuIds.includes(m.id));
  const custom = initial.customLines ?? [];
  const autoDuration = selected.reduce((a, m) => a + m.durationMin, 0) + custom.reduce((a, l) => a + l.durationMin, 0);
  const duration = manualDuration ?? autoDuration;
  const startMin = hmToMin(start);
  const price = selected.reduce((a, m) => a + m.price, 0) + custom.reduce((a, l) => a + l.price, 0);
  const promos = applyPromotions(
    selected.filter((m) => !subMenus.includes(m)).map((m) => ({ key: m.id, menuId: m.id, amount: m.price })),
    rules,
    initial.date,
  );
  const promoSaving = promos.reduce((a, p) => a + p.saving, 0);

  const grouped = useMemo(() => {
    const g = new Map<string, MenuOption[]>();
    for (const m of menus) g.set(m.category, [...(g.get(m.category) ?? []), m]);
    return [...g.entries()];
  }, [menus]);
  const groups: [string, MenuOption[]][] = subMenus.length ? [["subscription", subMenus], ...grouped] : grouped;

  return (
    <KeepForm action={action} className="space-y-5">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      {initial.checkinId && (
        <>
          <input type="hidden" name="checkinId" value={initial.checkinId} />
          <p className="banner-success">受付待ちのお客様の当日予約です。登録すると来店済みになり、受付待ちから消えます。</p>
        </>
      )}

      <CustomerPicker
        customers={customers}
        initialId={initial.customerId}
        onChange={(id) => {
          setCustomerId(id);
          // お客様を変えたら、そのお客様が使えないサブスクメニューは外す
          setMenuIds((ids) => ids.filter((x) => !subscriptionMenus.some((m) => m.id === x) || (id != null && (subscribers[id] ?? []).includes(x))));
        }}
      />

      <section className="card space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="date">日付</label>
            <input id="date" name="date" type="date" className="field" defaultValue={initial.date} required />
          </div>
          <div>
            <label className="label" htmlFor="start">開始時刻</label>
            <input
              id="start"
              name="start"
              type="time"
              step={slotStepMin * 60}
              className="field"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              required
            />
          </div>
        </div>
      </section>

      <section className="card">
        <h2 className="section-title">メニュー</h2>
        <div className="space-y-3">
          {groups.map(([cat, list]) => (
            <div key={cat}>
              <p className="mb-1.5 text-[12px] text-subtle">{cat === "subscription" ? "サブスク（加入中・0 円）" : (MENU_CATEGORY_LABELS[cat] ?? cat)}</p>
              <div className="flex flex-wrap gap-2">
                {list.map((m) => {
                  const on = menuIds.includes(m.id);
                  return (
                    <label
                      key={m.id}
                      className="choice"
                    >
                      <input
                        type="checkbox"
                        name="menuIds"
                        value={m.id}
                        checked={on}
                        onChange={() => {
                          setManualDuration(null);
                          setMenuIds((ids) => (on ? ids.filter((i) => i !== m.id) : [...ids, m.id]));
                        }}
                        className="sr-only"
                      />
                      {m.name}
                      <span className="text-[11px] font-normal text-subtle">{m.durationMin}分</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        {custom.length > 0 && (
          <div className="mt-3 rounded-lg border border-dashed border-border px-3 py-2 text-[13px]">
            <p className="mb-1 text-[12px] text-subtle">当日のカスタムメニュー（「メニュー変更」で編集）</p>
            {custom.map((l, i) => (
              <p key={i} className="flex justify-between gap-2">
                <span>{l.name}</span>
                <span className="text-subtle tabular-nums">
                  {l.durationMin}分 ・ {yen(l.price)}
                </span>
              </p>
            ))}
          </div>
        )}
        <div className="mt-4 grid grid-cols-2 items-end gap-3">
          <div>
            <label className="label" htmlFor="durationMin">所要時間（分）</label>
            <input
              id="durationMin"
              name="durationMin"
              type="number"
              min={5}
              step={5}
              inputMode="numeric"
              className="field"
              value={duration || ""}
              onChange={(e) => setManualDuration(e.target.value ? Number(e.target.value) : null)}
            />
          </div>
          <div className="pb-2 text-sm">
            {startMin != null && duration > 0 && (
              <p>
                終了 <b className="tabular-nums">{minToHm(startMin + duration)}</b>
              </p>
            )}
            {promoSaving > 0 ? (
              <p>
                <span className="text-muted-foreground line-through">{yen(price)}</span>{" "}
                <b className="text-accent">{yen(price - promoSaving)}</b>
                <span className="block text-xs text-accent">セット割: {promos.map((p) => p.name).join("・")}</span>
              </p>
            ) : (
              <p className="text-muted-foreground">目安 {yen(price)}</p>
            )}
          </div>
        </div>
      </section>

      <section className="card space-y-3">
        {staff.length >= 2 && (
          <div>
            <label className="label" htmlFor="staffId">担当</label>
            <select id="staffId" name="staffId" className="field" defaultValue={initial.staffId ?? ""}>
              <option value="">未定</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <span className="label">受付経路</span>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(CHANNEL_LABELS) as ReservationChannel[]).map((c) => (
              <label key={c} className="choice">
                <input type="radio" name="channel" value={c} defaultChecked={initial.channel === c} className="sr-only" />
                {CHANNEL_LABELS[c]}
              </label>
            ))}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="note">メモ（要望・連絡事項）</label>
          <textarea id="note" name="note" rows={2} className="field" defaultValue={initial.note ?? ""} />
        </div>
        {state?.conflict && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="allowOverlap" className="checkbox" />
            上限を超えて登録する
          </label>
        )}
      </section>

      <FormError message={state?.error} />
      <SubmitButton className="btn-primary w-full sm:ml-auto sm:flex sm:w-fit sm:px-5">{initial.id ? "予約を更新" : "予約を登録"}</SubmitButton>
    </KeepForm>
  );
}

function CustomerPicker({ customers, initialId, onChange }: { customers: PickerCustomer[]; initialId?: number; onChange?: (id: number | undefined) => void }) {
  const [selectedId, setSelectedIdState] = useState<number | undefined>(initialId);
  const setSelectedId = (id: number | undefined) => {
    setSelectedIdState(id);
    onChange?.(id);
  };
  const [query, setQuery] = useState("");
  const [isNew, setIsNew] = useState(false);
  const selected = customers.find((c) => c.id === selectedId);

  const q = query.trim();
  const digits = q.replace(/[^0-9]/g, "");
  const results = q
    ? customers
        .filter(
          (c) =>
            c.name.includes(q) ||
            (c.kana ?? "").includes(q) ||
            (digits.length >= 3 && (c.phone ?? "").replace(/[^0-9]/g, "").includes(digits)),
        )
        .slice(0, 8)
    : [];

  return (
    <section className="card">
      <h2 className="section-title">お客様</h2>
      {selected ? (
        <div className="flex items-center gap-2">
          <input type="hidden" name="customerId" value={selected.id} />
          <div className="flex-1">
            <p className="font-semibold">{selected.name} 様</p>
            <p className="text-xs text-muted-foreground">{selected.phone}</p>
          </div>
          <button type="button" className="btn-ghost min-h-9" onClick={() => setSelectedId(undefined)}>
            変更
          </button>
        </div>
      ) : isNew ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="newName">お名前 *</label>
              <input id="newName" name="newName" className="field" required autoFocus />
            </div>
            <div>
              <label className="label" htmlFor="newKana">ふりがな</label>
              <input id="newKana" name="newKana" className="field" />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="newPhone">電話番号</label>
            <input id="newPhone" name="newPhone" type="tel" inputMode="tel" className="field" />
          </div>
          <button type="button" className="btn-ghost min-h-9 px-0" onClick={() => setIsNew(false)}>
            ← 既存のお客様から選ぶ
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <input
            className="field"
            placeholder="名前・ふりがな・電話番号で検索"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          {results.length > 0 && (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {results.map((c) => (
                <li key={c.id}>
                  <button type="button" className="w-full px-3 py-2 text-left" onClick={() => setSelectedId(c.id)}>
                    <span className="font-semibold">{c.name}</span>
                    <span className="ml-2 text-xs text-muted-foreground">{c.phone}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {q && results.length === 0 && <p className="text-sm text-muted-foreground">該当するお客様がいません</p>}
          <button type="button" className="btn-secondary w-full" onClick={() => setIsNew(true)}>
            ＋ 新規のお客様
          </button>
        </div>
      )}
    </section>
  );
}
