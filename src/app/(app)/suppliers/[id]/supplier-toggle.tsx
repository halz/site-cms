"use client";

import { useTransition } from "react";
import { toggleSupplier } from "../actions";

export function SupplierToggle({ id, active }: { id: number; active: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" className="btn-ghost -ml-3" disabled={pending} onClick={() => start(() => toggleSupplier(id, !active))}>
      {active ? "取引を停止する" : "取引を再開する"}
    </button>
  );
}
