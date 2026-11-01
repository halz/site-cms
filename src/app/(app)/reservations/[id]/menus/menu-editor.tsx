"use client";

import { useActionState, useMemo, useState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { TrashIcon } from "@/components/icons";
import { StepsEditor } from "@/components/steps/steps-editor";
import { MAX_MENU_LINES, recalcLines, type MenuLine } from "@/lib/domain/checkin";
import { type ServiceStep, stepsDuration, stepsOf } from "@/lib/domain/steps";
import { yen } from "@/lib/domain/report";
import { minToHm } from "@/lib/domain/time";
import { MENU_CATEGORY_LABELS } from "@/lib/labels";
import { saveReservationMenus, type MenuLinesState } from "../../actions";

type MenuOption = Omit<MenuLine, "menuId"> & { id: number };
type Line = MenuLine & { key: number };

export function MenuEditor({
  reservationId,
  startMin,
  currentDuration,
  initial,
  menus,
}: {
  reservationId: number;
  startMin: number;
  currentDuration: number;
  initial: MenuLine[];
  menus: MenuOption[];
}) {
  const [state, action] = useActionState<MenuLinesState, FormData>(saveReservationMenus.bind(null, reservationId), null);
  // 各行に工程を持たせる(無ければメニューの放置時間から組み立て)。分数は工程の合計
  const [lines, setLines] = useState<Line[]>(() => initial.map((l, i) => ({ ...l, steps: stepsOf(l), key: i + 1 })));
  const [openSteps, setOpenSteps] = useState<number | null>(null);
  // 工程を触った行は「個別に調整した」扱い(以後メニュー設定の工程に追従しない)
  const setSteps = (key: number, steps: ServiceStep[]) => {
    setManualDuration(null);
    setLines((xs) => xs.map((l) => (l.key === key ? { ...l, steps, stepsCustom: true, durationMin: stepsDuration(steps) } : l)));
  };
  const [manualDuration, setManualDuration] = useState<number | null>(() => {
    const auto = recalcLines(initial).durationMin;
    return auto === currentDuration ? null : currentDuration;
  });
  const [custom, setCustom] = useState({ name: "", price: "", durationMin: "" });
  const totals = recalcLines(lines);
  const duration = manualDuration ?? totals.durationMin;

  const grouped = useMemo(() => {
    const g = new Map<string, typeof menus>();
    for (const m of menus) g.set(m.category, [...(g.get(m.category) ?? []), m]);
    return [...g.entries()];
  }, [menus]);

  const nextKey = () => Math.max(0, ...lines.map((l) => l.key)) + 1;
  const add = (l: MenuLine) => {
    if (lines.length >= MAX_MENU_LINES) return;
    setManualDuration(null);
    setLines((xs) => [...xs, { ...l, steps: stepsOf(l), stepsCustom: false, key: nextKey() }]);
  };
  const remove = (key: number) => {
    setManualDuration(null);
    setLines((xs) => xs.filter((x) => x.key !== key));
  };
  const addCustom = () => {
    const name = custom.name.trim();
    const price = Number(custom.price || 0);
    const durationMin = Number(custom.durationMin || 0);
    if (!name || !Number.isInteger(price) || price < 0 || !Number.isInteger(durationMin) || durationMin < 0) return;
    add({ menuId: null, name, category: "other", price, durationMin, processStartMin: null, processMin: null });
    setCustom({ name: "", price: "", durationMin: "" });
  };
  const payload = lines.map((l) => ({ menuId: l.menuId, name: l.name, category: l.category, price: l.price, durationMin: l.durationMin, processStartMin: l.processStartMin, processMin: l.processMin, steps: l.steps ?? null, stepsCustom: l.stepsCustom === true }));

  return (
    <KeepForm action={action} className="space-y-5">
      <input type="hidden" name="lines" value={JSON.stringify(payload)} />

      <section className="card">
        <h2 className="section-title">この予約のメニュー</h2>
        {lines.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-[13px] text-subtle">メニューがありません。下から追加してください</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {lines.map((l) => (
              <li key={l.key} className="px-3 py-2.5 text-[14px]">
                <div className="flex items-center gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{l.name}</span>
                    <span className="text-[12px] text-subtle">
                      {l.menuId == null ? "当日のカスタム" : (MENU_CATEGORY_LABELS[l.category] ?? l.category)} ・ {l.durationMin}分 ・{" "}
                      {(l.steps ?? []).map((s) => `${s.name}${s.durationMin}`).join(" → ")}
                    </span>
                  </span>
                  <span className="tabular-nums">{yen(l.price)}</span>
                  <button type="button" className="btn-ghost h-8 px-2 text-[12px]" onClick={() => setOpenSteps(openSteps === l.key ? null : l.key)}>
                    {openSteps === l.key ? "工程を閉じる" : "工程を調整"}
                  </button>
                  <button type="button" className="btn-icon-ghost" aria-label={`${l.name} を外す`} onClick={() => remove(l.key)}>
                    <TrashIcon />
                  </button>
                </div>
                {openSteps === l.key && (
                  <div className="mt-2 rounded-lg border border-dashed border-border p-2.5">
                    <StepsEditor steps={l.steps ?? []} onChange={(st) => setSteps(l.key, st)} compact />
                  </div>
                )}
              </li>
            ))}
          </ul>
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
          <div className="pb-2 text-[14px]">
            <p>
              {minToHm(startMin)} → 終了 <b className="tabular-nums">{duration > 0 ? minToHm(Math.min(24 * 60, startMin + duration)) : "—"}</b>
            </p>
            <p className="text-soft">
              合計 <b className="text-foreground tabular-nums">{yen(totals.price)}</b>
            </p>
          </div>
        </div>
      </section>

      <section className="card">
        <h2 className="section-title">メニューを追加</h2>
        <div className="space-y-3">
          {grouped.map(([cat, list]) => (
            <div key={cat}>
              <p className="mb-1.5 text-[12px] text-subtle">{MENU_CATEGORY_LABELS[cat] ?? cat}</p>
              <div className="flex flex-wrap gap-2">
                {list.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="choice"
                    onClick={() => add({ menuId: m.id, name: m.name, category: m.category, price: m.price, durationMin: m.durationMin, processStartMin: m.processStartMin, processMin: m.processMin })}
                  >
                    ＋ {m.name}
                    <span className="text-[11px] font-normal text-subtle">{m.durationMin}分</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h2 className="section-title">当日限りのカスタムメニュー</h2>
        <p className="mb-3 text-[12px] leading-relaxed text-subtle">この予約だけに使う項目です。メニュー一覧には登録されません。</p>
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_88px_88px_auto]">
          <div className="col-span-2 sm:col-span-1">
            <label className="label" htmlFor="customName">名称</label>
            <input id="customName" className="field" value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} maxLength={60} placeholder="前髪カット" />
          </div>
          <div>
            <label className="label" htmlFor="customPrice">料金</label>
            <input id="customPrice" type="number" inputMode="numeric" min={0} step={100} className="field" value={custom.price} onChange={(e) => setCustom({ ...custom, price: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="customMin">分</label>
            <input id="customMin" type="number" inputMode="numeric" min={0} step={5} className="field" value={custom.durationMin} onChange={(e) => setCustom({ ...custom, durationMin: e.target.value })} />
          </div>
          <button type="button" className="btn-secondary" onClick={addCustom} disabled={!custom.name.trim()}>
            追加
          </button>
        </div>
      </section>

      {state?.conflict && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="allowOverlap" className="checkbox" />
          重なりを承知で保存する
        </label>
      )}
      <FormError message={state?.error} />
      <SubmitButton className="btn-primary w-full sm:ml-auto sm:flex sm:w-fit sm:px-5" disabled={lines.length === 0}>
        メニューを保存
      </SubmitButton>
    </KeepForm>
  );
}
