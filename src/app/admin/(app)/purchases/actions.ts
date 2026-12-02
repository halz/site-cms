"use server";

import { put } from "@vercel/blob";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db/client";
import { inventoryItems, purchaseLines, purchaseSlips, stockMovements, suppliers } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { diffFields } from "@/lib/domain/audit";
import { blobOptions, isBlobReady } from "@/lib/blob";
import { moveStock } from "@/lib/data/inventory";
import { slipTotal } from "@/lib/domain/inventory";
import { toSlipDraft, type SlipDraft } from "@/lib/domain/slip-draft";
import { isValidDate, jstDate } from "@/lib/domain/time";
import { isOcrEnabled, ocrErrorMessage, readSlipImage } from "@/lib/ocr";

const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
type MediaType = (typeof MEDIA_TYPES)[number];

export type SlipReadResult = {
  photoUrl: string | null;
  photoError?: string;
  ocrError?: string;
  draft?: SlipDraft; // 読み取れなかった項目は null(画面で黄色の欄にする)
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
  return { ...result, draft: toSlipDraft(ocr.data, sups, items) };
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
  revalidatePath("/admin/purchases", "layout");
  revalidatePath("/admin/inventory", "layout");
  revalidatePath("/admin/reports/inventory");
  redirect(`/admin/purchases/${slipId}`);
}

/**
 * 保存済みの伝票を直す(読み取れなかった部分の手入力・打ち間違いの修正)。
 * この伝票で加算した在庫(仕入の動き)を取り消してから、修正後の明細で加算し直す。修正前の仕入の動きは残さない
 */
export async function updatePurchase(id: number, payload: SlipPayload): Promise<{ error: string }> {
  await requireAuth();
  const parsed = SlipInput.safeParse(payload);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const lines = d.lines.map((l) => ({ ...l, amount: Math.round(l.quantity * l.unitCost) }));
  const before = await db.query.purchaseSlips.findFirst({ where: eq(purchaseSlips.id, id), with: { lines: { orderBy: (l, { asc }) => [asc(l.id)] } } });
  if (!before) return { error: "伝票が見つかりません（削除された可能性があります）" };

  await db.transaction(async (tx) => {
    // 1. この伝票で入れた在庫を戻し、その記録を消す
    const moves = await tx
      .select()
      .from(stockMovements)
      .where(and(eq(stockMovements.kind, "purchase"), eq(stockMovements.refId, id)));
    for (const m of moves) {
      await tx
        .update(inventoryItems)
        .set({ stock: sql`round(${inventoryItems.stock} - ${m.quantity}, 4)` })
        .where(eq(inventoryItems.id, m.itemId));
    }
    await tx.delete(stockMovements).where(and(eq(stockMovements.kind, "purchase"), eq(stockMovements.refId, id)));
    // 2. 見出しと明細を書き換え、修正後の明細で在庫を加算し直す
    await tx
      .update(purchaseSlips)
      .set({ supplierId: d.supplierId, purchaseDate: d.purchaseDate, slipNo: d.slipNo, note: d.note, photoUrl: d.photoUrl, source: d.source, total: d.total ?? slipTotal(lines) })
      .where(eq(purchaseSlips.id, id));
    await tx.delete(purchaseLines).where(eq(purchaseLines.slipId, id));
    await tx.insert(purchaseLines).values(lines.map((l) => ({ ...l, slipId: id })));
    for (const l of lines) {
      if (!l.itemId) continue;
      await moveStock(tx, { itemId: l.itemId, quantity: l.quantity, kind: "purchase", date: d.purchaseDate, refId: id });
      const patch: Partial<typeof inventoryItems.$inferInsert> = {};
      if (d.updateCost && l.unitCost > 0) patch.cost = l.unitCost;
      if (d.supplierId) patch.supplierId = d.supplierId;
      if (Object.keys(patch).length) await tx.update(inventoryItems).set(patch).where(eq(inventoryItems.id, l.itemId));
    }
  });

  const head = (x: { supplierId: number | null; purchaseDate: string; slipNo: string | null; note: string | null; total: number; photoUrl: string | null }) => ({
    supplierId: x.supplierId,
    purchaseDate: x.purchaseDate,
    slipNo: x.slipNo,
    note: x.note,
    total: x.total,
    photo: Boolean(x.photoUrl),
  });
  const brief = (ls: { name: string; itemId: number | null; quantity: number; unitCost: number }[]) => ls.map((l) => ({ name: l.name, itemId: l.itemId, quantity: l.quantity, unitCost: l.unitCost }));
  await audit("purchase.update", {
    targetType: "purchase",
    targetId: id,
    details: {
      changes: diffFields(head(before), head({ ...d, total: d.total ?? slipTotal(lines) })),
      linesBefore: brief(before.lines),
      linesAfter: brief(lines),
      updateCost: d.updateCost,
    },
  });
  revalidatePath("/admin/purchases", "layout");
  revalidatePath("/admin/inventory", "layout");
  revalidatePath("/admin/reports/inventory");
  redirect(`/admin/purchases/${id}`);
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
  revalidatePath("/admin/purchases", "layout");
  revalidatePath("/admin/inventory", "layout");
  revalidatePath("/admin/reports/inventory");
  redirect("/admin/purchases");
}
