import { buildRobotsTxt } from "@/lp/core/seo-files";
import { seoFileContext } from "@/lp/server/seo";

// /robots.txt(proxy がここへ振り向ける。src/lib/site-routes.ts)。検索に載せない設定のときは、すべて拒否する
export const dynamic = "force-dynamic";

export async function GET() {
  const c = await seoFileContext();
  const body = buildRobotsTxt({ indexable: c.serve, aiSearch: c.settings.aiSearch, aiTraining: c.settings.aiTraining, sitemapUrl: c.serve ? `${c.origin}/sitemap.xml` : null });
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=300", "X-Content-Type-Options": "nosniff" } });
}
