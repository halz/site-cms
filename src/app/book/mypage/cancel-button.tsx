"use client";

import { useTransition } from "react";
import { cancelMyReservation } from "../actions";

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
