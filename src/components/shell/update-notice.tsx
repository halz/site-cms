"use client";

import { useEffect, useState } from "react";

const INTERVAL_MS = 5 * 60_000;

/**
 * 新しい版を公開したあと、開いたままの画面に「再読み込み」を出す。
 * Vercel では開いたままのタブが古い版に固定されるため、画面の自動更新だけでは新しい機能が出てこない。
 * 入力中の内容を消さないよう、自動では読み込み直さずボタンで知らせる
 */
export function UpdateNotice({ version }: { version: string }) {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    if (!version) return;
    let stopped = false;
    const check = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok) return;
        const { version: latest } = (await res.json()) as { version?: string };
        if (latest && latest !== version) setStale(true);
      } catch {
        // オフラインなどは次の確認で
      }
    };
    const timer = setInterval(check, INTERVAL_MS);
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    void check();
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [version]);

  if (!stale) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-3" aria-live="polite">
      <div className="animate-pop pointer-events-auto flex w-full max-w-[420px] items-center gap-3 rounded-xl border border-primary bg-popover p-3 text-[13px] shadow-overlay">
        <p className="min-w-0 flex-1 leading-snug">
          <span className="block font-medium">新しいバージョンが公開されました</span>
          <span className="text-soft">再読み込みすると新しい機能が使えます</span>
        </p>
        <button type="button" className="btn-primary h-8 shrink-0 px-3 text-[12px]" onClick={() => window.location.reload()}>
          再読み込み
        </button>
      </div>
    </div>
  );
}
