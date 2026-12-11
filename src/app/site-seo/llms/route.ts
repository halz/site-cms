import { buildLlmsTxt, canonicalUrl } from "@/lp/core/seo-files";
import { siteNameOf } from "@/lp/core/seo-settings";
import { seoFileContext } from "@/lp/server/seo";
import { listPublishedBriefs } from "@/lp/server/store";
import { lpHost } from "@/lp/host/server";

// /llms.txt: AI 向けの案内。オンにしているときだけ(初期はオフ)。検索に載せない設定のときも 404
export const dynamic = "force-dynamic";

export async function GET() {
  const c = await seoFileContext();
  if (!c.serve || !c.settings.llmsTxt) return new Response("not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const [pages, data] = await Promise.all([listPublishedBriefs(), lpHost.data.load({ live: true })]);
  const body = buildLlmsTxt({
    name: siteNameOf(c.settings, data.shop.name),
    description: c.settings.siteDescription,
    address: data.shop.address,
    phone: data.shop.phone,
    pages: pages.map((p) => ({ title: p.title, url: canonicalUrl(p, c.opts) })),
  });
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=300", "X-Content-Type-Options": "nosniff" } });
}
