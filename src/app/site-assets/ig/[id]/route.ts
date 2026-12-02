import { lpHost } from "@/lp/host/server";

// Instagram から取り込んだ投稿の写真(お店が Instagram で公開している写真)。LP の Instagram の欄とギャラリーで使う。
// 内容は変わらないので長くキャッシュさせる。proxy の認証対象外(独自ドメインの LP からも読むため)
export async function GET(_: Request, ctx: RouteContext<"/site-assets/ig/[id]">) {
  const { id } = await ctx.params;
  const img = /^\d{1,40}$/.test(id) ? await lpHost.data.image("instagram", id) : null;
  if (!img) return new Response("not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
