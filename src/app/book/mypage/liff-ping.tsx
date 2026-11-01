"use client";

import { useEffect, useRef, useState } from "react";
import { bookingPingText } from "@/lib/domain/line-chat";
import { useLiff } from "../liff-provider";

type Status = "idle" | "sending" | "sent" | "failed";

/**
 * LINE の中から予約したとき、予約番号入りの一言をお客様側から自動で送る(公式アカウントのトークから開いた場合だけ送れる)。
 * 送れた場合は手動ボタンを隠し、送れなかった場合や通常ブラウザでは従来の「予約番号を送る」ボタンを出す
 */
export function LiffPing({ reservationId, autoSend, manualHref, talkHref }: { reservationId: number; autoSend: boolean; manualHref: string; talkHref: string }) {
  const { ready, inClient } = useLiff();
  const [status, setStatus] = useState<Status>("idle");

  const startedRef = useRef(false);
  useEffect(() => {
    if (!autoSend || !ready || !inClient || startedRef.current) return;
    startedRef.current = true;
    const key = `ping:${reservationId}`;
    // 送信は非同期に行い、結果が返ってきたときだけ state を更新する(effect 内で同期的に setState しない)
    (async () => {
      try {
        if (sessionStorage.getItem(key)) return "sent" as const;
      } catch {}
      await Promise.resolve();
      setStatus("sending");
      try {
        const { default: liff } = await import("@line/liff");
        await liff.sendMessages([{ type: "text", text: bookingPingText(reservationId) }]);
        try {
          sessionStorage.setItem(key, "1");
        } catch {}
        return "sent" as const;
      } catch {
        return "failed" as const;
      }
    })().then((s) => setStatus(s));
  }, [autoSend, ready, inClient, reservationId]);

  if (status === "sent") {
    return <p className="banner-success">公式 LINE に予約番号 {reservationId} を送りました。確認後、同じトークでご連絡します。</p>;
  }
  if (status === "sending") return <p className="text-[13px] text-soft">公式 LINE に予約番号を送っています…</p>;
  return (
    <section className="card space-y-2">
      <p className="text-[14px] leading-relaxed">
        <b>公式 LINE で返信を受け取るために</b>、下のボタンから予約番号を一言送ってください（送信ボタンを押すだけです）。
      </p>
      <a href={manualHref} className="btn-primary h-11 w-full text-[14px]">
        公式 LINE で予約番号 {reservationId} を送る
      </a>
      <p className="text-[12px] leading-relaxed text-subtle">
        LINE が開かない場合は、
        <a href={talkHref} className="text-accent underline">
          公式アカウントのトーク
        </a>
        を開いて「予約番号 {reservationId}」と送ってください。
      </p>
    </section>
  );
}
