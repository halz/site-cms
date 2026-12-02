"use client";

import { useTransition } from "react";
import { TrashIcon } from "@/components/icons";
import { deleteSlip } from "../actions";

export function DeleteSlipButton({ id }: { id: number }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btn-danger"
      disabled={pending}
      onClick={() => confirm("この伝票を削除しますか？\n加算した在庫も元に戻します") && start(() => deleteSlip(id))}
    >
      <TrashIcon />
      削除
    </button>
  );
}
