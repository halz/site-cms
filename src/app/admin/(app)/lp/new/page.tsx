import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { lpHost } from "@/lp/host/server";
import { requireLpView } from "@/lp/server/guards";
import { lpUrlOptions } from "@/lp/server/origin";
import { getLpSettings } from "@/lp/server/settings";
import { listLpPages } from "@/lp/server/store";
import { availableSectionTypes } from "@/lp/core/doc";
import { getTemplate, industryFromBusinessKind, LP_PAGE_KINDS, LP_TEMPLATE_INDUSTRIES, LP_TEMPLATES, pageKindChips } from "@/lp/templates";
import { initialIndustry } from "./initial-industry";
import { PageKindPicker } from "./page-kind-picker";
import { TemplatePicker } from "./template-picker";

export const metadata: Metadata = { title: "ページを作成" };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/**
 * LP を作る入口。最初の 1 ページは、見本を選んで作る。ページがすでにあるとき(2 つ目以降)は、ページの種類を選ぶ形
 * (配色・書体をホームに揃えるため)。右上のリンク(?mode=template)から、見本の選択にも行ける
 */
export default async function LpNewPage({ searchParams }: PageProps<"/admin/lp/new">) {
  await connection();
  const access = await requireLpView();
  if (!access.edit) redirect("/admin/lp");
  const sp = await searchParams;
  const [pages, settings, urlOpts, data] = await Promise.all([listLpPages(), getLpSettings(), lpUrlOptions(), lpHost.data.load({ live: false })]);

  const ctx = {
    pageCount: pages.length,
    slugs: pages.map((p) => p.slug),
    homeTitle: pages.find((p) => p.isHome)?.title ?? null,
    canPublish: access.publish,
    businessKindEmpty: !settings.businessKind.trim(),
    urlOpts,
  };
  // 見本を指定している(?template= / ?industry=)ときも、見本の選択を出す
  const wantsTemplate = one(sp.mode) === "template" || Boolean(one(sp.template)) || Boolean(one(sp.industry));
  if (pages.length > 0 && !wantsTemplate) {
    const allowed = availableSectionTypes((await lpHost.features()).sources);
    return <PageKindPicker kinds={LP_PAGE_KINDS.map((k) => ({ id: k.id, label: k.label, summary: k.summary, slug: k.slug, chips: pageKindChips(k, allowed) }))} ctx={ctx} />;
  }

  const fromKind = industryFromBusinessKind(settings.businessKind);
  const wanted = one(sp.industry);
  const templateParam = one(sp.template);
  const template = getTemplate(templateParam);
  // 初期の業種: ?industry=all → すべて / URL の見本の業種 / ?industry= / サイトの業種。合わなければ「すべて」(決め方は ./initial-industry.ts)
  const industry = initialIndustry({ industryParam: wanted, templateIndustry: template?.industry ?? null, siteIndustry: fromKind, knownIndustries: LP_TEMPLATE_INDUSTRIES.map((i) => i.id) });

  return (
    <TemplatePicker
      templates={LP_TEMPLATES}
      data={data}
      initialIndustry={industry}
      initialTemplate={template?.id ?? null}
      priorityIndustry={fromKind}
      notice={Boolean(templateParam) && !template}
      ctx={ctx}
      pageKindsHref={pages.length > 0 ? "/admin/lp/new" : null}
    />
  );
}
