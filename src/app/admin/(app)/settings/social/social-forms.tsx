"use client";

import { useActionState, useState, useTransition } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import {
  chooseIgAccount,
  chooseLocation,
  choosePlace,
  type PlaceCandidate,
  saveAppSettings,
  saveInstagramHandle,
  saveMapSettings,
  savePlacesReviewsEnabled,
  savePlacesReviewsLimit,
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
        <input className="field min-w-0 flex-1" aria-label="店名と住所" value={q} onChange={(e) => setQ(e.target.value)} placeholder="店名と住所（例: 山田食堂 渋谷区神南）" disabled={disabled} />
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

/** Place ID を手で入れる */
export function MapSettingsForm({ placeId, disabled }: { placeId: string | null; disabled: boolean }) {
  const [state, action] = useActionState<SocialFormState, FormData>(saveMapSettings, null);
  return (
    <KeepForm action={action} className="space-y-3">
      <label className="block text-[12px] text-soft">
        Place ID（Google マップ上のお店の ID）
        <input name="placeId" defaultValue={placeId ?? ""} className="field mt-0.5 font-mono" placeholder="ChIJ…" disabled={disabled} />
      </label>
      <SubmitButton disabled={disabled}>保存</SubmitButton>
      <Result state={state} />
    </KeepForm>
  );
}

/** Google マップの口コミ(Places API)の月の上限。提供側(Godmode)だけに出す */
export function PlacesLimitForm({ limit }: { limit: number }) {
  const [state, action] = useActionState<SocialFormState, FormData>(savePlacesReviewsLimit, null);
  return (
    <KeepForm action={action} className="space-y-2 rounded-lg border border-dashed border-border p-3">
      <p className="text-[12px] font-medium">月の上限（Godmode だけが見られます）</p>
      <label className="block text-[12px] text-soft">
        1 か月に Google から読み込む回数の上限（0 = 使わない）
        <input name="limit" type="number" inputMode="numeric" min={0} max={1000000} step={1} required defaultValue={limit} className="field mt-0.5 min-h-11 font-mono" />
      </label>
      <p className="text-[12px] leading-relaxed text-soft">
        料金の目安: 毎月 1,000 回までは無料、そのあとは 1,000 回ごとに $25（月 10 万回まで）。無料の枠は Google の請求アカウントごとです。同じキー（請求アカウント）を複数の店で使うときは、各店の上限の合計が請求の対象になります。最新の料金は Google Maps Platform の料金表で確かめてください。
      </p>
      <SubmitButton className="btn-primary min-h-11">上限を保存</SubmitButton>
      <Result state={state} />
    </KeepForm>
  );
}

const TERMS_URLS = ["https://maps.google.com/help/terms_maps/", "https://policies.google.com/privacy"];

/** Google マップの口コミ(申請なしの方式)のオン・オフ。提供側(Godmode)だけに出す */
export function PlacesEnabledForm({ on }: { on: boolean }) {
  const [state, action] = useActionState<SocialFormState, FormData>(savePlacesReviewsEnabled, null);
  return (
    <KeepForm action={action} className="space-y-2 rounded-lg border border-dashed border-border p-3">
      <p className="text-[13px] font-medium">Google マップの口コミ（申請なしの方式）を使う: いまは{on ? "オン" : "オフ"}（Godmode だけが変えられます）</p>
      <p className="text-[12px] leading-relaxed text-soft">
        この方式を使うお店のサイトの利用規約には、次の 2 点を書いておく必要があります（Google Maps Platform 利用規約 3.2.2(a)）。
      </p>
      <ol className="list-decimal space-y-1 pl-5 text-[12px] leading-relaxed text-soft">
        <li>このサイトは、Google マップの機能と内容を含むこと</li>
        <li>その利用は、Google Maps End User Additional Terms of Service と Google Privacy Policy に従うこと</li>
      </ol>
      <p className="text-[12px]">
        {TERMS_URLS.map((url) => (
          <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center break-all underline">
            {url}
          </a>
        ))}
      </p>
      <input type="hidden" name="on" value={on ? "0" : "1"} />
      {!on && (
        <label className="flex min-h-11 items-center gap-2 text-[13px]">
          <input type="checkbox" name="terms" required className="size-5 shrink-0 accent-[var(--accent)]" />
          このお店のサイトの利用規約に、上の 2 点が書いてあることを確かめた
        </label>
      )}
      <SubmitButton className={`${on ? "btn-secondary" : "btn-primary"} min-h-11`}>{on ? "オフにする" : "オンにする"}</SubmitButton>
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

export type AppFieldView = {
  key: string;
  label: string;
  secret: boolean;
  /** 画面で保存した値(秘密の値は伏せ字)。環境変数のときは null */
  shown: string | null;
  source: "screen" | "env" | null;
  placeholder: string;
  hint?: string;
};

/**
 * 提供側の設定(アプリの ID・シークレット・API キー)。Godmode だけに出す。
 * 空欄のまま保存すると今の値のまま。画面の値を消すと、環境変数があればそちらに戻る
 */
export function AppSettingsForm({ fields, note }: { fields: AppFieldView[]; note?: string }) {
  const [state, action] = useActionState<SocialFormState, FormData>(saveAppSettings, null);
  return (
    <KeepForm action={action} className="space-y-3 rounded-lg border border-dashed border-border p-3">
      <p className="text-[12px] font-medium">提供側の設定（Godmode だけが見られます）</p>
      {note && <p className="text-[12px] leading-relaxed text-soft">{note}</p>}
      {fields.map((f) => (
        <div key={f.key} className="space-y-1">
          <label className="block text-[12px] text-soft" htmlFor={`app-${f.key}`}>
            {f.label}{" "}
            {f.source === "screen" ? (
              <span className="text-success">設定済み{f.shown ? `（${f.shown}）` : ""}</span>
            ) : f.source === "env" ? (
              <span className="text-success">環境変数で設定済み</span>
            ) : (
              <span className="text-warning">未設定</span>
            )}
          </label>
          <input
            id={`app-${f.key}`}
            name={f.key}
            type={f.secret ? "password" : "text"}
            autoComplete="off"
            spellCheck={false}
            className="field font-mono"
            placeholder={f.source ? "変更する場合だけ入力" : f.placeholder}
          />
          {f.hint && <p className="text-[12px] leading-relaxed text-subtle">{f.hint}</p>}
          {f.source === "screen" && (
            <label className="flex items-center gap-1.5 text-[12px] text-soft">
              <input type="checkbox" name={`clear_${f.key}`} className="size-3.5 accent-[var(--accent)]" />
              画面で入れた値を消す（環境変数があれば、そちらを使います）
            </label>
          )}
        </div>
      ))}
      <SubmitButton>提供側の設定を保存</SubmitButton>
      <Result state={state} />
    </KeepForm>
  );
}

/** お店の Instagram のアカウント名(接続しなくても、リンク・フォローのボタンに使える) */
export function InstagramHandleForm({ handle, disabled }: { handle: string | null; disabled: boolean }) {
  const [state, action] = useActionState<SocialFormState, FormData>(saveInstagramHandle, null);
  return (
    <KeepForm action={action} className="space-y-2">
      <label className="flex items-center gap-2 text-[14px]">
        <span className="text-subtle">@</span>
        <input id="instagramHandle" name="instagramHandle" defaultValue={handle ?? ""} className="field min-w-0 flex-1 font-mono" placeholder="アカウント名（例: rota.hair）" aria-label="お店の Instagram のアカウント名" disabled={disabled} />
      </label>
      <SubmitButton disabled={disabled}>保存</SubmitButton>
      <Result state={state} />
    </KeepForm>
  );
}

/** お店がログインで複数の Instagram アカウントを共有したとき、使うアカウントを選ぶ */
export function InstagramAccountPicker({ accounts, current }: { accounts: { id: string; username: string }[]; current: string }) {
  const [state, action] = useActionState<SocialFormState, FormData>(chooseIgAccount, null);
  return (
    <KeepForm action={action} className="space-y-2">
      <fieldset className="space-y-1.5">
        <legend className="mb-1 text-[13px] font-medium">使う Instagram アカウント</legend>
        {accounts.map((a) => (
          <label key={a.id} className="flex items-center gap-2 text-[14px]">
            <input type="radio" name="account" value={a.id} defaultChecked={a.id === current} className="size-4 accent-[var(--accent)]" />@{a.username}
          </label>
        ))}
      </fieldset>
      <SubmitButton className="btn-secondary">このアカウントを使う</SubmitButton>
      <Result state={state} />
    </KeepForm>
  );
}
