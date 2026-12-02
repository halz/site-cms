import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { getItem, listCategories, listSuppliers } from "@/lib/data/inventory";
import { ItemForm } from "../../item-form";

export const metadata: Metadata = { title: "品目を編集" };

export default async function EditItemPage({ params }: PageProps<"/admin/inventory/[id]/edit">) {
  const { id } = await params;
  const [item, categories, suppliers] = await Promise.all([getItem(Number(id)), listCategories(), listSuppliers()]);
  if (!item) notFound();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="品目を編集" back={`/admin/inventory/${item.id}`} />
      <ItemForm item={item} categories={categories} suppliers={suppliers.filter((s) => s.active || s.id === item.supplierId)} />
    </div>
  );
}
