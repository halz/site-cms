import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { PlusIcon, UploadIcon } from "@/components/icons";
import { Toolbar } from "@/components/page-header";
import { Tag } from "@/components/ui";
import { listSuppliers } from "@/lib/data/inventory";
import { formatDateJa } from "@/lib/domain/time";

export const metadata: Metadata = { title: "仕入先" };

export default async function SuppliersPage() {
  await connection();
  const list = await listSuppliers();
  return (
    <div className="-mx-4 -my-5 flex min-h-full flex-col lg:-mx-6">
      <div className="px-4 pt-5 lg:px-6">
        <Toolbar
          action={
            <>
              <Link href="/admin/inventory/import?type=suppliers" className="btn-secondary">
                <UploadIcon className="size-3" />
                <span className="max-sm:hidden">CSV</span>インポート
              </Link>
              <Link href="/admin/suppliers/new" className="btn-primary">
                <PlusIcon className="size-3" />
                仕入先を追加
              </Link>
            </>
          }
        >
          <p className="text-[13px] text-subtle">ディーラー・通販サイト・ドラッグストアなど</p>
        </Toolbar>
      </div>
      <div className="flex-1 overflow-x-auto border-t border-border">
        <table className="w-full min-w-[760px] border-collapse text-[14px] leading-none">
          <thead>
            <tr className="border-b border-border text-left text-[12px] text-subtle">
              <th className="h-[38px] px-4 font-normal lg:px-6">仕入先</th>
              <th className="px-3 font-normal">担当者</th>
              <th className="px-3 font-normal">電話</th>
              <th className="px-3 font-normal">取引条件</th>
              <th className="px-3 text-right font-normal">品目</th>
              <th className="px-3 pr-4 font-normal lg:pr-6">最終仕入</th>
            </tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id} className={`border-b border-border transition-colors hover:bg-hover ${s.active ? "" : "opacity-50"}`}>
                <td className="h-[42px] px-4 whitespace-nowrap lg:px-6">
                  <Link href={`/admin/suppliers/${s.id}`} className="font-medium hover:underline">
                    {s.name}
                  </Link>
                  {!s.active && <Tag className="ml-2">取引停止</Tag>}
                </td>
                <td className="px-3 whitespace-nowrap text-soft">{s.contactName ?? "—"}</td>
                <td className="px-3 whitespace-nowrap tabular-nums">
                  {s.phone ? (
                    <a href={`tel:${s.phone}`} className="text-accent hover:underline">
                      {s.phone}
                    </a>
                  ) : (
                    <span className="text-subtle">—</span>
                  )}
                </td>
                <td className="max-w-[260px] truncate px-3 text-[13px] text-soft">{s.terms ?? "—"}</td>
                <td className="px-3 text-right tabular-nums">{s.itemCount}</td>
                <td className="px-3 pr-4 whitespace-nowrap tabular-nums lg:pr-6">{s.lastPurchase ? formatDateJa(s.lastPurchase) : <span className="text-subtle">—</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {list.length === 0 && <p className="py-14 text-center text-[13px] text-subtle">まだ仕入先が登録されていません</p>}
      </div>
    </div>
  );
}
