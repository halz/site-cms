import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { MonthNav } from "@/components/date-nav";
import { AlertIcon, BoxIcon, DownloadIcon, ReceiptIcon, YenIcon } from "@/components/icons";
import { Empty, Toolbar } from "@/components/page-header";
import { Section, SegmentBar, Stat } from "@/components/ui";
import { getLatestClosedStocktake, getMenuMaterialMap, getPurchaseLines, listItemOptions, listItems } from "@/lib/data/inventory";
import { getAllMenus } from "@/lib/data/menus";
import { ITEM_KIND_LABELS, isLowStock, margin, menuCost, qty, stocktakeVariance, stockValue } from "@/lib/domain/inventory";
import { yen } from "@/lib/domain/report";
import { formatDateJa, jstDate, monthRange, shiftMonth } from "@/lib/domain/time";

export const metadata: Metadata = { title: "在庫レポート" };

function groupSum<T>(rows: T[], key: (r: T) => string, value: (r: T) => number) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + value(r));
  return [...m].sort((a, b) => b[1] - a[1]);
}

export default async function InventoryReportPage({ searchParams }: PageProps<"/admin/reports/inventory">) {
  await connection();
  const sp = await searchParams;
  const current = jstDate().slice(0, 7);
  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : current;
  const { from, to } = monthRange(month);
  const sixFrom = monthRange(shiftMonth(month, -5)).from;

  const [items, lines6, stocktake, menus, materials, options] = await Promise.all([
    listItems(),
    getPurchaseLines(sixFrom, to),
    getLatestClosedStocktake(),
    getAllMenus(),
    getMenuMaterialMap(),
    listItemOptions(),
  ]);
  const lines = lines6.filter((l) => l.date >= from);

  const totalValue = items.reduce((a, i) => a + stockValue(i), 0);
  const low = items.filter(isLowStock);
  const monthTotal = lines.reduce((a, l) => a + l.amount, 0);
  const byKind = groupSum(items, (i) => ITEM_KIND_LABELS[i.kind], stockValue);
  const byCategory = groupSum(items, (i) => i.categoryName ?? "未分類", stockValue);
  const bySupplier = groupSum(lines, (l) => l.supplierName ?? "仕入先なし", (l) => l.amount);
  const months = Array.from({ length: 6 }, (_, k) => shiftMonth(month, k - 5));
  const perMonth = months.map((m) => ({ m, total: lines6.filter((l) => l.date.startsWith(m)).reduce((a, l) => a + l.amount, 0) }));
  const maxMonth = Math.max(1, ...perMonth.map((p) => p.total));
  const reorder = groupSum(low, (i) => i.supplierName ?? "仕入先未設定", () => 1).map(([name]) => ({
    name,
    items: low.filter((i) => (i.supplierName ?? "仕入先未設定") === name),
  }));
  const optById = new Map(options.map((o) => [o.id, o]));
  const menuCosts = menus
    .filter((m) => m.active)
    .map((m) => {
      const ls = (materials.get(m.id) ?? []).flatMap((l) => {
        const item = optById.get(l.itemId);
        return item ? [{ item, amount: l.amount }] : [];
      });
      const cost = menuCost(ls);
      return { ...m, cost, configured: ls.length > 0, ...margin(m.price, cost) };
    });
  const variance = stocktake ? stocktakeVariance(stocktake.counts.map((c) => ({ expected: c.expected, counted: c.counted, cost: c.item.cost }))) : null;

  return (
    <div className="space-y-6">
      <Toolbar
        action={
          <>
            <a href="/api/export/inventory?type=items" className="btn-secondary">
              <DownloadIcon className="size-3" />
              在庫一覧 CSV
            </a>
            <a href={`/api/export/inventory?type=purchases&from=${from}&to=${to}`} className="btn-secondary">
              <DownloadIcon className="size-3" />
              仕入明細 CSV
            </a>
          </>
        }
      >
        <MonthNav month={month} current={current} basePath="/admin/reports/inventory" />
      </Toolbar>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Stat label="在庫金額(現在)" icon={<YenIcon className="size-3" />} value={yen(totalValue)} accent />
        <Stat label="在庫品目" icon={<BoxIcon className="size-3" />} value={`${items.length}品目`} />
        <Stat label="発注点以下" icon={<AlertIcon className="size-3" />} value={`${low.length}品目`} />
        <Stat label={`${Number(month.slice(5))}月の仕入額`} icon={<ReceiptIcon className="size-3" />} value={yen(monthTotal)} />
      </div>

      <Section title="発注リスト(発注点以下)" className="scroll-mt-4" action={<span id="reorder" />}>
        {reorder.length === 0 ? (
          <Empty>発注が必要な品目はありません</Empty>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {reorder.map((g) => (
              <div key={g.name} className="list">
                <p className="bg-hover px-4 py-2 text-[12px] font-medium text-soft">{g.name}</p>
                {g.items.map((i) => (
                  <Link key={i.id} href={`/admin/inventory/${i.id}`} className="flex items-center gap-3 px-4 py-2.5 text-[13px] hover:bg-hover">
                    <span className="min-w-0 flex-1 truncate">{i.name}</span>
                    <span className="text-danger tabular-nums">
                      {qty(i.stock)}
                      <span className="text-subtle"> / {qty(i.reorderPoint)}</span> {i.unit}
                    </span>
                  </Link>
                ))}
              </div>
            ))}
          </div>
        )}
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="仕入額の推移(6か月)">
          <ul className="list">
            {perMonth.map((p) => (
              <li key={p.m}>
                <Link href={`/admin/reports/inventory?month=${p.m}`} className="flex items-center gap-3 px-4 py-2.5 text-[13px] hover:bg-hover">
                  <span className={`w-16 shrink-0 tabular-nums ${p.m === month ? "font-medium" : "text-soft"}`}>
                    {p.m.slice(0, 4)}/{Number(p.m.slice(5))}
                  </span>
                  <SegmentBar value={p.total / maxMonth} className="min-w-0 flex-1" />
                  <span className="w-20 text-right tabular-nums">{yen(p.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
        <Section title={`仕入先別(${Number(month.slice(5))}月)`}>
          <Bars rows={bySupplier} total={monthTotal} />
        </Section>
        <Section title="種別ごとの在庫金額">
          <Bars rows={byKind} total={totalValue} />
        </Section>
        <Section title="カテゴリごとの在庫金額">
          <Bars rows={byCategory} total={totalValue} />
        </Section>
      </div>

      <Section title="メニュー原価" action={<Link href="/admin/settings/menus" className="text-[12px] text-accent hover:underline">材料を設定</Link>}>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[520px] text-[13px]">
            <thead>
              <tr className="border-b border-border text-left text-[12px] text-subtle">
                <th className="h-9 px-4 font-normal">メニュー</th>
                <th className="px-3 text-right font-normal">料金</th>
                <th className="px-3 text-right font-normal">材料原価</th>
                <th className="px-3 text-right font-normal">粗利</th>
                <th className="px-4 text-right font-normal">原価率</th>
              </tr>
            </thead>
            <tbody>
              {menuCosts.map((m) => (
                <tr key={m.id} className="border-b border-border last:border-0">
                  <td className="h-10 px-4">{m.name}</td>
                  <td className="px-3 text-right tabular-nums">{yen(m.price)}</td>
                  <td className="px-3 text-right tabular-nums">{m.configured ? yen(m.cost) : <span className="text-subtle">未設定</span>}</td>
                  <td className="px-3 text-right tabular-nums">{m.configured ? yen(m.profit) : "—"}</td>
                  <td className="px-4 text-right tabular-nums">{m.configured && m.costRate != null ? `${m.costRate}%` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section
        title="直近の棚卸し"
        action={
          stocktake && (
            <Link href={`/admin/stocktake/${stocktake.id}`} className="text-[12px] text-accent hover:underline">
              詳細
            </Link>
          )
        }
      >
        {stocktake && variance ? (
          <div className="grid grid-cols-3 gap-2">
            <Stat label="実施日" value={formatDateJa(stocktake.date)} />
            <Stat label="差異あり" value={`${variance.diffItems} / ${variance.counted}品目`} />
            <Stat label="差異金額" value={yen(variance.diffValue)} />
          </div>
        ) : (
          <Empty>
            まだ棚卸しをしていません。
            <Link href="/admin/stocktake" className="text-accent hover:underline">
              棚卸しを始める
            </Link>
          </Empty>
        )}
      </Section>
    </div>
  );
}

function Bars({ rows, total }: { rows: [string, number][]; total: number }) {
  if (rows.length === 0) return <Empty>データがありません</Empty>;
  return (
    <ul className="list">
      {rows.map(([name, v]) => (
        <li key={name} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
          <span className="w-28 shrink-0 truncate sm:w-36">{name}</span>
          <SegmentBar value={total ? v / total : 0} className="min-w-0 flex-1" />
          <span className="w-20 text-right tabular-nums">{yen(v)}</span>
        </li>
      ))}
    </ul>
  );
}
