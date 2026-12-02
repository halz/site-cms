import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { Tag } from "@/components/ui";
import { getStocktake, listCategories, listItems, listSuppliers } from "@/lib/data/inventory";
import { formatDateJa } from "@/lib/domain/time";
import { StocktakeCounter } from "./counter";

export const metadata: Metadata = { title: "棚卸し" };

export default async function StocktakePage({ params }: PageProps<"/admin/stocktake/[id]">) {
  await connection();
  const { id } = await params;
  const [st, items, categories, suppliers] = await Promise.all([getStocktake(Number(id)), listItems(), listCategories(), listSuppliers()]);
  if (!st) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={`棚卸し ${formatDateJa(st.date)}`}
        back="/admin/stocktake"
        meta={st.status === "open" ? <Tag tone="amber">作業中</Tag> : <Tag tone="green">確定</Tag>}
      />
      <StocktakeCounter
        stocktakeId={st.id}
        closed={st.status === "closed"}
        items={items.map((i) => ({
          id: i.id,
          name: i.name,
          barcode: i.barcode,
          unit: i.unit,
          cost: i.cost,
          stock: i.stock,
          categoryName: i.categoryName,
        }))}
        initialCounts={st.counts.map((c) => ({
          itemId: c.itemId,
          name: c.item.name,
          unit: c.item.unit,
          cost: c.item.cost,
          expected: st.status === "closed" ? c.expected : c.item.stock,
          counted: c.counted,
        }))}
        categories={categories}
        suppliers={suppliers.filter((s) => s.active).map((s) => ({ id: s.id, name: s.name }))}
      />
    </div>
  );
}
