import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db/client";
import { reservationPhotos } from "@/db/schema";
import { photoResponse } from "@/lib/data/reservation-photos";
import { getMember } from "@/lib/member";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";
import { apiGuard } from "@/lib/api-guard";

// 予約の参考画像: 写真を送ったお客様本人か、オーナー(管理者ログイン)にだけ返す。proxy の認証対象外なのでここで判定する
export async function GET(_: Request, ctx: RouteContext<"/api/book/photos/[id]">) {
  const off = await apiGuard("book"); // 設定 → API でオフなら 404
  if (off) return off;
  const { id } = await ctx.params;
  const photo = await db.query.reservationPhotos.findFirst({ where: eq(reservationPhotos.id, Number(id)) });
  if (!photo) return new Response("not found", { status: 404 });
  const [member, store] = await Promise.all([getMember(), cookies()]);
  const owner = await verifySessionToken(store.get(SESSION_COOKIE)?.value);
  if (!owner && member?.id !== photo.customerId) return new Response("not found", { status: 404 });
  return photoResponse(photo.url, photo.contentType);
}
