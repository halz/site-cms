import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon } from "@/components/icons";
import { Empty } from "@/components/page-header";
import { searchCustomers } from "@/lib/data/customers";
import { formatDateJa } from "@/lib/domain/time";

export const metadata: Metadata = { title: "顧客" };

export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  const { q } = await searchParams;
  const query = typeof q === "string" ? q : "";
  const list = await searchCustomers(query);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">顧客</h1>
        <Link href="/customers/new" className="btn-primary min-h-9 px-3">
          <PlusIcon className="size-4" />
          新規
        </Link>
      </div>
      <form>
        <input name="q" defaultValue={query} className="field" placeholder="名前・ふりがな・電話番号で検索" type="search" />
      </form>
      {list.length === 0 ? (
        <Empty>{query ? "該当するお客様がいません" : "まだ顧客が登録されていません"}</Empty>
      ) : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
          {list.map((c) => (
            <li key={c.id}>
              <Link href={`/customers/${c.id}`} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{c.name}</p>
                  <p className="truncate text-xs text-muted">
                    {c.kana}
                    {c.phone && ` ・ ${c.phone}`}
                  </p>
                </div>
                <div className="text-right text-xs text-muted">
                  <p>{c.visitCount}回</p>
                  <p>{c.lastVisitDate ? `最終 ${formatDateJa(c.lastVisitDate)}` : "来店前"}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
