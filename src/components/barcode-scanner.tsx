"use client";

import { useEffect, useRef, useState } from "react";
import { XIcon } from "./icons";

/**
 * スマホの背面カメラでバーコード(JAN/EAN・UPC・Code128 等)を読む全画面ビュー。
 * continuous=true なら読み取り後も閉じずに次を待つ(棚卸し用)
 */
export function BarcodeScanner({
  onDetected,
  onClose,
  continuous = false,
  hint,
}: {
  onDetected: (code: string) => void;
  onClose: () => void;
  continuous?: boolean;
  hint?: React.ReactNode;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  // 最新のコールバックを effect の外から参照する(カメラを張り直さないため)
  const cb = useRef({ onDetected, onClose, continuous });
  useEffect(() => {
    cb.current = { onDetected, onClose, continuous };
  });

  useEffect(() => {
    let stopped = false;
    let controls: { stop: () => void } | null = null;
    // 映り続けている間は1回だけ報告する。一度画面から外れて(0.8秒以上見えなくなって)から再び映ったら次の1回
    let last = { code: "", seenAt: 0 };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("このブラウザではカメラを使えません。HTTPS で開いているか確認してください");
        return;
      }
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import("@zxing/browser"),
          import("@zxing/library"),
        ]);
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
          BarcodeFormat.ITF,
          BarcodeFormat.QR_CODE,
        ]);
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 });
        if (stopped || !videoRef.current) return;
        controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
          videoRef.current,
          (result) => {
            if (!result || stopped) return;
            const code = result.getText().trim();
            const now = Date.now();
            const stillInView = code === last.code && now - last.seenAt < 800;
            last = { code, seenAt: now };
            if (stillInView) return;
            navigator.vibrate?.(60);
            setFlash(code);
            setTimeout(() => setFlash(null), 900);
            cb.current.onDetected(code);
            if (!cb.current.continuous) {
              stopped = true;
              controls?.stop();
              cb.current.onClose();
            }
          },
        );
        if (stopped) controls.stop();
      } catch (e) {
        const name = e instanceof Error ? e.name : "";
        setError(
          name === "NotAllowedError"
            ? "カメラの使用が許可されていません。ブラウザの設定でカメラを許可してください"
            : name === "NotFoundError"
              ? "カメラが見つかりません"
              : "カメラを起動できませんでした",
        );
      }
    })();

    return () => {
      stopped = true;
      controls?.stop();
    };
  }, []);

  return (
    <div className="animate-fade fixed inset-0 z-[60] flex flex-col bg-black text-white" role="dialog" aria-label="バーコード読み取り">
      <div className="flex h-14 shrink-0 items-center gap-3 px-4 pt-[env(safe-area-inset-top)]">
        <p className="flex-1 text-[14px] font-medium">バーコードを枠に合わせてください</p>
        <button type="button" onClick={onClose} className="flex size-9 items-center justify-center rounded-full bg-white/15" aria-label="閉じる">
          <XIcon className="size-4" />
        </button>
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <video ref={videoRef} className="absolute inset-0 size-full object-cover" playsInline muted />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className={`h-[34%] w-[82%] max-w-[420px] rounded-2xl border-2 transition-colors ${flash ? "border-emerald-400" : "border-white/80"}`}
            style={{ boxShadow: "0 0 0 100vmax rgba(0,0,0,.45)" }}
          />
        </div>
        {flash && (
          <p className="absolute top-4 left-1/2 -translate-x-1/2 rounded-full bg-emerald-500 px-3 py-1.5 text-[13px] font-medium tabular-nums">
            {flash}
          </p>
        )}
        {error && (
          <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 rounded-xl bg-white/10 p-4 text-center text-[14px] leading-relaxed backdrop-blur">
            {error}
          </div>
        )}
      </div>
      {hint && <div className="shrink-0 bg-black px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">{hint}</div>}
    </div>
  );
}
