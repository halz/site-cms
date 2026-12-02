"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { XIcon } from "@/components/icons";
import {
  VOID_NEXT_LABELS,
  VOID_NEXT_STATUSES,
  type VoidNextStatus,
} from "@/lib/domain/sales-history";
import { voidCheckout } from "../../checkout/actions";

const HINTS: Record<VoidNextStatus, string> = {
  in_service: "打ち間違いを直して会計し直すとき。会計待ちに出ます",
  checked_in: "来店はしたが、まだ施術を始めていないとき",
  cancelled: "会計の必要がなくなったとき。会計待ちには出ません",
  no_show: "来店がなかったとき。会計待ちには出ません",
};

/** 会計の削除。理由と、削除したあとの予約の状態を選んでから削除する(削除した明細は履歴に残る) */
export function VoidSaleButton({
  reservationId,
  redirectTo,
}: {
  reservationId: number;
  /** 削除のあとに移る URL(会計履歴のモーダルなど) */ redirectTo?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [next, setNext] = useState<VoidNextStatus>("in_service");
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    // 会計履歴のモーダルの Esc より先に受け取る
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open]);

  return (
    <>
      <button
        type="button"
        className="btn-ghost h-7 px-2.5 text-danger sm:h-6"
        onClick={() => {
          // 開くたびに既定(施術中に戻す)から
          setReason("");
          setNext("in_service");
          setOpen(true);
        }}
      >
        会計を削除
      </button>
      {open &&
        createPortal(
          <div
            className="animate-fade fixed inset-0 z-[60] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
            onClick={() => setOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="会計を削除"
              className="animate-pop w-full rounded-t-2xl border border-line-strong bg-popover shadow-overlay sm:max-w-md sm:rounded-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex h-12 items-center gap-2 border-b border-line-strong px-4">
                <h2 className="flex-1 text-[15px] font-medium">会計を削除</h2>
                <button
                  type="button"
                  className="btn-icon-ghost"
                  onClick={() => setOpen(false)}
                  aria-label="閉じる"
                >
                  <XIcon />
                </button>
              </div>
              <div className="space-y-4 p-4">
                <label className="block">
                  <span className="label">削除の理由（履歴に残ります）</span>
                  <input
                    className="field"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="例: 金額の打ち間違い"
                    maxLength={200}
                    aria-label="削除の理由"
                    autoFocus
                  />
                </label>
                <fieldset>
                  <legend className="label">削除したあとの予約</legend>
                  <div
                    className="space-y-1.5"
                    role="radiogroup"
                    aria-label="削除したあとの予約"
                  >
                    {VOID_NEXT_STATUSES.map((s) => (
                      <label
                        key={s}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 transition-colors ${next === s ? "border-primary bg-accent-soft" : "border-border hover:bg-hover"}`}
                      >
                        <input
                          type="radio"
                          name="nextStatus"
                          value={s}
                          checked={next === s}
                          onChange={() => setNext(s)}
                          className="mt-1"
                        />
                        <span>
                          <span className="block text-[14px]">
                            予約を{VOID_NEXT_LABELS[s]}
                          </span>
                          <span className="block text-[12px] text-subtle">
                            {HINTS[s]}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <p className="text-[12px] text-subtle">
                  削除した会計の明細は「会計の履歴」に残ります。
                </p>
              </div>
              <div className="flex gap-2 border-t border-line-strong p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  className="btn-ghost flex-1 sm:flex-none"
                  onClick={() => setOpen(false)}
                >
                  やめる
                </button>
                <button
                  type="button"
                  className="btn-secondary flex-1 text-danger sm:ml-auto sm:flex-none sm:px-5"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const fd = new FormData();
                      fd.set("reason", reason);
                      fd.set("nextStatus", next);
                      await voidCheckout(reservationId, fd);
                      setOpen(false);
                      if (redirectTo)
                        router.replace(redirectTo, { scroll: false });
                    })
                  }
                >
                  {pending ? "削除中…" : "削除する"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
