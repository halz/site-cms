import "server-only";
import { del, get, put } from "@vercel/blob";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { reservationPhotos } from "@/db/schema";
import { photoProblem } from "@/lib/domain/reservation-photo";
import { jstDate } from "@/lib/domain/time";
import { blobOptions, isBlobReady } from "@/lib/blob";

export const isPhotoStorageReady = () => isBlobReady();
export const PHOTO_STORAGE_UNAVAILABLE = "写真の保存は現在使えません。お手数ですが LINE などでお送りください";

export async function listReservationPhotos(reservationId: number) {
  return db.select().from(reservationPhotos).where(eq(reservationPhotos.reservationId, reservationId)).orderBy(asc(reservationPhotos.id));
}

/** 参考画像を Blob に保存して予約に紐付ける。失敗の理由はお客様向けの文言で返す */
export async function saveReservationPhoto(reservationId: number, customerId: number, file: File): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isPhotoStorageReady()) return { ok: false, error: PHOTO_STORAGE_UNAVAILABLE };
  const count = (await listReservationPhotos(reservationId)).length;
  const problem = photoProblem(file, count);
  if (problem) return { ok: false, error: problem };
  const path = `reservations/${reservationId}/${jstDate()}.${file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg"}`;
  let url: string;
  try {
    // 非公開で保存し、/api/book/photos/[id] で本人とオーナーにだけ返す
    url = (await put(path, file, { ...blobOptions(), access: "private", addRandomSuffix: true, contentType: file.type })).url;
  } catch {
    try {
      url = (await put(path, file, { ...blobOptions(), access: "public", addRandomSuffix: true, contentType: file.type })).url;
    } catch {
      return { ok: false, error: "写真を保存できませんでした。時間をおいてもう一度お試しください" };
    }
  }
  await db.insert(reservationPhotos).values({ reservationId, customerId, url, contentType: file.type });
  return { ok: true };
}

export async function deleteReservationPhoto(id: number) {
  const [row] = await db.delete(reservationPhotos).where(eq(reservationPhotos.id, id)).returning();
  if (row) {
    try {
      await del(row.url, blobOptions());
    } catch (e) {
      console.error("写真の Blob 削除に失敗", row.url, e);
    }
  }
}

/** 画像本体を返す(公開 Blob ならリダイレクト) */
export async function photoResponse(url: string, contentType: string): Promise<Response> {
  if (url.includes(".public.blob.")) return Response.redirect(url, 302);
  const blob = await get(url, { ...blobOptions(), access: "private" });
  if (!blob) return new Response("not found", { status: 404 });
  return new Response(blob.stream, {
    headers: { "Content-Type": blob.blob.contentType ?? contentType, "Cache-Control": "private, max-age=3600" },
  });
}
