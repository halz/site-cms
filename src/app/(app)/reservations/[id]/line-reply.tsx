"use client";

import { useActionState, useState } from "react";
import { CopyButton } from "@/components/copy-button";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import type { LineMessageKind } from "@/db/schema";
import { markLineReplied, pushLineReply, type LineReplyState } from "../actions";

export type LineReplyProps = {
  reservationId: number;
  customerName: string;
  lineName: string | null;
  draft: { id: number; kind: LineMessageKind; body: string } | null;
  chatUrl: string;
  botName: string | null;
  canPush: boolean; // トークン設定済み(通数を使う送信ができる)
  pushDefault: boolean; // 設定が「自動送信」
};

/**
 * 公式 LINE の「チャット」(通数制限なし)で返信するためのパネル。
 * 文面を作る → コピー → チャット画面を別タブで開く → 貼り付けて送信 → ここで「返信済み」を押す。
 * 特定のお客様のチャットを直接開く・下書きを入れる方法は LINE が公開していないので、オーナーが相手を選んで貼り付ける
 */
export function LineReplyPanel(p: LineReplyProps) {
  const [text, setText] = useState(p.draft?.body ?? "");
  const [markState, markAction] = useActionState<LineReplyState, FormData>(markLineReplied.bind(null, p.reservationId), null);
  const [pushState, pushAction] = useActionState<LineReplyState, FormData>(pushLineReply.bind(null, p.reservationId), null);
  const state = pushState ?? markState;
  const kind: LineMessageKind = p.draft?.kind ?? "custom";
  const hidden = (
    <>
      <input type="hidden" name="kind" value={kind} />
      {p.draft && <input type="hidden" name="draftId" value={p.draft.id} />}
      <input type="hidden" name="text" value={text} />
    </>
  );
  return (
    <div className="space-y-3">
      {p.draft && (
        <p className="banner-warning text-[13px]">
          {{ requested: "受付", confirmed: "予約確定", declined: "お断り", proposed: "日時提案", task: "連絡", custom: "メッセージ" }[p.draft.kind]}のお知らせが返信待ちです。
          下の文面をコピーして、公式アカウントのチャットで送ってください。
        </p>
      )}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={Math.min(12, Math.max(4, text.split("\n").length + 1))}
        maxLength={5000}
        className="field text-[14px] leading-relaxed"
        placeholder="お客様に送る文面"
        aria-label="LINE で送る文面"
      />
      <p className="text-[12px] leading-relaxed text-subtle">
        チャット一覧で <b className="text-soft">{p.lineName ?? p.customerName}</b>（LINE の表示名）または「予約番号 {p.reservationId}」を探して貼り付けてください。
        お客様が一度もトークを送っていない場合はチャットに出てきません。その場合はお客様に公式 LINE へ一言送ってもらうか、下の Push で送ります。
      </p>
      <FormError message={state?.error} />
      {state?.ok && <p className="text-[13px] text-success">{state.ok}</p>}
      <div className="flex flex-wrap items-center gap-1.5">
        <CopyButton text={text} className="btn-primary" />
        <a href={p.chatUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary">
          {p.botName ? `${p.botName} のチャットを開く` : "公式アカウントのチャットを開く"}
        </a>
        <form action={markAction}>
          {hidden}
          <SubmitButton className="btn-secondary">チャットで返信済みにする</SubmitButton>
        </form>
        {p.canPush && (
          <form action={pushAction} className="ml-auto">
            {hidden}
            <SubmitButton className={p.pushDefault ? "btn-primary" : "btn-ghost"}>Push で送る（通数を使う）</SubmitButton>
          </form>
        )}
      </div>
    </div>
  );
}
