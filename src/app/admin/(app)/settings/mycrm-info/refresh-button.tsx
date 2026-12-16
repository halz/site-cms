"use client";

import { useState, useTransition } from "react";
import { refreshMycrmInfo, type InfoRefreshState } from "./actions";

/** 「今すぐ取り込む」。押している間は押せない(連打しても 1 回だけ。サーバー側にも間隔の下限がある) */
export function RefreshButton() {
  const [pending, start] = useTransition();
  const [state, setState] = useState<InfoRefreshState>(null);
  return (
    <div className="space-y-1.5">
      <button
        type="button"
        className="btn-secondary h-11! px-4!"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setState(null);
            setState(await refreshMycrmInfo());
          })
        }
      >
        {pending ? "取り込み中…" : "今すぐ取り込む"}
      </button>
      <div aria-live="polite">
        {state?.ok && (
          <p className="text-[13px] text-success" role="status">
            {state.ok}
          </p>
        )}
        {state?.error && (
          <p className="text-[13px] text-danger" role="alert">
            {state.error}
          </p>
        )}
      </div>
    </div>
  );
}
