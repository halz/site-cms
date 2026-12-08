"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { PageHeader } from "@/lp/host/ui";
import { FOCUS_RING } from "@/lp/editor/modal";
import type { LpPageKind } from "@/lp/templates";
import { CreateDialog, type CreateContext } from "./create-dialog";

export type PageKindCard = Pick<LpPageKind, "id" | "label" | "summary" | "slug"> & { chips: string[] };

/**
 * 2 つ目以降のページを作る入口(ページの種類を選ぶ)。見本から作るのとの違い: 配色・書体・ヘッダーは、ホームから写す。
 * 種類を選ぶと、名前と URL 名のダイアログ(見本と同じ。ホームにするチェックは出さない)。右上のリンクから、見本の選択へも行ける
 */
export function PageKindPicker({ kinds, ctx }: { kinds: PageKindCard[]; ctx: CreateContext }) {
  const [open, setOpen] = useState<string | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const current = kinds.find((k) => k.id === open) ?? null;
  return (
    <div className="mx-auto max-w-[1120px] @container">
      <PageHeader
        title="ページを作成"
        back="/admin/lp"
        action={
          <Link href="/admin/lp/new?mode=template" className={`inline-flex min-h-11 items-center text-[13px] text-soft underline hover:text-foreground ${FOCUS_RING}`}>
            新しい見本から作り直す
          </Link>
        }
      />
      <h3 className="mb-1 text-[14px] font-semibold">ページの種類</h3>
      <p className="mb-4 text-[14px] text-soft">どんなページを足しますか？配色・書体・ヘッダーは、ホームのページに揃えて作ります。文章はあとから全部書き換えられます。</p>
      <ul className="grid grid-cols-1 gap-3 @min-[600px]:grid-cols-2 @min-[600px]:gap-4" data-testid="page-kind-list">
        {kinds.map((k) => (
          <li key={k.id}>
            <button
              type="button"
              onClick={(e) => {
                trigger.current = e.currentTarget;
                setOpen(k.id);
              }}
              className={`flex h-full min-h-11 w-full flex-col gap-2 rounded-xl border border-border bg-card p-4 text-left hover:border-primary hover:bg-hover ${FOCUS_RING}`}
              data-page-kind={k.id}
            >
              <span className="text-[15px] font-semibold">{k.label}</span>
              <span className="text-[13px] text-soft">{k.summary}</span>
              <span className="mt-auto flex flex-wrap gap-1.5 pt-1">
                {k.chips.map((c, i) => (
                  <span key={`${c}-${i}`} className="rounded-full border border-border px-2 py-0.5 text-[11px] text-soft">
                    {c}
                  </span>
                ))}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {current && <CreateDialog template={null} pageKind={current} ctx={ctx} returnFocusRef={trigger} onBack={() => setOpen(null)} />}
    </div>
  );
}
