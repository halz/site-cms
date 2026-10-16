"use client";

import { useState } from "react";
import { resizeImage } from "@/lib/image";

/**
 * 参考画像の選択。選んだ画像はその場で長辺 1600px の JPEG に縮小し、input の files を差し替えて送信サイズを抑える
 * (Server Action の上限内に収める)。name="photos" でフォームと一緒に送る
 */
export function PhotoInput({ max, name = "photos", initial = 0 }: { max: number; name?: string; initial?: number }) {
  const [previews, setPreviews] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const remaining = Math.max(0, max - initial);
  return (
    <div className="space-y-2">
      <label className={`btn-secondary cursor-pointer ${remaining === 0 ? "pointer-events-none opacity-50" : ""}`}>
        {busy ? "準備中…" : previews.length ? "写真を選び直す" : "写真を選ぶ"}
        <input
          type="file"
          name={name}
          accept="image/jpeg,image/png,image/webp"
          multiple={remaining > 1}
          className="sr-only"
          onChange={async (e) => {
            const input = e.currentTarget;
            const files = Array.from(input.files ?? []).slice(0, remaining);
            if (!files.length) return;
            setBusy(true);
            try {
              const dt = new DataTransfer();
              const urls: string[] = [];
              for (const f of files) {
                const small = await resizeImage(f, 1600, 0.85);
                const file = new File([small], f.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
                dt.items.add(file);
                urls.push(URL.createObjectURL(file));
              }
              input.files = dt.files;
              setPreviews((old) => {
                old.forEach((u) => URL.revokeObjectURL(u));
                return urls;
              });
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {previews.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {previews.map((u) => (
            // eslint-disable-next-line @next/next/no-img-element -- 端末内のプレビュー
            <img key={u} src={u} alt="" className="size-20 rounded-lg border border-border object-cover" />
          ))}
        </div>
      )}
    </div>
  );
}
