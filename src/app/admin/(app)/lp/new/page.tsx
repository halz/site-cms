import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { lpHost } from "@/lp/host/server";
import { requireLpView } from "@/lp/server/guards";
import { lpUrlOptions } from "@/lp/server/origin";
import { getLpSettings } from "@/lp/server/settings";
import { listLpPages } from "@/lp/server/store";
import { getTemplate, industryFromBusinessKind, LP_TEMPLATE_INDUSTRIES, LP_TEMPLATES } from "@/lp/templates";
import { TemplatePicker } from "./template-picker";

export const metadata: Metadata = { title: "ページを作成" };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/** 見本を選んでページを作る。LP を作る入口(ページの種類を選ぶ形は、複数ページの対応のときに足す) */
export default async function LpNewPage({ searchParams }: PageProps<"/admin/lp/new">) {
  await connection();
  const access = await requireLpView();
  if (!access.edit) redirect("/admin/lp");
  const sp = await searchParams;
  const [pages, settings, urlOpts, data] = await Promise.all([listLpPages(), getLpSettings(), lpUrlOptions(), lpHost.data.load({ live: false })]);

  const fromKind = industryFromBusinessKind(settings.businessKind);
  const wanted = one(sp.industry);
  const templateParam = one(sp.template);
  const template = getTemplate(templateParam);
  // 初期の業種: URL の見本の業種 → URL の ?industry= → サイトの業種。合わなければ「すべて」
  // (URL の見本が、選んでいる業種の外にあるときは、見本の業種を優先する。選んだ見本を見えなくしない)
  const urlIndustry = LP_TEMPLATE_INDUSTRIES.find((i) => i.id === wanted)?.id;
  const industry = template?.industry ?? urlIndustry ?? fromKind ?? "all";

  return (
    <TemplatePicker
      templates={LP_TEMPLATES}
      data={data}
      initialIndustry={industry}
      initialTemplate={template?.id ?? null}
      priorityIndustry={fromKind}
      notice={Boolean(templateParam) && !template}
      ctx={{
        pageCount: pages.length,
        slugs: pages.map((p) => p.slug),
        homeTitle: pages.find((p) => p.isHome)?.title ?? null,
        canPublish: access.publish,
        businessKindEmpty: !settings.businessKind.trim(),
        urlOpts,
      }}
    />
  );
}
