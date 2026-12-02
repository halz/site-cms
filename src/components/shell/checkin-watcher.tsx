"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ScanIcon, XIcon } from "@/components/icons";
import { minToHm } from "@/lib/domain/time";

type CheckinEvent = {
  id: number;
  customerId: number;
  name: string;
  method: "self" | "staff";
  status: "waiting" | "linked" | "dismissed";
  reservationId: number | null;
  startMin: number | null;
  menu: string | null;
  createdAt: string;
};

const POLL_MS = 6000;
/** カルテを自動で開いてよい画面(入力中のフォームを壊さない) */
const AUTO_OPEN_PATHS = new Set(["/admin", "/admin/reception", "/admin/reservations", "/admin/customers"]);

/**
 * 来店(チェックイン)の監視。管理画面を開いている間、数秒ごとに新しいチェックインを取りに行き、
 * あれば画面内のトーストで知らせて一覧を更新する。PC では設定に応じてカルテを自動で開く
 */
export function CheckinWatcher({ initialId, autoOpenKarte, sound }: { initialId: number; autoOpenKarte: boolean; sound: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const [toasts, setToasts] = useState<CheckinEvent[]>([]);
  const sinceRef = useRef(initialId);
  const pathRef = useRef(pathname);
  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      if (stopped) return;
      if (document.visibilityState === "visible") {
        try {
          const res = await fetch(`/api/checkin/latest?since=${sinceRef.current}`, { cache: "no-store" });
          if (res.ok) {
            const { events } = (await res.json()) as { events: CheckinEvent[] };
            const fresh = events.filter((e) => e.id > sinceRef.current && e.status !== "dismissed");
            if (fresh.length) {
              sinceRef.current = Math.max(...fresh.map((e) => e.id));
              // 自分で押した手動チェックインは画面がすでに更新されているので知らせない
              const arrivals = fresh.filter((e) => e.method === "self");
              if (arrivals.length) {
                setToasts((t) => [...arrivals.reverse(), ...t].slice(0, 5));
                if (sound) beep();
                router.refresh();
                // PC で一覧系の画面を開いているときだけカルテへ。続けて来店したときは受付ページに留める
                const wide = window.matchMedia("(min-width: 1024px)").matches;
                if (autoOpenKarte && wide && AUTO_OPEN_PATHS.has(pathRef.current)) {
                  router.push(arrivals.length === 1 ? `/admin/customers/${arrivals[0].customerId}` : "/admin/reception");
                }
              } else {
                router.refresh();
              }
            }
          }
        } catch {
          // 通信が切れていても次の周期でやり直す(サーバーの保存データが正)
        }
      }
      timer = setTimeout(tick, POLL_MS);
    };
    timer = setTimeout(tick, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        clearTimeout(timer);
        void tick();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router, autoOpenKarte, sound]);

  if (!toasts.length) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[66px] z-50 flex flex-col items-center gap-2 px-3 sm:items-end sm:px-4" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="animate-pop pointer-events-auto flex w-full max-w-[380px] items-start gap-3 rounded-xl border border-primary bg-popover p-3 shadow-overlay"
        >
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <ScanIcon className="size-4" />
          </span>
          <div className="min-w-0 flex-1 text-[13px] leading-snug">
            <p className="text-[14px] font-medium">{t.name} 様が来店しました</p>
            <p className="mt-0.5 text-soft">
              {t.reservationId && t.startMin != null ? `予約 ${minToHm(t.startMin)}〜 ・ ${t.menu ?? ""}` : "予約なし（受付待ち）"}
            </p>
            <div className="mt-2 flex gap-1.5">
              <Link href={`/admin/customers/${t.customerId}`} className="btn-primary h-8 px-3 text-[12px]" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}>
                カルテを開く
              </Link>
              <Link href="/admin/reception" className="btn-secondary h-8 px-3 text-[12px]" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}>
                受付へ
              </Link>
            </div>
          </div>
          <button type="button" className="btn-icon-ghost -mt-1 -mr-1" aria-label="閉じる" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}>
            <XIcon />
          </button>
        </div>
      ))}
    </div>
  );
}

/** 短い通知音(音声ファイルなしで鳴らす) */
function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const play = (at: number, freq: number) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.2, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
      o.connect(g).connect(ctx.destination);
      o.start(at);
      o.stop(at + 0.3);
    };
    play(ctx.currentTime, 880);
    play(ctx.currentTime + 0.18, 1320);
    setTimeout(() => void ctx.close(), 800);
  } catch {}
}
