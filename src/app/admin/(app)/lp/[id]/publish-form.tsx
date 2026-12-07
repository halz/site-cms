"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { SubmitButton } from "@/lp/host/ui";
import { SamplePublishDialog, type SampleRow } from "@/lp/editor/sample-ui";

/**
 * 「公開する」「変更を公開」(詳細の画面)。サンプルの文章が残っているときは、公開の前に確認を出す(止めない)。
 * 確認して直す = 編集画面へ(編集できない人は、閉じるだけ)
 */
export function PublishForm({ action, label, total, rows, editHref }: { action: () => Promise<void>; label: string; total: number; rows: SampleRow[]; editHref: string | null }) {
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
            if (total > 0 && !confirmed.current) {
              e.preventDefault();
              setAsking(true);
            }
          }}
        >
          {label}
        </SubmitButton>
      </form>
      {asking && (
        <SamplePublishDialog
          total={total}
          rows={rows}
          onFix={() => {
            setAsking(false);
            if (editHref) router.push(editHref);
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
