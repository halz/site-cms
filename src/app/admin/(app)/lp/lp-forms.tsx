"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { FormError, KeepForm, SubmitButton, TrashIcon } from "@/lp/host/ui";
import { clipChars } from "@/lp/core/kit";
import { deleteConfirmText } from "@/lp/core/page-delete";
import { deleteLp, saveLpInfo, type LpFormState, unpublishLp } from "./actions";

/** 入力の上限は、文字単位(「𠮷」や絵文字を 2 と数えない。maxLength は使わない) */
function clipInput(el: HTMLInputElement | HTMLTextAreaElement, max: number) {
  const v = clipChars(el.value, max);
  if (v !== el.value) el.value = v;
}

export const SLUG_HINT = "半角の英小文字・数字・ハイフン（例: spring-campaign）。ページの URL の最後に付きます。";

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
          <input id="metaTitle" name="metaTitle" className="field" onInput={(e) => clipInput(e.currentTarget, 70)} defaultValue={page.metaTitle} placeholder="空なら「LP の名前 | 店名」" />
        </div>
        <div>
          <label className="label" htmlFor="metaDescription">
            検索結果に出す説明（任意）
          </label>
          <textarea id="metaDescription" name="metaDescription" className="field" rows={3} onInput={(e) => clipInput(e.currentTarget, 200)} defaultValue={page.metaDescription} placeholder="空ならメインビジュアルの文章を使います" />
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

/** 非公開にする。ナビに出ているページは、お客様に見えなくなることを先に確かめる(navLabel = ナビでの名前。ナビに出ていなければ null) */
export function UnpublishLpButton({ id, navLabel }: { id: number; navLabel: string | null }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btn-secondary"
      disabled={pending}
      onClick={() => {
        if (navLabel !== null && !confirm(`このページを非公開にしますか？\nナビの「${navLabel}」は、お客様に表示されなくなります。\n（ナビの設定には残るので、公開し直すと元の場所に戻ります）`)) return;
        start(() => unpublishLp(id));
      }}
    >
      {pending ? "処理中…" : "非公開にする"}
    </button>
  );
}

/**
 * 削除に失敗したときの知らせ(固定の日本語。編集画面と同じ文。サーバーのエラーの文は付けない: 本番では英語の決まり文句になるため)。
 * 知らせは、幅 640 以上では「削除」の下に浮かせて出す(箱の幅を広げない。広げると、右寄せのボタンが左へ動き、押した所から逃げて見える)。
 * そのため、置き先の箱(一覧の行の操作の箱・設定画面の「削除」の箱)には relative を付ける。幅 640 未満は、箱の中に 1 行で出す
 */
const DELETE_FAILED = "削除できませんでした。通信の状態を確かめて、もう一度お試しください。";

export function DeleteLpButton({ id, title, published, inNav = false, label, className = "" }: { id: number; title: string; published: boolean; inNav?: boolean; label?: string; className?: string }) {
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  // 失敗したら、押したこのボタンへキーボードの位置を戻す(処理中は無効で、位置が画面の先頭へ落ちるため。また押せるようになってから)
  const alertEl = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!failed || pending) return;
    button.current?.focus();
    // 幅 640 未満は、知らせが「削除」の下に出て、画面の下の外になることがある(一覧の最後の行など)。入る分だけ(最小限)スクロールする
    if (window.matchMedia("(max-width: 639.98px)").matches) alertEl.current?.scrollIntoView({ block: "nearest" });
  }, [failed, pending]);
  return (
    <>
      <button
        ref={button}
        type="button"
        className={`btn-danger ${className}`.trim()}
        aria-label={label}
        disabled={pending}
        onClick={() => {
          // 確認でやめたら何もしない(キーボードの位置も、押したこのボタンのまま)
          if (!confirm(deleteConfirmText({ title, published, inNav }))) return;
          setFailed(false);
          start(async () => {
            try {
              await deleteLp(id);
            } catch (e) {
              // 移動(redirect)はそのまま通す。それ以外の失敗は、画面に残して知らせる(ボタンはまた押せる)
              if (String((e as { digest?: unknown } | null)?.digest ?? "").startsWith("NEXT_REDIRECT")) throw e;
              setFailed(true);
            }
          });
        }}
      >
        <TrashIcon />
        削除
      </button>
      {failed && (
        <span ref={alertEl} role="alert" className="block basis-full text-[12px] text-danger max-sm:col-span-full max-sm:scroll-mb-1 sm:absolute sm:top-full sm:right-0 sm:z-10 sm:mt-0.5 sm:w-max sm:max-w-[26rem] sm:basis-auto sm:text-right">
          {DELETE_FAILED}
        </span>
      )}
    </>
  );
}
