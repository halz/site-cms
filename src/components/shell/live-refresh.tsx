"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const INTERVAL_MS = 60_000;

/**
 * バッジ・通知・一覧を自動で最新にする。
 * App Router ではレイアウトが画面遷移で再描画されないため、別の端末(お客様の予約など)で増えた
 * 承認待ちや返信待ちは router.refresh() しないと反映されない。タブが前面に戻ったときと、前面の間は 1 分ごとに更新する
 */
export function LiveRefresh() {
  const router = useRouter();
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      clearInterval(timer);
      timer = setInterval(() => document.visibilityState === "visible" && router.refresh(), INTERVAL_MS);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        router.refresh();
        start();
      }
    };
    const onFocus = () => router.refresh();
    start();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, [router]);
  return null;
}
