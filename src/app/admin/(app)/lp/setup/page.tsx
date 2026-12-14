import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/lp/host/ui";
import { lpHost } from "@/lp/host/server";
import { requireLpView } from "@/lp/server/guards";
import { getLpSettings } from "@/lp/server/settings";
import { getLpPage } from "@/lp/server/store";
import { availableSectionTypes } from "@/lp/core/doc";
import { firstGallery, galleryPhotos } from "@/lp/core/setup";
import { buildTemplateDoc, getTemplate, industryFromBusinessKind, LP_TEMPLATE_INDUSTRIES, LP_TEMPLATES } from "@/lp/templates";
import { initialIndustry } from "../new/initial-industry";
import { SetupPicker } from "./setup-picker";
import { SetupStepper } from "./stepper";

export const metadata: Metadata = { title: "かんたん開設" };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/**
 * かんたん開設 手順 1「種類と雰囲気」。編集できない人は一覧へ戻す。
 * ?page={id}(手順 2 から戻ったとき)は、目印つきのページだけ受け付ける: そのページの見本を選んだ状態で開く。それ以外の ID は、無いものとして扱う
 */
export default async function SetupStartPage({ searchParams }: PageProps<"/admin/lp/setup">) {
  await connection();
  const access = await requireLpView();
  if (!access.edit) redirect("/admin/lp");
  const sp = await searchParams;
  const settings = await getLpSettings();
  const data = await lpHost.data.load({ live: false });
  const ai = await lpHost.ai.status();
  const pageId = Number(one(sp.page));
  const existing = Number.isInteger(pageId) && pageId > 0 ? await getLpPage(pageId) : null;
  const page = existing?.setup ? existing : null;
  // AI を使う道のり(4 つの手順): AI が使える(設定済みで、今月の回数が残っている)か、このページに AI の下書きがあるとき
  const aiFlow = (ai.ready && ai.remaining !== 0) || Boolean(page?.setupAi);

  const allowed = availableSectionTypes((await lpHost.features()).sources);
  const galleryIds = LP_TEMPLATES.filter((t) => firstGallery(buildTemplateDoc(t, undefined, allowed))).map((t) => t.id);
  const fromKind = industryFromBusinessKind(settings.businessKind);
  const template = getTemplate(one(sp.template)) ?? getTemplate(page?.draft.sample?.template);
  const industry = initialIndustry({ industryParam: one(sp.industry), templateIndustry: template?.industry ?? null, siteIndustry: fromKind, knownIndustries: LP_TEMPLATE_INDUSTRIES.map((i) => i.id) });

  return (
    <div className="mx-auto max-w-[1120px]">
      <PageHeader title="かんたん開設" back="/admin/lp" />
      <SetupStepper current={1} ai={aiFlow} />
      <SetupPicker
        templates={LP_TEMPLATES}
        data={data}
        initialIndustry={industry}
        initialTemplate={template?.id ?? null}
        priorityIndustry={fromKind}
        galleryIds={galleryIds}
        page={page ? { id: page.id, updatedAt: page.updatedAt, template: page.draft.sample?.template ?? null, photos: galleryPhotos(page.draft).length } : null}
      />
    </div>
  );
}
