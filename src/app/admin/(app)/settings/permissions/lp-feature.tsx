"use client";

import { useActionState, useState, useTransition } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import type { PermissionsState } from "./actions";
import { saveLpFeature, saveLpOffRedirect } from "./lp-actions";

/** 「機能」欄の LP 作成(有料機能)。オン・オフと、オフの間の転送先 */
export function LpFeature({ enabled, offRedirect, offRedirectUrl, lpHost }: { enabled: boolean; offRedirect: boolean; offRedirectUrl: string | null; lpHost: string | null }) {
  const [state, setState] = useState<PermissionsState>(null);
  const [on, setOn] = useState(enabled);
  const [pending, start] = useTransition();
  const [redirectState, redirectAction] = useActionState<PermissionsState, FormData>(saveLpOffRedirect, null);
  const [redirectOn, setRedirectOn] = useState(offRedirect);
  return (
    <div className="space-y-3 border-t border-border pt-3">
      <label className="flex items-start gap-3 text-[14px]">
        <input
          type="checkbox"
          role="switch"
          aria-label="LP 作成を使う"
          checked={on}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.checked;
            setOn(next);
            start(async () => setState(await saveLpFeature(next)));
          }}
          className="mt-0.5 size-4 accent-[var(--accent)]"
        />
        <span>
          LP 作成（有料機能）を使う
          <span className="block text-[12px] leading-relaxed text-soft">
            オンにすると、メニューに「LP 作成」が出て、お店の紹介やキャンペーンのページを作って公開できます。オフにすると、公開中の LP もお客様から見えなくなります（内容は消えません。オンに戻すと元どおり表示されます）。
            {lpHost ? ` 公開先のドメイン: ${lpHost}` : " 独自ドメインは未設定です（環境変数 LP_HOST）。"}
          </span>
        </span>
      </label>
      {state?.ok && <p className="text-[13px] text-success">{state.ok}</p>}
      <FormError message={state?.error} />

      <KeepForm action={redirectAction} className="ml-7 space-y-2">
        <label className="flex items-start gap-2 text-[13px]">
          <input type="checkbox" name="offRedirect" checked={redirectOn} onChange={(e) => setRedirectOn(e.target.checked)} className="mt-0.5 size-4 accent-[var(--accent)]" />
          <span>
            オフの間は、LP へのアクセスを別の URL に転送する
            <span className="block text-[12px] leading-relaxed text-soft">チェックを外すと「ページが見つかりません（404）」を出します。</span>
          </span>
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <input
            name="offRedirectUrl"
            type="url"
            inputMode="url"
            aria-label="転送先の URL"
            className="field max-w-md flex-1"
            defaultValue={offRedirectUrl ?? ""}
            placeholder="https://example.com/"
            required={redirectOn}
          />
          <SubmitButton className="btn-secondary" pendingText="保存中…">
            転送先を保存
          </SubmitButton>
        </div>
        {redirectState?.ok && <p className="text-[13px] text-success">{redirectState.ok}</p>}
        <FormError message={redirectState?.error} />
      </KeepForm>
    </div>
  );
}
