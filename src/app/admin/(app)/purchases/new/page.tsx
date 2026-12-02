import type { Metadata } from "next";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { listCategories, listItemOptions, listSuppliers } from "@/lib/data/inventory";
import { jstDate } from "@/lib/domain/time";
import { isOcrEnabled } from "@/lib/ocr";
import { SlipForm } from "../slip-form";

export const metadata: Metadata = { title: "仕入伝票を登録" };
// 伝票写真の AI 読み取り(Server Action)は数十秒かかることがある
export const maxDuration = 120;

export default async function NewPurchasePage({ searchParams }: PageProps<"/admin/purchases/new">) {
  await connection();
  const { supplier } = await searchParams;
  const [suppliers, items, categories] = await Promise.all([listSuppliers(), listItemOptions(), listCategories()]);
  const active = suppliers.filter((s) => s.active);
  const defaultSupplierId = active.find((s) => String(s.id) === supplier)?.id ?? null;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="仕入伝票を登録" back="/admin/purchases" />
      <SlipForm
        suppliers={active.map((s) => ({ id: s.id, name: s.name }))}
        items={items.map((i) => ({ id: i.id, name: i.name, barcode: i.barcode, unit: i.unit, cost: i.cost }))}
        categories={categories}
        ocrEnabled={await isOcrEnabled()}
        defaultSupplierId={defaultSupplierId}
        today={jstDate()}
      />
    </div>
  );
}
