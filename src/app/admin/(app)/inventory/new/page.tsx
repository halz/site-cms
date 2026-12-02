import type { Metadata } from "next";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { listCategories, listSuppliers } from "@/lib/data/inventory";
import { ItemForm } from "../item-form";

export const metadata: Metadata = { title: "品目を追加" };

export default async function NewItemPage() {
  await connection();
  const [categories, suppliers] = await Promise.all([listCategories(), listSuppliers()]);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="品目を追加" back="/admin/inventory" />
      <ItemForm categories={categories} suppliers={suppliers.filter((s) => s.active)} />
    </div>
  );
}
