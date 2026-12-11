import { NextResponse, type NextRequest } from "next/server";
import { getPublicIcon } from "@/lp/server/site-icon";

// 公開ページのアイコン(設定で変えたサイトのアイコン)。ログイン不要(proxy は /site-assets/ を通す)で、管理画面のドメインでも独自ドメインでも 200。
// 返すのはアイコンの画像だけ(ほかの設定は返さない)。URL の版が今の版と一致するときだけ長く持たせる(古いページからの参照は毎回確かめる)。
// 設定していなければ、既定の /icon.svg へ(どのドメインでも開ける)
export async function GET(request: NextRequest, ctx: RouteContext<"/site-assets/icon/[v]">) {
  const { v } = await ctx.params;
  const icon = await getPublicIcon(v);
  if (!icon) return NextResponse.redirect(new URL("/icon.svg", request.url), { headers: { "Cache-Control": "no-cache" } });
  return new Response(new Uint8Array(icon.data), {
    headers: {
      "Content-Type": icon.contentType,
      "Cache-Control": icon.current ? "public, max-age=31536000, immutable" : "no-cache",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
