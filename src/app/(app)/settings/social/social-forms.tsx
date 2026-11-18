"use client";

import { useActionState, useState, useTransition } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import {
  chooseLocation,
  choosePlace,
  type PlaceCandidate,
  saveMapSettings,
  saveStaffInstagram,
  searchPlaces,
  type SocialFormState,
} from "./actions";

function Result({ state }: { state: SocialFormState }) {
  return (
    <>
      <FormError message={state?.error} />
      {state?.ok && (
        <p className="text-[13px] text-success" role="status">
          {state.ok}
        </p>
      )}
    </>
  );
}

/** サーバーの操作を呼ぶだけのボタン(結果をすぐ下に出す) */
export function ActionButton({
  run,
  label,
  pendingLabel,
  confirm,
  className = "btn-secondary",
  disabled = false,
}: {
  run: () => Promise<SocialFormState>;
  label: string;
  pendingLabel: string;
  confirm?: string;
  className?: string;
  disabled?: boolean;
}) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<SocialFormState>(null);
  return (
    <div className="space-y-1.5">
      <button
        type="button"
        className={className}
        disabled={pending || disabled}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          setState(null);
          start(async () => setState(await run()));
        }}
      >
        {pending ? pendingLabel : label}
      </button>
      <Result state={state} />
    </div>
  );
}

/** Google マップでお店を探して選ぶ */
export function PlaceSearch({ initialQuery, disabled }: { initialQuery: string; disabled: boolean }) {
  const [q, setQ] = useState(initialQuery);
  const [places, setPlaces] = useState<PlaceCandidate[] | null>(null);
  const [state, setState] = useState<SocialFormState>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input className="field min-w-0 flex-1" aria-label="店名と住所" value={q} onChange={(e) => setQ(e.target.value)} placeholder="店名と住所（例: Rota Hair 渋谷区神南）" disabled={disabled} />
        <button
          type="button"
          className="btn-secondary shrink-0"
          disabled={pending || disabled || !q.trim()}
          onClick={() =>
            start(async () => {
              setState(null);
              const r = await searchPlaces(q);
              setPlaces(r.places ?? null);
              if (r.error) setState({ error: r.error });
            })
          }
        >
          {pending ? "探しています…" : "Google マップで探す"}
        </button>
      </div>
      {places && (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {places.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium">{p.name}</p>
                <p className="truncate text-[12px] text-soft">{p.address}</p>
              </div>
              <button
                type="button"
                className="btn-primary shrink-0"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await choosePlace(p.id);
                    setState(r);
                    if (r?.ok) setPlaces(null);
                  })
                }
              >
                このお店にする
              </button>
            </li>
          ))}
        </ul>
      )}
      <Result state={state} />
    </div>
  );
}

/** Place ID と口コミの URL を手で入れる */
export function MapSettingsForm({ placeId, reviewUrl, disabled }: { placeId: string | null; reviewUrl: string | null; disabled: boolean }) {
  const [state, action] = useActionState<SocialFormState, FormData>(saveMapSettings, null);
  return (
    <KeepForm action={action} className="space-y-3">
      <label className="block text-[12px] text-soft">
        Place ID（Google マップ上のお店の ID）
        <input name="placeId" defaultValue={placeId ?? ""} className="field mt-0.5 font-mono" placeholder="ChIJ…" disabled={disabled} />
      </label>
      <label className="block text-[12px] text-soft">
        口コミを書いてもらう URL（任意。空なら Place ID から自動で作ります）
        <input name="reviewUrl" type="url" defaultValue={reviewUrl ?? ""} className="field mt-0.5 font-mono" placeholder="https://g.page/r/…/review" disabled={disabled} />
      </label>
      <SubmitButton disabled={disabled}>保存</SubmitButton>
      <Result state={state} />
    </KeepForm>
  );
}

/** Google アカウントで管理しているお店が複数あるとき、どのお店をつなぐか選ぶ */
export function LocationPicker({ candidates }: { candidates: { location: string; title: string; address: string; accountName: string }[] }) {
  const [state, action] = useActionState<SocialFormState, FormData>(chooseLocation, null);
  return (
    <KeepForm action={action} className="space-y-2">
      <fieldset className="space-y-1.5">
        <legend className="mb-1 text-[13px] font-medium">つなぐお店を選んでください</legend>
        {candidates.map((c, i) => (
          <label key={c.location} className="flex items-start gap-2 rounded-lg border border-border px-3 py-2 text-[14px]">
            <input type="radio" name="location" value={c.location} defaultChecked={i === 0} className="mt-1 size-4 accent-[var(--accent)]" />
            <span className="min-w-0">
              <span className="block font-medium">{c.title}</span>
              <span className="block text-[12px] text-soft">
                {c.address} ・ {c.accountName}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <SubmitButton pendingText="保存中…">このお店をつなぐ</SubmitButton>
      <Result state={state} />
    </KeepForm>
  );
}

export function StaffInstagramForm({ staff, disabled }: { staff: { id: number; name: string; handle: string }[]; disabled: boolean }) {
  const [state, action] = useActionState<SocialFormState, FormData>(saveStaffInstagram, null);
  if (!staff.length) return <p className="text-[13px] text-subtle">スタッフが登録されていません（設定 → スタッフ）。</p>;
  return (
    <KeepForm action={action} className="space-y-3">
      {staff.map((s) => (
        <label key={s.id} className="flex items-center gap-3 text-[14px]">
          <span className="w-28 shrink-0 truncate">{s.name}</span>
          <span className="text-subtle">@</span>
          <input name={`ig_${s.id}`} defaultValue={s.handle} className="field min-w-0 flex-1 font-mono" placeholder="アカウント名（任意）" aria-label={`${s.name}さんの Instagram`} disabled={disabled} />
        </label>
      ))}
      <SubmitButton disabled={disabled}>保存</SubmitButton>
      <Result state={state} />
    </KeepForm>
  );
}
