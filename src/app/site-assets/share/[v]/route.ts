import { getShareImage } from "@/lp/server/share-image";

// サイトの設定「シェアしたときの画像」。差し替えるたびに URL(ID)が変わるので長くキャッシュさせる。proxy の認証対象外(/site-assets/)
export async function GET(_: Request, ctx: RouteContext<"/site-assets/share/[v]">) {
  const { v } = await ctx.params;
  const img = /^[A-Za-z0-9]{8,40}$/.test(v) ? await getShareImage(v) : null;
  if (!img) return new Response("not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.contentType,
      "Content-Length": String(img.data.length),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
