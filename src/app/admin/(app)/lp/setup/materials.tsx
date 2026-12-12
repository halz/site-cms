"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { uploadLpPhoto, IMAGE_ACCEPT } from "@/lp/editor/fields";
import { FOCUS_RING } from "@/lp/editor/modal";
import { setupPhotoCap } from "@/lp/core/setup";
import { addSetupPhotos, removeSetupPhoto } from "./actions";

/**
 * 手順 2 の中(店舗情報の表の下)。写真(あれば)を、見本の最初のギャラリーへ足す・外す。写真は、お店から受け取ったものだけ。
 * 保存のたびに、画面が持つ updatedAt を添える(ほかで先に変わっていたら、上書きせずに読み込み直しを案内)
 */
export function SetupMaterials({ pageId, initialBase, initialPhotos, hasGallery, children, backHref, nextHref }: { pageId: number; initialBase: string; initialPhotos: string[]; hasGallery: boolean; children?: ReactNode; backHref: string; nextHref: string }) {
  const cap = setupPhotoCap();
  const input = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState(initialPhotos);
  const [base, setBase] = useState(initialBase);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [conflict, setConflict] = useState(false);
  const room = Math.max(0, cap - photos.length);

  async function onFiles(list: FileList | null) {
    // 選ばれた枚数は、欄を空にする前に控える(Chromium では、欄を空にすると、受け取った FileList も空になる)
    const selected = list ? Array.from(list) : [];
    const files = selected.slice(0, room);
    const skipped = selected.length - files.length;
    if (input.current) input.current.value = "";
    if (files.length === 0 || busy) return;
    setBusy(true);
    setErrors(skipped > 0 ? [`写真は ${cap} 枚までです。${skipped} 枚は入れていません`] : []);
    try {
      const urls: string[] = [];
      const failed: string[] = [];
      for (const f of files) {
        const r = await uploadLpPhoto(pageId, f);
        if ("error" in r) failed.push(r.error);
        else urls.push(r.url);
      }
      if (urls.length > 0) {
        const r = await addSetupPhotos(pageId, base, urls).catch(() => ({ error: "通信がうまくいかず、保存できませんでした。もう一度お試しください" }) as const);
        if ("ok" in r) {
          setPhotos(r.photos);
          setBase(r.updatedAt);
        } else {
          failed.push(r.error);
          if ("conflict" in r && r.conflict) setConflict(true);
        }
      }
      setErrors((prev) => [...prev, ...failed]);
    } finally {
      setBusy(false);
    }
  }

  async function onRemove(url: string) {
    if (busy) return;
    setBusy(true);
    setErrors([]);
    try {
      const r = await removeSetupPhoto(pageId, base, url).catch(() => ({ error: "通信がうまくいかず、保存できませんでした。もう一度お試しください" }) as const);
      if ("ok" in r) {
        setPhotos(r.photos);
        setBase(r.updatedAt);
      } else {
        setErrors([r.error]);
        if ("conflict" in r && r.conflict) setConflict(true);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {children}

      <section aria-labelledby="setup-photos-h" className="card space-y-3 p-4" data-testid="setup-photos">
        <h3 id="setup-photos-h" className="text-[14px] font-semibold">
          写真(あれば)
        </h3>
        {hasGallery ? (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <button type="button" disabled={busy || room === 0 || conflict} onClick={() => input.current?.click()} className={`btn-secondary h-11! px-4! text-[14px]! ${FOCUS_RING}`}>
                {busy ? "保存しています…" : "写真を追加"}
              </button>
              <p className="text-[13px] text-soft" data-testid="photo-count">
                <span className="tabular-nums">
                  {photos.length} / {cap}
                </span>{" "}
                枚。お店から受け取った写真だけを入れます
              </p>
              <input ref={input} type="file" accept={IMAGE_ACCEPT} multiple className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => onFiles(e.target.files)} data-testid="photo-input" />
            </div>
            {photos.length > 0 && (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" data-testid="photo-list">
                {photos.map((u, i) => (
                  <li key={u} className="space-y-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element -- 保存した写真を、そのまま小さく見せる */}
                    <img src={u} alt={`追加した写真 ${i + 1}`} className="aspect-[4/3] w-full rounded-lg border border-border object-cover" />
                    <button type="button" disabled={busy || conflict} onClick={() => onRemove(u)} aria-label={`写真 ${i + 1} を外す`} className={`btn-secondary h-11! w-full px-3! text-[13px]! ${FOCUS_RING}`}>
                      外す
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[12px] text-soft">写真は、見本のいちばん上のギャラリーに並びます。順番や説明は、編集画面で直せます。</p>
          </>
        ) : (
          <p className="text-[13px] text-soft" data-testid="no-gallery">
            この見本には、写真を並べる場所がありません。写真は、編集画面で入れられます。
          </p>
        )}
        {errors.length > 0 && (
          <ul role="alert" className="banner-warning space-y-1" data-testid="photo-errors">
            {errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        )}
        {conflict && (
          <p role="alert" className="banner-warning">
            {/* 同じ URL への Link では文書が変わらないので、ページを読み込み直す(最新の写真と更新時刻で、操作できる状態に戻る) */}
            <button type="button" onClick={() => window.location.reload()} className={`min-h-11 underline ${FOCUS_RING}`} data-testid="photo-reload">
              画面を読み込み直す
            </button>
          </p>
        )}
      </section>

      {/* 操作バー: 画面の下に貼りつく(sticky) */}
      <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-border bg-card px-4 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(0_0_0/0.06)] lg:-mx-6 lg:px-6">
        <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2">
          <Link href={backHref} className={`btn-secondary h-11! px-4! text-[14px]! ${FOCUS_RING}`}>
            種類と雰囲気に戻る
          </Link>
          {busy ? (
            <span aria-disabled="true" className="btn-primary h-11! px-5! text-[14px]! opacity-50">
              次へ(下書きを確かめる)
            </span>
          ) : (
            <Link href={nextHref} className={`btn-primary h-11! px-5! text-[14px]! ${FOCUS_RING}`}>
              次へ(下書きを確かめる)
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
