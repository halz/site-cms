import { get } from "@vercel/blob";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { purchaseSlips } from "@/db/schema";
import { blobOptions } from "@/lib/blob";
import { apiGuard } from "@/lib/api-guard";

// 伝票写真(非公開の Blob)をログイン中のオーナーにだけ返す。認証は proxy で実施済み
export async function GET(_: Request, ctx: RouteContext<"/api/purchases/[id]/photo">) {
  const off = await apiGuard("purchases"); // 設定 → API でオフなら 404
  if (off) return off;
  const { id } = await ctx.params;
  const slip = await db.query.purchaseSlips.findFirst({ where: eq(purchaseSlips.id, Number(id)), columns: { photoUrl: true } });
  if (!slip?.photoUrl) return new Response("not found", { status: 404 });
  if (slip.photoUrl.includes(".public.blob.")) return Response.redirect(slip.photoUrl, 302);
  const blob = await get(slip.photoUrl, { ...blobOptions(), access: "private" });
  if (!blob) return new Response("not found", { status: 404 });
  return new Response(blob.stream, {
    headers: {
      "Content-Type": blob.blob.contentType ?? "image/jpeg",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
