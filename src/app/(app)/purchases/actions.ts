"use server";

import { put } from "@vercel/blob";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db/client";
import { inventoryItems, purchaseLines, purchaseSlips, stockMovements, suppliers } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { blobOptions, isBlobReady } from "@/lib/blob";
import { moveStock } from "@/lib/data/inventory";
import { matchItem, slipTotal } from "@/lib/domain/inventory";
import { isValidDate, jstDate } from "@/lib/domain/time";
import { isOcrEnabled, ocrErrorMessage, readSlipImage } from "@/lib/ocr";

const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
type MediaType = (typeof MEDIA_TYPES)[number];

export type SlipReadResult = {
  photoUrl: string | null;
  photoError?: string;
  ocrError?: string;
  draft?: {
    supplierId: number | null;
    supplierName: string | null;
    purchaseDate: string | null;
    slipNo: string | null;
    total: number | null;
    lines: { itemId: number | null; name: string; quantity: number; unitCost: number }[];
  };
};

async function savePhoto(file: File): Promise<{ url: string | null; error?: string }> {
  if (!isBlobReady()) return { url: null };
  const path = `slips/${jstDate()}.jpg`;
  try {
    // 伝票は非公開で保存し、/api/purchases/photo 経由(ログイン必須)で表示する
    const b = await put(path, file, { ...blobOptions(), access: "private", addRandomSuffix: true, contentType: file.type });
    return { url: b.url };
  } catch {
    try {
      const b = await put(path, file, { ...blobOptions(), access: "public", addRandomSuffix: true, contentType: file.type });
      return { url: b.url };
    } catch {
      return { url: null, error: "写真を保存できませんでした(読み取りは続行します)" };
    }
  }
}

/** 伝票写真を保存し、AI で読み取って下書きを返す */
export async function readSlip(fd: FormData): Promise<SlipReadResult> {
  await requireAuth();
  const file = fd.get("photo");
  if (!(file instanceof File) || file.size === 0) return { photoUrl: null, ocrError: "写真を選んでください" };
  if (!MEDIA_TYPES.includes(file.type as MediaType)) return { photoUrl: null, ocrError: "JPEG / PNG / WebP の画像を選んでください" };

  const [photo, ocr] = await Promise.all([
    savePhoto(file),
    (await isOcrEnabled())
      ? file
          .arrayBuffer()
          .then((buf) => readSlipImage({ base64: Buffer.from(buf).toString("base64"), mediaType: file.type as MediaType }))
          .then((data) => ({ data }), (e: unknown) => ({ error: ocrErrorMessage(e) }))
      : Promise.resolve({ error: "AI 読み取りの接続先が未設定です（設定 → AI 連携）。内容を手入力してください" }),
  ]);
  const result: SlipReadResult = { photoUrl: photo.url, photoError: photo.error };
  await audit("purchase.read", { targetType: "purchase", details: { photoSaved: Boolean(photo.url), ...("error" in ocr ? { ocrError: ocr.error } : { lines: ocr.data.lines.length, supplier: ocr.data.supplierName }) } });
  if ("error" in ocr) return { ...result, ocrError: ocr.error };

  const [sups, items] = await Promise.all([
    db.select({ id: suppliers.id, name: suppliers.name }).from(suppliers),
    db
      .select({ id: inventoryItems.id, name: inventoryItems.name, barcode: inventoryItems.barcode })
      .from(inventoryItems)
      .where(eq(inventoryItems.active, true)),
  ]);
  const o = ocr.data;
  const sup = o.supplierName ? matchItem(o.supplierName, sups) : null;
  return {
    ...result,
    draft: {
      supplierId: sup?.id ?? null,
      supplierName: o.supplierName,
      purchaseDate: o.purchaseDate && isValidDate(o.purchaseDate) ? o.purchaseDate : null,
      slipNo: o.slipNo,
      total: o.total,
      lines: o.lines.map((l) => {
        const jan = l.janCode?.replace(/\D/g, "");
        const item = (jan && items.find((i) => i.barcode === jan)) || matchItem(l.name, items);
        const quantity = l.quantity > 0 ? l.quantity : 1;
        const unitCost = l.unitCost ?? (l.amount != null ? Math.round(l.amount / quantity) : 0);
        return { itemId: item?.id ?? null, name: l.name, quantity, unitCost: Math.round(unitCost) };
      }),
    },
  };
}

const SlipInput = z.object({
  supplierId: z.number().int().positive().nullable(),
  purchaseDate: z.string().refine(isValidDate, "購入日を入力してください"),
  slipNo: z
    .string()
    .trim()
    .transform((v) => v || null),
  note: z
    .string()
    .trim()
    .transform((v) => v || null),
  photoUrl: z
    .string()
    .nullable()
    .refine((v) => !v || /^https:\/\/[a-z0-9.-]+\.blob\.vercel-storage\.com\//.test(v), "写真の URL が不正です"),
  source: z.enum(["manual", "ocr"]),
  total: z.number().int().min(0).nullable(),
  updateCost: z.boolean(),
  lines: z
    .array(
      z.object({
        itemId: z.number().int().positive().nullable(),
        name: z.string().trim().min(1, "品名が空の行があります"),
        quantity: z.number().refine((n) => n !== 0, "数量が0の行があります"),
        unitCost: z.number().int().min(0, "単価は0以上で入力してください"),
      }),
    )
    .min(1, "明細を1行以上入力してください"),
});
export type SlipPayload = z.input<typeof SlipInput>;

export async function savePurchase(payload: SlipPayload): Promise<{ error: string }> {
  await requireAuth();
  const parsed = SlipInput.safeParse(payload);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const lines = d.lines.map((l) => ({ ...l, amount: Math.round(l.quantity * l.unitCost) }));

  const slipId = await db.transaction(async (tx) => {
    const [slip] = await tx
      .insert(purchaseSlips)
      .values({
        supplierId: d.supplierId,
        purchaseDate: d.purchaseDate,
        slipNo: d.slipNo,
        note: d.note,
        photoUrl: d.photoUrl,
        source: d.source,
        total: d.total ?? slipTotal(lines),
      })
      .returning({ id: purchaseSlips.id });
    await tx.insert(purchaseLines).values(lines.map((l) => ({ ...l, slipId: slip.id })));
    for (const l of lines) {
      if (!l.itemId) continue;
      await moveStock(tx, { itemId: l.itemId, quantity: l.quantity, kind: "purchase", date: d.purchaseDate, refId: slip.id });
      const patch: Partial<typeof inventoryItems.$inferInsert> = {};
      if (d.updateCost && l.unitCost > 0) patch.cost = l.unitCost;
      if (d.supplierId) patch.supplierId = d.supplierId;
      if (Object.keys(patch).length) await tx.update(inventoryItems).set(patch).where(eq(inventoryItems.id, l.itemId));
    }
    return slip.id;
  });
  await audit("purchase.save", {
    targetType: "purchase",
    targetId: slipId,
    details: { purchaseDate: d.purchaseDate, supplierId: d.supplierId, slipNo: d.slipNo, source: d.source, total: d.total ?? slipTotal(lines), lines: lines.map((l) => ({ name: l.name, quantity: l.quantity, unitCost: l.unitCost })), updateCost: d.updateCost },
  });
  revalidatePath("/purchases", "layout");
  revalidatePath("/inventory", "layout");
  revalidatePath("/reports/inventory");
  redirect(`/purchases/${slipId}`);
}

/** 伝票を削除し、加算した在庫を戻す */
export async function deleteSlip(id: number) {
  await requireAuth();
  const slip = await db.query.purchaseSlips.findFirst({ where: eq(purchaseSlips.id, id), columns: { purchaseDate: true, slipNo: true, total: true, supplierId: true } });
  await db.transaction(async (tx) => {
    const moves = await tx
      .select()
      .from(stockMovements)
      .where(and(eq(stockMovements.kind, "purchase"), eq(stockMovements.refId, id)));
    for (const m of moves) {
      await moveStock(tx, { itemId: m.itemId, quantity: -m.quantity, kind: "adjust", date: jstDate(), refId: id, note: "仕入伝票の削除" });
    }
    await tx.delete(purchaseSlips).where(eq(purchaseSlips.id, id));
  });
  await audit("purchase.delete", { targetType: "purchase", targetId: id, details: { ...(slip ?? {}) } });
  revalidatePath("/purchases", "layout");
  revalidatePath("/inventory", "layout");
  revalidatePath("/reports/inventory");
  redirect("/purchases");
}
