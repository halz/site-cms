"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { FormError } from "@/components/page-header";
import { toSquarePng } from "@/lib/image";
import { resetFaviconImage, saveFaviconImage } from "./actions";

/** 設定: サイトのアイコン(ブラウザのタブ・ホーム画面に出る画像) */
export function FaviconForm({ current, custom }: { current: string; custom: boolean }) {
  const [preview, setPreview] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview.url)), [preview]);

  async function pick(file: File | undefined) {
    setError(null);
    setOk(false);
    if (!file) return;
    try {
      const blob = await toSquarePng(file);
      setPreview({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setError("この画像は読み込めませんでした。PNG・JPEG・SVG などの画像を選んでください");
    }
  }

  function clear() {
    setPreview(null);
    if (input.current) input.current.value = "";
  }

  function save() {
    if (!preview) return;
    start(async () => {
      const fd = new FormData();
      fd.set("icon", new File([preview.blob], "icon.png", { type: "image/png" }));
      const r = await saveFaviconImage(null, fd);
      if (r?.error) return setError(r.error);
      clear();
      setOk(true);
    });
  }

  const shown = preview?.url ?? current;
  return (
    <section className="card space-y-3">
      <h2 className="section-title">アイコン（ファビコン）</h2>
      <p className="text-[12px] text-soft">ブラウザのタブや、スマートフォンのホーム画面に出る画像です。公開しているサイトのタブにも使われます。</p>
      <div className="flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={shown} alt="今のアイコン" width={64} height={64} className="size-16 rounded-lg border border-border bg-hover object-cover" />
        <div className="flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-[12px] text-soft">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shown} alt="" width={16} height={16} className="size-4" />
          タブでの見え方
        </div>
        {preview && <span className="text-[12px] text-accent">プレビュー中（まだ保存していません）</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="btn-secondary cursor-pointer">
          画像を選ぶ
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon,image/vnd.microsoft.icon,.ico"
            className="sr-only"
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </label>
        {preview && (
          <button type="button" className="btn-ghost" disabled={pending} onClick={clear}>
            やめる
          </button>
        )}
        {!preview && custom && (
          <button
            type="button"
            className="btn-ghost"
            disabled={pending}
            onClick={() => confirm("アイコンを既定（R のアイコン）に戻しますか？") && start(async () => { await resetFaviconImage(); setOk(true); })}
          >
            既定に戻す
          </button>
        )}
        <button type="button" className="btn-primary ml-auto px-5" disabled={!preview || pending} onClick={save}>
          {pending ? "保存中…" : "保存"}
        </button>
      </div>
      <p className="text-[11px] text-subtle">正方形でない画像は中央を切り抜き、192×192 の PNG にして保存します。ブラウザによっては、反映まで再読み込みが必要です。</p>
      <FormError message={error ?? undefined} />
      {ok && <p className="text-[13px] text-success">保存しました</p>}
    </section>
  );
}
