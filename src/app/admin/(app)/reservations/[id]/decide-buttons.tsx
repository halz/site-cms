"use client";

import { useState } from "react";
import { SubmitButton } from "@/components/submit-button";

/**
 * 承認・お断りのボタン。「チャットで手動返信」のときは、押した瞬間に(ユーザー操作の中で)
 * お知らせの文面をクリップボードにコピーし、公式アカウントのチャットを別タブで開いてから、サーバーで状態を変える。
 * ブラウザの制約でコピーとタブを開く処理はクリックの中でしか動かないため、ここで行う
 */
export function DecideButtons(p: {
  approve: (fd: FormData) => Promise<void>;
  decline: (fd: FormData) => Promise<void>;
  approveLabel: string;
  showDecline: boolean;
  chat: { url: string; confirmedText: string; declinedTemplate: string } | null; // null = Push で自動送信 / LINE 未連携
  children?: React.ReactNode; // 承認とお断りの間に置くもの(日時提案)
}) {
  const [reason, setReason] = useState("");

  const copyAndOpen = (text: string) => {
    if (!p.chat) return;
    // 先にタブを開く(ポップアップ扱いされないよう同期で)。その後コピー。失敗しても状態変更は続ける
    window.open(p.chat.url, "_blank", "noopener");
    navigator.clipboard?.writeText(text).catch(() => {});
  };
  const declinedText = (p.chat?.declinedTemplate ?? "").replace(/\{reason\}/g, reason.trim()).replace(/\n{3,}/g, "\n\n");

  return (
    <div className="flex flex-wrap items-start gap-1.5">
      <form action={p.approve} onSubmit={() => copyAndOpen(p.chat?.confirmedText ?? "")}>
        <SubmitButton className="btn-primary" pendingText="確定中…">
          {p.approveLabel}
        </SubmitButton>
      </form>
      {p.children}
      {p.showDecline && (
        <details className="group">
          <summary className="btn-secondary list-none">お断りする</summary>
          <form action={p.decline} onSubmit={() => copyAndOpen(declinedText)} className="mt-2 flex w-full max-w-md flex-col gap-2">
            <textarea
              name="reason"
              rows={2}
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="field"
              placeholder="お客様に表示する理由（任意）例: 申し訳ありません、この時間は埋まってしまいました"
            />
            <SubmitButton className="btn-danger self-start" pendingText="確定中…">
              お断りを確定
            </SubmitButton>
          </form>
        </details>
      )}
      {p.chat && (
        <p className="w-full text-[12px] leading-relaxed text-subtle">
          ボタンを押すと、お知らせの文面をコピーして公式 LINE のチャットを別タブで開きます。お客様のトークを選んで貼り付け、送信してください。
        </p>
      )}
    </div>
  );
}
