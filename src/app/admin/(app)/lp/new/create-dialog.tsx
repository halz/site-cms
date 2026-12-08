"use client";

import { type RefObject, useActionState, useId, useState } from "react";
import { FormError, KeepForm, SubmitButton } from "@/lp/host/ui";
import { lpPublicUrl } from "@/lp/core/routing";
import { businessKindOf, type LpPageKind, type LpTemplate } from "@/lp/templates";
import { createLp, type LpFormState } from "../actions";
import { SLUG_HINT } from "../lp-forms";
import { FOCUS_RING, Modal } from "@/lp/editor/modal";
import { industryLabel, PaletteDots } from "./template-card";

export type CreateContext = {
  /** いまあるページの数と、使われている URL 名 */
  pageCount: number;
  slugs: string[];
  /** いまのホーム(無ければ null) */
  homeTitle: string | null;
  /** 公開できる人だけが、ホームの指定・業種の設定をできる */
  canPublish: boolean;
  /** サイトの設定の「業種」が空か */
  businessKindEmpty: boolean;
  urlOpts: { lpHosts: string[]; origin: string };
};

/** 通信が切れたとき(作られていないとき)は、ダイアログの中にエラーを出して、そのまま押し直せるようにする */
async function createWithRetry(prev: LpFormState, fd: FormData): Promise<LpFormState> {
  try {
    return await createLp(prev, fd);
  } catch (e) {
    // 作成に成功すると、サーバーの redirect が画面の移動として扱われる。それは止めない
    if ((e as { digest?: string } | null)?.digest?.startsWith("NEXT_REDIRECT")) throw e;
    return { error: "作成できませんでした。通信の状態を確かめて、もう一度お試しください" };
  }
}

/** 使われていない URL 名(page-3 が使用済みなら page-3-2 …) */
function freeSlug(base: string, used: string[]): string {
  if (!used.includes(base)) return base;
  for (let n = 2; ; n++) if (!used.includes(`${base}-${n}`)) return `${base}-${n}`;
}

/**
 * C. 名前と URL 名を決めるダイアログ(PC: 中央 480px / スマホ: 下からのシート)。
 * template = null は「基本の形(見本なし)」。送信が成功した 1 回だけページが作られ、編集画面へ移る
 */
export function CreateDialog({ template, pageKind = null, ctx, onBack, returnFocusRef }: { template: LpTemplate | null; pageKind?: Pick<LpPageKind, "id" | "label" | "slug"> | null; ctx: CreateContext; onBack: () => void; returnFocusRef: RefObject<HTMLElement | null> }) {
  const [state, action] = useActionState<LpFormState, FormData>(createWithRetry, null);
  const uid = useId();
  // ページの種類から作るとき(2 つ目以降)は、ホームにしない・業種も変えない
  const canHome = !pageKind && ctx.canPublish && ctx.homeTitle === null;
  const [home, setHome] = useState(canHome);
  const [title, setTitle] = useState(pageKind ? pageKind.label : ctx.pageCount === 0 ? "トップページ" : "新しいページ");
  const [slugEdited, setSlugEdited] = useState<string | null>(null);
  const slug = slugEdited ?? (pageKind ? freeSlug(pageKind.slug, ctx.slugs) : home ? freeSlug("top", ctx.slugs) : freeSlug(`page-${ctx.pageCount + 1}`, ctx.slugs));
  const kindLabel = template ? businessKindOf(template.industry) : null;
  const showKind = Boolean(template && !pageKind && ctx.canPublish && ctx.businessKindEmpty);
  const [kind, setKind] = useState(true);
  const url = lpPublicUrl({ slug: slug || "…", isHome: home }, ctx.urlOpts);

  return (
    <Modal label="ページの名前を決めましょう" onClose={onBack} returnFocusRef={returnFocusRef} className="max-md:mb-0 max-md:max-h-[90dvh] max-md:w-full max-md:rounded-t-2xl md:w-[480px] md:rounded-2xl">
      <KeepForm action={action} className="flex max-h-[90dvh] flex-col gap-4 overflow-y-auto p-5">
        <div>
          <h2 className="text-[18px] leading-snug font-semibold">ページの名前を決めましょう</h2>
          <p className="mt-1.5 flex items-center gap-2 text-[13px] text-soft">
            {pageKind ? (
              <span>ページの種類: {pageKind.label}（配色・書体・ヘッダーは、ホームに揃えます）</span>
            ) : template ? (
              <>
                <PaletteDots template={template} size={14} />
                <span>
                  {template.label}（{industryLabel(template)}）
                </span>
              </>
            ) : (
              "基本の形(見本なし)"
            )}
          </p>
        </div>
        {template && <input type="hidden" name="template" value={template.id} />}
        {pageKind && <input type="hidden" name="kind" value={pageKind.id} />}

        <div>
          <label className="label" htmlFor={`${uid}-title`}>
            ページの名前
          </label>
          <input id={`${uid}-title`} name="title" value={title} onChange={(e) => setTitle(e.target.value)} className="field min-h-11" maxLength={60} required data-autofocus />
          <p className="mt-1.5 text-[12px] text-soft">管理画面で見分けるための名前です。あとで変えられます。</p>
        </div>

        <div>
          <label className="label" htmlFor={`${uid}-slug`}>
            URL 名
          </label>
          <input
            id={`${uid}-slug`}
            name="slug"
            value={slug}
            onChange={(e) => setSlugEdited(e.target.value)}
            className="field min-h-11"
            maxLength={40}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            aria-describedby={`${uid}-url`}
          />
          <p id={`${uid}-url`} className="mt-1.5 text-[12px] break-all text-soft">
            できあがる URL: <span className="font-medium text-foreground tabular-nums">{url}</span>
          </p>
          <p className="mt-1 text-[12px] text-soft">{SLUG_HINT}</p>
        </div>

        {canHome && (
          <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-[13px]">
            <input type="checkbox" name="home" value="1" checked={home} onChange={(e) => setHome(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]" />
            <span>このページを、お店のトップ(ホーム)にする</span>
          </label>
        )}
        {ctx.homeTitle !== null && <p className="text-[12px] text-soft">いまのホームは『{ctx.homeTitle}』です。</p>}

        {showKind && kindLabel && (
          <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-[13px]">
            <input type="checkbox" name="businessKind" value={kindLabel} checked={kind} onChange={(e) => setKind(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]" />
            <span>
              サイトの業種を『{kindLabel}』にする
              <span className="block text-[12px] text-soft">AI が文章を整えるときの前提に使います。</span>
            </span>
          </label>
        )}

        <FormError message={state?.error} />
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={onBack} className={`btn-ghost h-11! px-4! ${FOCUS_RING}`}>
            戻る
          </button>
          <SubmitButton className={`btn-primary h-11! px-5! text-[14px]! ${FOCUS_RING}`} pendingText="作成中…">
            作成して編集を始める
          </SubmitButton>
        </div>
      </KeepForm>
    </Modal>
  );
}
