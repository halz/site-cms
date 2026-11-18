"use client";

import { useActionState, useTransition } from "react";
import { TrashIcon } from "@/components/icons";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { createLp, deleteLp, saveLpInfo, type LpFormState } from "./actions";

const SLUG_HINT = "半角の英小文字・数字・ハイフン（例: spring-campaign）。ページの URL の最後に付きます。";

export function LpCreateForm() {
  const [state, action] = useActionState<LpFormState, FormData>(createLp, null);
  return (
    <KeepForm action={action} className="card space-y-4">
      <div>
        <label className="label" htmlFor="title">
          LP の名前
        </label>
        <input id="title" name="title" className="field" maxLength={60} placeholder="例: 春のキャンペーン" required autoFocus />
        <p className="mt-1.5 text-[12px] text-soft">管理画面で見分けるための名前です。あとで変えられます。</p>
      </div>
      <div>
        <label className="label" htmlFor="slug">
          URL 名
        </label>
        <input id="slug" name="slug" className="field" maxLength={40} placeholder="spring-campaign" autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
        <p className="mt-1.5 text-[12px] text-soft">{SLUG_HINT}</p>
      </div>
      <FormError message={state?.error} />
      <SubmitButton className="btn-primary" pendingText="作成中…">
        作成する
      </SubmitButton>
    </KeepForm>
  );
}

export function LpInfoForm({ page, canEdit }: { page: { id: number; title: string; slug: string; metaTitle: string; metaDescription: string }; canEdit: boolean }) {
  const [state, action] = useActionState<LpFormState, FormData>(saveLpInfo.bind(null, page.id), null);
  return (
    <KeepForm action={action} className="card space-y-4">
      <h2 className="section-title">基本の設定</h2>
      <fieldset disabled={!canEdit} className="space-y-4">
        <div>
          <label className="label" htmlFor="title">
            LP の名前
          </label>
          <input id="title" name="title" className="field" maxLength={60} defaultValue={page.title} required />
        </div>
        <div>
          <label className="label" htmlFor="slug">
            URL 名
          </label>
          <input id="slug" name="slug" className="field" maxLength={40} defaultValue={page.slug} autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
          <p className="mt-1.5 text-[12px] text-soft">{SLUG_HINT} 公開中に変えると、これまでの URL では開けなくなります。</p>
        </div>
        <div>
          <label className="label" htmlFor="metaTitle">
            検索結果に出すタイトル（任意）
          </label>
          <input id="metaTitle" name="metaTitle" className="field" maxLength={70} defaultValue={page.metaTitle} placeholder="空なら「LP の名前 | 店名」" />
        </div>
        <div>
          <label className="label" htmlFor="metaDescription">
            検索結果に出す説明（任意）
          </label>
          <textarea id="metaDescription" name="metaDescription" className="field" rows={3} maxLength={200} defaultValue={page.metaDescription} placeholder="空ならメインビジュアルの文章を使います" />
          <p className="mt-1.5 text-[12px] text-soft">タイトルと説明は、次に公開したときにお客様側へ反映されます。</p>
        </div>
      </fieldset>
      <FormError message={state?.error} />
      {state?.ok && <p className="text-[13px] text-success">{state.ok}</p>}
      {canEdit && (
        <SubmitButton className="btn-primary" pendingText="保存中…">
          保存
        </SubmitButton>
      )}
    </KeepForm>
  );
}

export function DeleteLpButton({ id, published }: { id: number; published: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btn-danger"
      disabled={pending}
      onClick={() => confirm(`この LP を削除しますか？\n${published ? "公開中のページも見られなくなります。" : ""}元に戻せません。`) && start(() => deleteLp(id))}
    >
      <TrashIcon />
      削除
    </button>
  );
}
