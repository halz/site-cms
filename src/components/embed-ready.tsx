"use client";

import { useEffect } from "react";

/**
 * MyCRM の枠の中で、この画面が出たことを枠の外へ知らせる({ type: "mycms-ready" } だけ。秘密・店の情報は載せない)。
 * 宛先は、つないである MyCRM の origin だけ("*" は使わない)。枠の外で開かれたときは何もしない
 */
export function EmbedReady({ origin }: { origin: string }) {
  useEffect(() => {
    if (window.parent === window) return;
    try {
      window.parent.postMessage({ type: "mycms-ready" }, origin);
    } catch {
      // 送れなくても、画面は使える(MyCRM 側が、時間がたってから案内を出す)
    }
  }, [origin]);
  return null;
}
