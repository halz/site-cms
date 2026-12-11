import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { socialAccess } from "@/lib/social/access";
import { getLpSettings, LpFromBack, LpSearchRegistrationCard, LpSeoSettingsForm, resolveSchemaType } from "@/lp/public";

export const metadata: Metadata = { title: "検索と AI への表示" };

/**
 * 設定 → 検索と AI への表示。LP を開ける人は見られ、変えられるのは LP を公開できる人だけ(保存する側でも確かめる)
 */
export default async function SearchSettingsPage({ searchParams }: PageProps<"/admin/settings/search">) {
  await connection();
  const access = await socialAccess();
  if (!access.view) redirect("/admin/settings");
  const [s, sp] = await Promise.all([getLpSettings(), searchParams]);
  const ro = !access.manage;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="検索と AI への表示" back="/admin/settings" />
      <LpFromBack from={sp.from} />
      {ro && <p className="banner-warning text-[13px]">見るだけです。変更は、LP を公開できる人（オーナー、または設定 → 権限で許可されたスタッフ）ができます。</p>}
      <LpSeoSettingsForm
        canEdit={!ro}
        value={{
          schemaType: resolveSchemaType(s.schemaType, s.businessKind),
          siteName: s.siteName,
          siteDescription: s.siteDescription,
          shareImage: s.shareImage,
          indexable: s.indexable,
          aiSearch: s.aiSearch,
          aiTraining: s.aiTraining,
          googleVerification: s.googleVerification,
          bingVerification: s.bingVerification,
          indexNow: s.indexNow,
          llmsTxt: s.llmsTxt,
        }}
      />
      <LpSearchRegistrationCard />
    </div>
  );
}
