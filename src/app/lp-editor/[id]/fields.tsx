"use client";

import { useId, useRef, useState } from "react";
import { TrashIcon } from "@/components/icons";
import { ImageIcon } from "@/components/lp/editor-icons";
import { resizeImage } from "@/lib/image";
import type { LpButton, LpData } from "@/lib/domain/lp";
import { uploadImage } from "./actions";

// サイドバーの入力欄(セクションの「内容」タブで使う)

export function TextField({
  label,
  value,
  onChange,
  multiline = false,
  rows = 3,
  placeholder,
  maxLength,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  maxLength?: number;
  hint?: string;
}) {
  const id = useId();
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      {multiline ? (
        <textarea id={id} className="field" rows={rows} value={value} maxLength={maxLength} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input id={id} className="field" value={value} maxLength={maxLength} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
      {hint && <p className="mt-1.5 text-[12px] leading-relaxed text-soft">{hint}</p>}
    </div>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="flex items-start gap-2 text-[13px]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 accent-[var(--accent)]" />
      <span>
        {label}
        {hint && <span className="block text-[12px] leading-relaxed text-soft">{hint}</span>}
      </span>
    </label>
  );
}

const KIND_LABELS: Record<LpButton["kind"], string> = { booking: "Web 予約へ", tel: "お店に電話をかける", url: "ほかのページへ（URL）" };

/** ボタンの文字と行き先 */
export function ButtonField({ value, onChange, data }: { value: LpButton; onChange: (path: "label" | "kind" | "url", v: string) => void; data: Pick<LpData, "shop" | "booking"> }) {
  const id = useId();
  const hasPhone = data.shop.phone.replace(/[^\d+]/g, "") !== "";
  const note =
    value.kind === "booking" && !data.booking.enabled
      ? hasPhone
        ? "Web 予約がオフのため、いまは「電話をかける」ボタンとして表示されます。"
        : "Web 予約がオフで、お店の電話番号も未設定のため、ボタンは表示されません。"
      : value.kind === "tel" && !hasPhone
        ? "お店の電話番号が未設定のため、ボタンは表示されません（設定 → 店舗・営業時間）。"
        : value.kind === "url" && !value.url.trim()
          ? "URL を入力するとボタンが表示されます。"
          : null;
  return (
    <fieldset className="space-y-3 rounded-lg border border-border p-3">
      <legend className="px-1 text-[12px] text-soft">ボタン</legend>
      <TextField label="ボタンの文字" value={value.label} maxLength={40} onChange={(v) => onChange("label", v)} placeholder="例: ご予約はこちら" hint="空にするとボタンを出しません。" />
      <div>
        <label className="label" htmlFor={id}>
          押したときの行き先
        </label>
        <select id={id} className="field" value={value.kind} onChange={(e) => onChange("kind", e.target.value)}>
          {(Object.keys(KIND_LABELS) as LpButton["kind"][]).map((k) => (
            <option key={k} value={k}>
              {KIND_LABELS[k]}
            </option>
          ))}
        </select>
      </div>
      {value.kind === "url" && (
        <TextField label="URL" value={value.url} maxLength={500} onChange={(v) => onChange("url", v)} placeholder="https://… または #menu" hint="Instagram やホットペッパーなど、ほかのページへ移ります（別のタブで開きます）。" />
      )}
      {note && <p className="text-[12px] leading-relaxed text-warning">{note}</p>}
    </fieldset>
  );
}

/** 写真を選ぶ(ブラウザで長辺 1920px の JPEG に縮小してから保存する) */
export function ImageField({ pageId, value, onChange, hint }: { pageId: number; value: string | null; onChange: (url: string | null) => void; hint?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const blob = await resizeImage(file, 1920, 0.85);
      const fd = new FormData();
      fd.append("file", blob, "photo.jpg");
      const r = await uploadImage(pageId, fd);
      if ("error" in r) setError(r.error);
      else onChange(r.url);
    } catch {
      setError("写真を読み込めませんでした。別の写真でお試しください");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <p className="label mb-0">写真</p>
      <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element -- アップロードした写真の確認
          <img src={value} alt="選んだ写真" className="size-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-1.5 text-[12px] text-subtle">
            <ImageIcon className="size-5" />
            写真はまだありません
          </span>
        )}
        {busy && <span className="absolute inset-0 flex items-center justify-center bg-background/70 text-[13px]">保存中…</span>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => input.current?.click()}>
          <ImageIcon />
          {value ? "写真を変える" : "写真を選ぶ"}
        </button>
        {value && (
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => onChange(null)}>
            <TrashIcon />
            写真を外す
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        className="hidden"
        aria-label="写真を選ぶ"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
        }}
      />
      {hint && <p className="text-[12px] leading-relaxed text-soft">{hint}</p>}
      {error && <p className="text-[12px] leading-relaxed text-danger">{error}</p>}
    </div>
  );
}
