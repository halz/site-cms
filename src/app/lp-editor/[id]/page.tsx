import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getAiSettings, isAiFeatureReady } from "@/lib/ai/settings";
import { countLpAiThisMonth } from "@/lib/data/ai-usage";
import { getLpPage, loadLpData } from "@/lp/server/store";
import { AI_PROVIDER_LABELS, lpAiRemaining } from "@/lib/domain/ai";
import { lpPublicUrl } from "@/lp/core/routing";
import { requireLpView } from "@/lp/server/guards";
import { lpUrlOptions } from "@/lp/server/origin";
import { LpEditor } from "@/lp/editor/editor";

export const metadata: Metadata = { title: "LP を編集" };

/** LP の編集画面(画面いっぱいに使うので、管理画面のメニューは出さない)。編集の権限がない人は LP の詳細へ */
export default async function LpEditorPage({ params }: PageProps<"/lp-editor/[id]">) {
  await connection();
  const access = await requireLpView();
  const { id } = await params;
  const page = await getLpPage(Number(id));
  if (!page) notFound();
  if (!access.edit) redirect(`/lp/${page.id}`);
  const [data, urlOpts, ai, used] = await Promise.all([loadLpData(), lpUrlOptions(), getAiSettings(), countLpAiThisMonth()]);
  // LP の AI 編集: 設定 → AI 連携 でオンにしていて、接続先の設定が済んでいるときだけ
  const aiOn = ai.lpAi.enabled && (await isAiFeatureReady("lp", ai));
  return (
    <LpEditor
      page={{ id: page.id, title: page.title, updatedAt: page.updatedAt, draft: page.draft, published: page.published }}
      // 編集画面では地図を読み込まず目印を出す(縮小表示がいくつも並ぶため)
      data={{ ...data, map: { ...data.map, live: false } }}
      canPublish={access.publish}
      ai={aiOn ? { remaining: lpAiRemaining(ai, used), provider: AI_PROVIDER_LABELS[ai.features.lp.provider], model: ai.features.lp.model } : null}
      publicUrl={lpPublicUrl(page, urlOpts)}
    />
  );
}
