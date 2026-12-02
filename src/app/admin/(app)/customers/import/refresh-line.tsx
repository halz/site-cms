"use client";

import { useState, useTransition } from "react";
import { refreshLineProfiles, type RefreshLineState } from "../actions";

/** LINE 連携済みのお客様の表示名・アイコンを取り直す(書き出しで化けた名前の修正にも使う) */
export function RefreshLineProfiles() {
  const [result, setResult] = useState<RefreshLineState>(null);
  const [pending, start] = useTransition();
  return (
    <div className="card space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-medium">LINE の表示名・アイコンを取り直す</p>
          <p className="text-[12px] leading-relaxed text-subtle">
            LINE 連携済みのお客様の表示名とアイコンを LINE から最新にします。絵文字などで化けた名前（「?」になったもの）や、LINE 表示名のままの名前も正しい表示名に直します。お店で付けた名前は変えません。
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary shrink-0"
          disabled={pending}
          onClick={() => start(async () => setResult(await refreshLineProfiles()))}
        >
          {pending ? "取得中…" : "取り直す"}
        </button>
      </div>
      {result?.error && <p className="text-[13px] text-danger">{result.error}</p>}
      {result && !result.error && (
        <p className="text-[13px] text-soft">
          {result.total} 人を確認: 更新 <b className="text-foreground tabular-nums">{result.updated}</b> 人・名前を直した{" "}
          <b className="text-foreground tabular-nums">{result.renamed}</b> 人
          {result.failed ? <span className="text-warning">・取得できなかった {result.failed} 人（ブロック中・友だち削除など）</span> : null}
        </p>
      )}
    </div>
  );
}
