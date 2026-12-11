import { INDEX_NOW_KEY_RE } from "@/lp/core/seo-settings";
import { getLpSettings } from "@/lp/server/settings";

// /<キー>.txt(IndexNow の持ち主の確認)。いま設定にあるキーと同じときだけ、そのキーの文字を返す
export const dynamic = "force-dynamic";

export async function GET(_: Request, ctx: RouteContext<"/site-seo/key/[key]">) {
  const { key } = await ctx.params;
  const s = await getLpSettings();
  if (!INDEX_NOW_KEY_RE.test(key) || s.indexNowKey !== key) return new Response("not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(key, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=300", "X-Content-Type-Options": "nosniff" } });
}
