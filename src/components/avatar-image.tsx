"use client";

import { useState } from "react";

/**
 * お客様のアイコン。LINE のアイコンがあれば画像、なければ(読み込めなければ)名前の頭文字。
 * LINE のアイコン URL は相手がアイコンを変えると読めなくなるので、失敗したら頭文字に戻す
 */
export function AvatarImage({ name, src, className }: { name: string; src?: string | null; className: string }) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- LINE の CDN の画像をそのまま表示(next/image の最適化は不要)
      <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={`shrink-0 bg-muted object-cover shadow-raised ${className}`} />
    );
  }
  return <span className={`flex shrink-0 items-center justify-center bg-muted text-soft shadow-raised ${className}`}>{name.slice(0, 1)}</span>;
}
