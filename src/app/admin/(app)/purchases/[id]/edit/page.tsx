import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { getSlip, listCategories, listItemOptions, listSuppliers } from "@/lib/data/inventory";
import { jstDate } from "@/lib/domain/time";
import { isOcrEnabled } from "@/lib/ocr";
import { SlipForm } from "../../slip-form";

export const metadata: Metadata = { title: "仕入伝票を修正" };
// 写真を撮り直して読み取り直すこともできる(数十秒かかることがある)
export const maxDuration = 120;

/** 保存済みの仕入伝票を直す(読み取れなかった部分の手入力・打ち間違い)。在庫は差の分だけ直る */
export default async function EditPurchasePage({ params }: PageProps<"/admin/purchases/[id]/edit">) {
  await connection();
  const { id } = await params;
  const slip = await getSlip(Number(id));
  if (!slip) redirect("/admin/purchases");
  const [suppliers, items, categories] = await Promise.all([listSuppliers(), listItemOptions(), listCategories()]);
  // 停止中の仕入先・品目でも、この伝票で使っているものは選べるように残す
  const sups = suppliers.filter((s) => s.active || s.id === slip.supplierId);
  const itemOpts = items.map((i) => ({ id: i.id, name: i.name, barcode: i.barcode, unit: i.unit, cost: i.cost }));
  for (const l of slip.lines)
    if (l.item && !itemOpts.some((i) => i.id === l.item!.id)) itemOpts.push({ id: l.item.id, name: l.item.name, barcode: null, unit: l.item.unit, cost: l.unitCost });

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="仕入伝票を修正" back={`/admin/purchases/${slip.id}`} />
      <p className="mb-4 text-[13px] leading-relaxed text-soft">
        読み取れなかった部分や打ち間違いを直せます。保存すると、この伝票で加えた在庫を修正後の明細で入れ直します（差の分だけ在庫が増減します）。修正の前後は監査ログに残ります。
      </p>
      <SlipForm
        suppliers={sups.map((s) => ({ id: s.id, name: s.name }))}
        items={itemOpts}
        categories={categories}
        ocrEnabled={await isOcrEnabled()}
        defaultSupplierId={slip.supplierId}
        today={jstDate()}
        initial={{
          slipId: slip.id,
          supplierId: slip.supplierId,
          purchaseDate: slip.purchaseDate,
          slipNo: slip.slipNo,
          note: slip.note,
          // 合計を明細から自動で出していたときは空にして、修正後の明細から計算し直す(送料・値引きなどで違う値なら残す)
          total: slip.total === slip.lines.reduce((a, l) => a + l.amount, 0) ? null : slip.total,
          photoUrl: slip.photoUrl,
          photoPreview: slip.photoUrl ? `/api/purchases/${slip.id}/photo` : null,
          source: slip.source === "ocr" ? "ocr" : "manual",
          lines: slip.lines.map((l) => ({ itemId: l.itemId, name: l.name, quantity: l.quantity, unitCost: l.unitCost })),
        }}
      />
    </div>
  );
}
