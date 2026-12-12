import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader, Tag } from "@/lp/host/ui";
import { lpHost } from "@/lp/host/server";
import { requireLpView } from "@/lp/server/guards";
import { getLpPage } from "@/lp/server/store";
import { needsFix } from "@/lp/core/needs";
import { firstGallery, galleryPhotos, parseSetupStep, shopFieldsShown } from "@/lp/core/setup";
import { FinishForm } from "../finish-form";
import { FixSections } from "../fix-sections";
import { SetupMaterials } from "../materials";
import { ShopInfoTable } from "../shop-table";
import { SetupStepper } from "../stepper";

export const metadata: Metadata = { title: "かんたん開設" };

/**
 * かんたん開設 手順 2「材料を集める」(?step=2)・手順 3「下書きを確かめる」(?step=3)。
 * ページが無ければ 404。かんたん開設の目印が無いページ(終わったページ・手で作ったページ)は、編集画面へ移す。step が 2・3 以外なら 2
 */
export default async function SetupStepPage({ params, searchParams }: PageProps<"/admin/lp/setup/[id]">) {
  await connection();
  const access = await requireLpView();
  if (!access.edit) redirect("/admin/lp");
  const { id: rawId } = await params;
  const id = Number(rawId);
  const page = Number.isInteger(id) && id > 0 ? await getLpPage(id) : null;
  if (!page) notFound();
  if (!page.setup) redirect(`/admin/lp-editor/${page.id}`);
  const step = parseSetupStep((await searchParams).step);
  const data = await lpHost.data.load({ live: false });
  const shown = shopFieldsShown(page.draft);
  const photos = galleryPhotos(page.draft);
  const hasGallery = firstGallery(page.draft) !== null;
  const backTo1 = `/admin/lp/setup?page=${page.id}`;

  if (step === 2) {
    const ai = await lpHost.ai.status();
    return (
      <div className="mx-auto max-w-[860px]">
        <PageHeader title="かんたん開設" back={backTo1} />
        <SetupStepper current={2} />
        <h2 className="mb-1 text-[16px] font-semibold">材料を集める</h2>
        <p className="mb-4 text-[14px] leading-relaxed text-soft" data-testid="setup-ai-note">
          {ai.ready ? "" : "AI は使えない設定です(設定 → AI 連携)。"}見本の文に、店舗情報を入れて下書きを作ります。
        </p>
        <SetupMaterials pageId={page.id} initialBase={page.updatedAt} initialPhotos={photos} hasGallery={hasGallery} backHref={backTo1} nextHref={`/admin/lp/setup/${page.id}?step=3`}>
          <ShopInfoTable shop={data.shop} shown={shown} />
        </SetupMaterials>
      </div>
    );
  }

  const fix = needsFix(page.draft);
  const { name, address, phone } = data.shop;
  const showGbp = access.publish && [name, address, phone].some((v) => v.trim());
  return (
    <div className="mx-auto max-w-[860px]">
      <PageHeader title="かんたん開設" back={`/admin/lp/setup/${page.id}?step=2`} />
      <SetupStepper current={3} />
      <h2 className="mb-1 text-[16px] font-semibold">下書きを確かめる</h2>
      <p className="mb-3 text-[14px] leading-relaxed text-soft">下書きができました。まだ公開されていません。直す所を、上から順に確かめましょう。直すのは、次の編集画面です。</p>
      <div className="mb-4 flex flex-wrap items-center gap-2" data-testid="fix-tags">
        {fix.sample.length > 0 && <Tag tone="blue">見本の文のまま {fix.sample.length}</Tag>}
        {fix.empty.length > 0 && (
          <Tag tone="amber">
            <span aria-hidden>! </span>未入力 {fix.empty.length}
          </Tag>
        )}
        {hasGallery && <span className="text-[13px] text-soft">追加した写真 {photos.length} 枚</span>}
      </div>
      <p className="mb-4 text-[13px] leading-relaxed text-soft">
        「見本の文」は、見本にもとから入っている文章です。お店の内容に書き換えてから公開します。「! ここを入れてください」は、まだ空のところです。
      </p>
      <FinishForm pageId={page.id} base={page.updatedAt} showGbp={showGbp} backHref={`/admin/lp/setup/${page.id}?step=2`}>
        <div className="space-y-4">
          <ShopInfoTable shop={data.shop} shown={shown} />
          <FixSections doc={page.draft} />
        </div>
      </FinishForm>
    </div>
  );
}
