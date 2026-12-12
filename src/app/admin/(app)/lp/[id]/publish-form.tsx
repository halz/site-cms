"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { SubmitButton } from "@/lp/host/ui";
import type { FixRow } from "@/lp/core/needs";
import { needsPublishCheck, PublishCheckDialog, type PublishCheck } from "@/lp/editor/sample-ui";

/**
 * 「公開する」「変更を公開」(詳細の画面)。未入力か見本の文が残っているときは、公開の前に確認を出す(止めない。検索だけでは出さない)。
 * 先に直す = 編集画面を「未入力・見本の文」の一覧が出た状態で開く(編集できない人は、閉じるだけ)
 */
export function PublishForm({ action, label, check, rows, editHref }: { action: () => Promise<void>; label: string; check: PublishCheck; rows: FixRow[]; editHref: string | null }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const confirmed = useRef(false);
  const [asking, setAsking] = useState(false);
  return (
    <>
      <form ref={form} action={action}>
        <SubmitButton
          className="btn-primary"
          pendingText="公開中…"
          onClick={(e) => {
            if (needsPublishCheck(check) && !confirmed.current) {
              e.preventDefault();
              setAsking(true);
            }
          }}
        >
          {label}
        </SubmitButton>
      </form>
      {asking && (
        <PublishCheckDialog
          check={check}
          rows={rows}
          onClose={() => setAsking(false)}
          onFix={() => {
            setAsking(false);
            if (editHref) router.push(`${editHref}?list=1`);
          }}
          onPublish={() => {
            setAsking(false);
            confirmed.current = true;
            form.current?.requestSubmit();
          }}
        />
      )}
    </>
  );
}
