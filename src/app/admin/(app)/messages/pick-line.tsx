"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { sendCustomLine, type LineSendState } from "../customers/actions";

type Option = { id: number; name: string; kana: string | null; phone: string | null };

/** 連絡画面から、お客様を 1 人選んで公式 LINE を送る */
export function PickLine({ options, ready }: { options: Option[]; ready: boolean }) {
  const [customerId, setCustomerId] = useState<number>(options[0]?.id ?? 0);
  const [state, action] = useActionState<LineSendState, FormData>(
    (prev, fd) => sendCustomLine(Number(fd.get("customerId")), prev, fd),
    null,
  );
  if (!ready)
    return (
      <p className="text-[13px] text-subtle">
        公式アカウントのアクセストークンを
        <Link href="/admin/settings/line#messaging" className="text-accent hover:underline">
          設定
        </Link>
        すると、ここからお客様を選んで LINE を送れます。
      </p>
    );
  if (!options.length) return <p className="text-[13px] text-subtle">LINE 連携済みのお客様がまだいません（Web 予約で LINE ログインすると連携されます）</p>;
  const selected = options.find((o) => o.id === customerId);
  return (
    <form key={state?.ok ? "sent" : "edit"} action={action} className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <select name="customerId" className="field" value={customerId} onChange={(e) => setCustomerId(Number(e.target.value))} aria-label="お客様">
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
              {o.kana ? `（${o.kana}）` : ""}
              {o.phone ? ` ${o.phone}` : ""}
            </option>
          ))}
        </select>
        {selected && (
          <Link href={`/admin/customers/${selected.id}`} className="btn-ghost">
            カルテを見る
          </Link>
        )}
      </div>
      <textarea name="text" rows={3} maxLength={5000} className="field text-[14px]" placeholder="公式 LINE でお客様に送るメッセージ" required />
      <FormError message={state?.error} />
      <div className="flex items-center gap-2">
        {state?.ok && <span className="text-[13px] text-success">送信しました</span>}
        <SubmitButton className="btn-primary ml-auto px-5">LINE で送る</SubmitButton>
      </div>
    </form>
  );
}
