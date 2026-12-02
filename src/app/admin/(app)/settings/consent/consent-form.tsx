"use client";

import { useActionState, useState } from "react";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { MAX_CONSENT_TYPES, newConsentTypeId, type ConsentType } from "@/lib/domain/consent";
import { MENU_CATEGORY_LABELS } from "@/lib/labels";
import { saveConsentTypes, type ConsentFormState } from "./actions";

type MenuOption = { id: number; name: string; category: string };

/** 同意書の種類ごとに、タイトル・本文・必要なメニューを編集する */
export function ConsentTypesEditor({ initial, menus }: { initial: ConsentType[]; menus: MenuOption[] }) {
  const [types, setTypes] = useState<ConsentType[]>(initial);
  const [open, setOpen] = useState<string | null>(initial[0]?.id ?? null);
  const [state, action] = useActionState<ConsentFormState, FormData>(saveConsentTypes, null);
  const [dirty, setDirty] = useState(false);

  const update = (id: string, patch: Partial<ConsentType>) => {
    setTypes((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    setDirty(true);
  };
  const toggleMenu = (id: string, menuId: number, on: boolean) => {
    const t = types.find((x) => x.id === id)!;
    update(id, { menuIds: on ? [...new Set([...t.menuIds, menuId])] : t.menuIds.filter((m) => m !== menuId) });
  };
  const add = () => {
    const id = newConsentTypeId();
    setTypes((xs) => [...xs, { id, title: "", body: "", menuIds: [] }]);
    setOpen(id);
    setDirty(true);
  };
  const remove = (id: string) => {
    setTypes((xs) => xs.filter((x) => x.id !== id));
    setDirty(true);
  };
  const byCategory = Object.entries(MENU_CATEGORY_LABELS).map(([key, label]) => ({ key, label, menus: menus.filter((m) => m.category === key) })).filter((g) => g.menus.length);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="types" value={JSON.stringify(types)} />
      {types.length === 0 && <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-[13px] text-subtle">同意書がありません。「同意書を追加」で作成してください</p>}
      <ul className="space-y-3">
        {types.map((t, i) => {
          const isOpen = open === t.id;
          return (
            <li key={t.id} className="card space-y-3">
              <div className="flex items-center gap-2">
                <span className="count-badge">{i + 1}</span>
                <button type="button" className="min-w-0 flex-1 truncate text-left text-[15px] font-medium" onClick={() => setOpen(isOpen ? null : t.id)}>
                  {t.title || <span className="text-subtle">（タイトル未入力）</span>}
                  <span className="ml-2 text-[12px] font-normal text-subtle">メニュー {t.menuIds.length} 件</span>
                </button>
                <button type="button" className="btn-ghost h-8 px-2" onClick={() => setOpen(isOpen ? null : t.id)}>
                  {isOpen ? "閉じる" : "編集"}
                </button>
                <button type="button" className="btn-ghost h-8 px-2 text-danger" onClick={() => confirm(`「${t.title || "この同意書"}」を削除しますか？\n署名済みの記録はそのまま残ります`) && remove(t.id)}>
                  削除
                </button>
              </div>
              {isOpen && (
                <div className="space-y-3 border-t border-border pt-3">
                  <label className="block text-[12px] text-soft">
                    タイトル
                    <input value={t.title} onChange={(e) => update(t.id, { title: e.target.value })} maxLength={80} placeholder="例: パーマ施術 同意書" className="field mt-0.5" />
                  </label>
                  <label className="block text-[12px] text-soft">
                    本文（改行で段落。署名した時点の文面が記録に残ります）
                    <textarea value={t.body} onChange={(e) => update(t.id, { body: e.target.value })} rows={12} maxLength={5000} className="field mt-0.5 text-[14px] leading-relaxed" />
                  </label>
                  <fieldset>
                    <legend className="text-[12px] text-soft">この同意書が必要なメニュー（予約に含まれていると署名を求めます）</legend>
                    <div className="mt-1.5 space-y-2">
                      {byCategory.map((g) => (
                        <div key={g.key}>
                          <p className="mb-1 text-[11px] text-subtle">{g.label}</p>
                          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[14px]">
                            {g.menus.map((m) => (
                              <label key={m.id} className="flex items-center gap-1.5">
                                <input type="checkbox" checked={t.menuIds.includes(m.id)} onChange={(e) => toggleMenu(t.id, m.id, e.target.checked)} className="size-4 accent-[var(--accent)]" />
                                {m.name}
                              </label>
                            ))}
                          </div>
                        </div>
                      ))}
                      {byCategory.length === 0 && <p className="text-[12px] text-subtle">メニューがありません。設定 → メニューで追加してください</p>}
                    </div>
                  </fieldset>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-secondary" onClick={add} disabled={types.length >= MAX_CONSENT_TYPES}>
          ＋ 同意書を追加
        </button>
        <span className="ml-auto text-[12px] text-subtle">
          {types.length} / {MAX_CONSENT_TYPES} 種類
        </span>
      </div>
      <FormError message={state?.error} />
      {state?.ok && !dirty && <p className="text-[13px] text-success">{state.ok}</p>}
      <div className="flex justify-end">
        <SubmitButton className="btn-primary px-5" onClick={() => setDirty(false)}>
          保存
        </SubmitButton>
      </div>
    </form>
  );
}
