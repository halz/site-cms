"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";

type LiffState = { ready: boolean; inClient: boolean };
const LiffContext = createContext<LiffState>({ ready: false, inClient: false });
export const useLiff = () => useContext(LiffContext);

/**
 * LINE の中(LIFF ブラウザ)で予約ページを開いたときだけ働く:
 * - LIFF SDK を初期化し、LINE 内かどうかを配下の画面に知らせる(予約時にお客様側から自動で一言送るため)
 * - 未ログインなら LIFF の ID トークンで自動ログイン(LINE ログイン画面を経由しない)
 * 通常のブラウザでは何もしない(初期化に失敗しても予約の流れに影響させない)
 */
export function LiffProvider({ liffId, loggedIn, children }: { liffId: string | null; loggedIn: boolean; children: React.ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<LiffState>({ ready: false, inClient: false });

  useEffect(() => {
    // LINE アプリ内のブラウザ(UA に "Line/")のときだけ SDK を読み込む。通常のブラウザでは何もしない
    if (!liffId || !/\bLine\//.test(navigator.userAgent)) return;
    let cancelled = false;
    (async () => {
      try {
        const { default: liff } = await import("@line/liff");
        await liff.init({ liffId });
        if (cancelled) return;
        const inClient = liff.isInClient();
        setState({ ready: true, inClient });
        if (inClient && !loggedIn && liff.isLoggedIn()) {
          const idToken = liff.getIDToken();
          if (idToken) {
            const res = await fetch("/api/auth/line/liff", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken }) });
            if (res.ok && !cancelled) router.refresh();
          }
        }
      } catch {
        if (!cancelled) setState({ ready: true, inClient: false });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [liffId, loggedIn, router]);

  return <LiffContext value={state}>{children}</LiffContext>;
}
