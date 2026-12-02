import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ChevronRight, ClipboardIcon } from "@/components/icons";
import { Empty, Toolbar } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { Section, Tag } from "@/components/ui";
import { listItems, listStocktakes } from "@/lib/data/inventory";
import { formatDateJa } from "@/lib/domain/time";
import { startStocktake } from "./actions";

export const metadata: Metadata = { title: "棚卸し" };

export default async function StocktakesPage() {
  await connection();
  const [list, items] = await Promise.all([listStocktakes(), listItems()]);
  const open = list.find((s) => s.status === "open");
  return (
    <div className="mx-auto max-w-3xl">
      <Toolbar>
        <p className="text-[13px] leading-relaxed text-subtle">
          バーコードをスキャンして数を入れるだけで棚卸しできます。確定すると、帳簿との差が在庫に反映されます。
        </p>
      </Toolbar>
      <div className="card mb-6 flex flex-wrap items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-icon shadow-raised">
          <ClipboardIcon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium">{open ? "作業中の棚卸しがあります" : "棚卸しを始める"}</p>
          <p className="mt-0.5 text-[12px] text-subtle">
            {open ? `${formatDateJa(open.date)} 開始 · ${open.counted} / ${items.length} 品目を記録済み` : `登録済み ${items.length} 品目`}
          </p>
        </div>
        <form action={startStocktake}>
          <SubmitButton className="btn-primary px-5" pendingText="準備中…">
            {open ? "続きから再開" : "棚卸しを開始"}
          </SubmitButton>
        </form>
      </div>
      <Section title="これまでの棚卸し">
        {list.filter((s) => s.status === "closed").length === 0 ? (
          <Empty>確定した棚卸しはまだありません</Empty>
        ) : (
          <ul className="list">
            {list
              .filter((s) => s.status === "closed")
              .map((s) => (
                <li key={s.id}>
                  <Link href={`/admin/stocktake/${s.id}`} className="flex h-11 items-center gap-3 px-4 text-[14px] hover:bg-hover">
                    <span className="w-24 tabular-nums">{formatDateJa(s.date)}</span>
                    <Tag tone="green">確定</Tag>
                    <span className="flex-1 text-right text-soft tabular-nums">{s.counted} 品目</span>
                    <ChevronRight className="size-3 text-subtle" />
                  </Link>
                </li>
              ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
