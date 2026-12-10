import { buildSitemapXml } from "@/lp/core/seo-files";
import { canonicalUrl } from "@/lp/core/seo-files";
import { seoFileContext } from "@/lp/server/seo";
import { listPublishedBriefs } from "@/lp/server/store";

// /sitemap.xml: 公開中のページだけ。lastmod は公開した日時。検索に載せない設定のときは 404
export const dynamic = "force-dynamic";

export async function GET() {
  const c = await seoFileContext();
  if (!c.serve) return new Response("not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const pages = await listPublishedBriefs();
  const body = buildSitemapXml(pages.map((p) => ({ loc: canonicalUrl(p, c.opts), lastmod: p.publishedAt })));
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=300", "X-Content-Type-Options": "nosniff" } });
}
