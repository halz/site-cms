import type { Metadata } from "next";
import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { PageHeader } from "@/components/page-header";
import { db } from "@/db/client";
import { inventoryItems } from "@/db/schema";
import { listCategories } from "@/lib/data/inventory";
import { CategoryEditor } from "./category-editor";

export const metadata: Metadata = { title: "カテゴリ" };

export default async function CategoriesPage() {
  await connection();
  const [categories, counts] = await Promise.all([
    listCategories(),
    db
      .select({ categoryId: inventoryItems.categoryId, n: sql<number>`count(*)` })
      .from(inventoryItems)
      .groupBy(inventoryItems.categoryId),
  ]);
  const countMap = new Map(counts.map((c) => [c.categoryId, c.n]));
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="カテゴリ" back="/admin/inventory" />
      <p className="mb-3 text-[12px] leading-relaxed text-subtle">
        在庫品目を整理する分類です(例: カラー剤・パーマ剤・トリートメント・シャンプー・ペーパー類)。並び順は一覧・棚卸しの表示順になります。
      </p>
      <CategoryEditor categories={categories.map((c) => ({ ...c, count: countMap.get(c.id) ?? 0 }))} />
    </div>
  );
}
