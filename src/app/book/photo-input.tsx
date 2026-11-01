"use client";

import { useRef, useState } from "react";
import { resizeImage } from "@/lib/image";

type Picked = { file: File; url: string };

/**
 * 参考画像の添付。「写真を選ぶ」(端末のアルバム)と「カメラで撮る」(その場で撮影)のどちらからも追加でき、
 * 最大枚数まで積み上げられる(1 枚ずつ外せる)。選んだ画像はその場で長辺 1600px の JPEG に縮小し、
 * name="photos" の input に差し替えてフォームと一緒に送る(Server Action の上限内に収める)
 */
export function PhotoInput({ max, name = "photos", initial = 0 }: { max: number; name?: string; initial?: number }) {
  const [picked, setPicked] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false);
  const formInput = useRef<HTMLInputElement>(null);
  const remaining = Math.max(0, max - initial - picked.length);

  const sync = (list: Picked[]) => {
    const dt = new DataTransfer();
    for (const p of list) dt.items.add(p.file);
    if (formInput.current) formInput.current.files = dt.files;
  };
  const add = async (files: File[]) => {
    const take = files.slice(0, remaining);
    if (!take.length) return;
    setBusy(true);
    try {
      const added: Picked[] = [];
      for (const f of take) {
        const small = await resizeImage(f, 1600, 0.85);
        const file = new File([small], (f.name || "photo").replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
        added.push({ file, url: URL.createObjectURL(file) });
      }
      setPicked((old) => {
        const next = [...old, ...added];
        sync(next);
        return next;
      });
    } finally {
      setBusy(false);
    }
  };
  const remove = (url: string) => {
    setPicked((old) => {
      const next = old.filter((p) => p.url !== url);
      URL.revokeObjectURL(url);
      sync(next);
      return next;
    });
  };
  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    await add(Array.from(input.files ?? []));
    input.value = ""; // 同じ写真をもう一度選べるように
  };

  return (
    <div className="space-y-2">
      {/* フォームで送る本体(表示しない)。選んだ写真をここにまとめる */}
      <input ref={formInput} type="file" name={name} className="sr-only" tabIndex={-1} aria-hidden multiple />
      <div className="flex flex-wrap gap-2">
        <label className={`btn-secondary cursor-pointer ${remaining === 0 || busy ? "pointer-events-none opacity-50" : ""}`}>
          {busy ? "準備中…" : "写真を選ぶ"}
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple={remaining > 1} className="sr-only" onChange={onPick} disabled={remaining === 0} />
        </label>
        <label className={`btn-secondary cursor-pointer ${remaining === 0 || busy ? "pointer-events-none opacity-50" : ""}`}>
          カメラで撮る
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={onPick} disabled={remaining === 0} />
        </label>
        <span className="self-center text-[12px] text-subtle tabular-nums">
          {initial + picked.length} / {max} 枚
        </span>
      </div>
      {picked.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {picked.map((p) => (
            <li key={p.url} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- 端末内のプレビュー */}
              <img src={p.url} alt="" className="size-20 rounded-lg border border-border object-cover" />
              <button
                type="button"
                onClick={() => remove(p.url)}
                aria-label="この写真を外す"
                className="absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full bg-foreground text-[12px] leading-none text-background shadow-raised"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
