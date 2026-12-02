import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { MonthNav } from "@/components/date-nav";
import { CameraIcon, DownloadIcon } from "@/components/icons";
import { Toolbar } from "@/components/page-header";
import { Tag } from "@/components/ui";
import { listSlips } from "@/lib/data/inventory";
import { yen } from "@/lib/domain/report";
import { formatDateJa, jstDate, monthRange } from "@/lib/domain/time";

export const metadata: Metadata = { title: "仕入伝票" };

export default async function PurchasesPage({ searchParams }: PageProps<"/admin/purchases">) {
  await connection();
  const sp = await searchParams;
  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : jstDate().slice(0, 7);
  const { from, to } = monthRange(month);
  const slips = await listSlips(from, to);
  const total = slips.reduce((a, s) => a + s.total, 0);

  return (
    <div className="-mx-4 -my-5 flex min-h-full flex-col lg:-mx-6">
      <div className="px-4 pt-5 lg:px-6">
        <Toolbar
          action={
            <>
              <a href={`/api/export/inventory?type=purchases&from=${from}&to=${to}`} className="btn-secondary">
                <DownloadIcon className="size-3" />
                CSV
              </a>
              <Link href="/admin/purchases/new" className="btn-primary">
                <CameraIcon className="size-3.5" />
                伝票を登録
              </Link>
            </>
          }
        >
          <MonthNav month={month} current={jstDate().slice(0, 7)} basePath="/admin/purchases" />
        </Toolbar>
      </div>
      <div className="flex-1 overflow-x-auto border-t border-border">
        <table className="w-full min-w-[640px] border-collapse text-[14px] leading-none">
          <thead>
            <tr className="border-b border-border text-left text-[12px] text-subtle">
              <th className="h-[38px] px-4 font-normal lg:px-6">購入日</th>
              <th className="px-3 font-normal">仕入先</th>
              <th className="px-3 font-normal">伝票番号</th>
              <th className="px-3 text-right font-normal">明細</th>
              <th className="px-3 pr-4 text-right font-normal lg:pr-6">合計</th>
            </tr>
          </thead>
          <tbody>
            {slips.map((s) => (
              <tr key={s.id} className="border-b border-border transition-colors hover:bg-hover">
                <td className="h-[42px] px-4 whitespace-nowrap tabular-nums lg:px-6">
                  <Link href={`/admin/purchases/${s.id}`} className="font-medium hover:underline">
                    {formatDateJa(s.purchaseDate)}
                  </Link>
                  {s.source === "ocr" && (
                    <Tag tone="teal" className="ml-2">
                      AI
                    </Tag>
                  )}
                </td>
                <td className="px-3 whitespace-nowrap">{s.supplier?.name ?? <span className="text-subtle">—</span>}</td>
                <td className="px-3 whitespace-nowrap text-soft">{s.slipNo ?? "—"}</td>
                <td className="px-3 text-right text-soft tabular-nums">{s.lines.length}行</td>
                <td className="px-3 pr-4 text-right tabular-nums lg:pr-6">{yen(s.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {slips.length === 0 && <p className="py-14 text-center text-[13px] text-subtle">この月の仕入伝票はありません</p>}
      </div>
      <div className="grid grid-cols-2 gap-px border-t border-border p-px text-[12px]">
        <p className="p-3 outline-1 outline-border">
          <span className="font-medium tabular-nums">{slips.length}</span>
          <span className="text-subtle"> 件</span>
        </p>
        <p className="p-3 text-subtle outline-1 outline-border">
          仕入合計 <span className="text-foreground tabular-nums">{yen(total)}</span>
        </p>
      </div>
    </div>
  );
}
