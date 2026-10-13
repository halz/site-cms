"use client";

import { useTransition } from "react";
import { answerProposal, cancelMyReservation } from "../actions";

export function CancelButton({ id, label }: { id: number; label: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btn-ghost text-danger"
      disabled={pending}
      onClick={() => confirm(`${label}しますか？`) && start(() => cancelMyReservation(id))}
    >
      {pending ? "処理中…" : label}
    </button>
  );
}

/** サロンからの日時提案に「この日時で予約する」「辞退する」 */
export function ProposalButtons({ id }: { id: number }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-2">
      <button type="button" className="btn-ghost text-danger" disabled={pending} onClick={() => confirm("提案を辞退しますか？（このご予約はキャンセルになります）") && start(() => answerProposal(id, false))}>
        辞退する
      </button>
      <button type="button" className="btn-primary" disabled={pending} onClick={() => start(() => answerProposal(id, true))}>
        {pending ? "処理中…" : "この日時で予約する"}
      </button>
    </div>
  );
}
