"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { voidCheckout } from "../../checkout/actions";

/** 会計の削除。理由を入れてから削除する(削除した明細は履歴に残る) */
export function VoidSaleButton({ reservationId, redirectTo }: { reservationId: number; /** 削除のあとに移る URL(会計履歴のモーダルなど) */ redirectTo?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  if (!open)
    return (
      <button type="button" className="btn-ghost h-7 px-2.5 text-danger sm:h-6" onClick={() => setOpen(true)}>
        会計を削除
      </button>
    );
  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      <input className="field h-8 min-w-0 flex-1 py-1 text-[13px]" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="削除の理由（履歴に残ります）" maxLength={200} aria-label="削除の理由" />
      <button
        type="button"
        className="btn-secondary h-8 text-danger"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const fd = new FormData();
            fd.set("reason", reason);
            await voidCheckout(reservationId, fd);
            if (redirectTo) router.replace(redirectTo, { scroll: false });
          })
        }
      >
        {pending ? "削除中…" : "削除する"}
      </button>
      <button type="button" className="btn-ghost h-8" onClick={() => setOpen(false)}>
        やめる
      </button>
    </div>
  );
}
