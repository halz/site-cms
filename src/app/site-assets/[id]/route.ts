import { getLpAsset } from "@/lp/server/store";

// LP の写真。ID は推測できない値で、内容は変わらない(差し替えると別の ID になる)ので、ブラウザと CDN に 1 年キャッシュさせる。
// proxy の認証対象外(独自ドメインの LP からも読むため)
export async function GET(_: Request, ctx: RouteContext<"/site-assets/[id]">) {
  const { id } = await ctx.params;
  const asset = await getLpAsset(id);
  if (!asset) return new Response("not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(asset.data), {
    headers: {
      "Content-Type": asset.contentType,
      "Content-Length": String(asset.size),
      "Cache-Control": "public, max-age=31536000, immutable",
      // 画像としてだけ扱わせる(中身を HTML などと推測させない)
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
