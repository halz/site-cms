"use client";

import Link from "next/link";
import { useActionState, type ReactNode } from "react";
import { FOCUS_RING } from "@/lp/editor/modal";
import { finishSetup, type SetupFormState } from "./actions";
import { setupStorageKey } from "./materials";

/** 通信が切れたとき(移れなかったとき)は、画面の中にエラーを出して、そのまま押し直せるようにする */
async function finishWithRetry(prev: SetupFormState, fd: FormData): Promise<SetupFormState> {
  try {
    return await finishSetup(prev, fd);
  } catch (e) {
    if ((e as { digest?: string } | null)?.digest?.startsWith("NEXT_REDIRECT")) {
      // 編集画面へ移れる = かんたん開設は終わり。この端末に残していた入力(貼った文章・選んだ投稿)を消す
      try {
        window.localStorage.removeItem(setupStorageKey(Number(fd.get("page"))));
      } catch {
        // 消せない端末でも、先へ進める
      }
      throw e;
    }
    return { error: "編集画面を開けませんでした。もう一度試してください" };
  }
}

/**
 * 手順 3 の下のところ: 「Google ビジネスプロフィールと同じ」の確認(任意。公開できる人で、店名・住所・電話のどれかが入っているときだけ)と、
 * 「編集画面で開く」(目印を外して、編集画面へ)。送信中は押せない(二重に送らない)
 */
export function FinishForm({ pageId, base, showGbp, backHref, children }: { pageId: number; base: string; showGbp: boolean; backHref: string; children?: ReactNode }) {
  const [state, action, pending] = useActionState(finishWithRetry, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="page" value={pageId} />
      <input type="hidden" name="base" value={base} />
      {children}
      {showGbp && (
        <label className="card flex min-h-11 cursor-pointer items-start gap-2.5 p-4 text-[14px]" data-testid="gbp-check">
          <input type="checkbox" name="gbp" value="1" className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]" />
          <span>
            Google ビジネスプロフィールと同じ店名・住所・電話であることを確かめた
            <span className="mt-1 block text-[12px] text-soft">任意です。あとで、編集画面の「検索」からも確かめられます。</span>
          </span>
        </label>
      )}

      {/* 操作バー: 画面の下に貼りつく(sticky) */}
      <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-border bg-card px-4 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(0_0_0/0.06)] lg:-mx-6 lg:px-6">
        {state?.error && (
          <p role="alert" className="banner-warning mt-2" data-testid="setup-error">
            {state.error}
          </p>
        )}
        <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2">
          <Link href={backHref} className={`btn-secondary h-11! px-4! text-[14px]! ${FOCUS_RING}`}>
            材料に戻る
          </Link>
          <button type="submit" disabled={pending} className={`btn-primary h-11! px-5! text-[14px]! ${FOCUS_RING}`}>
            {pending ? "開いています…" : "編集画面で開く"}
          </button>
        </div>
      </div>
    </form>
  );
}
