import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getLpPage, loadLpData } from "@/lib/data/lp";
import { lpPublicUrl } from "@/lib/domain/lp-host";
import { requireLpView } from "@/lib/lp/auth";
import { lpUrlOptions } from "@/lib/lp/origin";
import { LpEditor } from "./editor";

export const metadata: Metadata = { title: "LP を編集" };

/** LP の編集画面(画面いっぱいに使うので、管理画面のメニューは出さない)。編集の権限がない人は LP の詳細へ */
export default async function LpEditorPage({ params }: PageProps<"/lp-editor/[id]">) {
  await connection();
  const access = await requireLpView();
  const { id } = await params;
  const page = await getLpPage(Number(id));
  if (!page) notFound();
  if (!access.edit) redirect(`/lp/${page.id}`);
  const [data, urlOpts] = await Promise.all([loadLpData(), lpUrlOptions()]);
  return (
    <LpEditor
      page={{ id: page.id, title: page.title, updatedAt: page.updatedAt, draft: page.draft, published: page.published }}
      data={data}
      canPublish={access.publish}
      publicUrl={lpPublicUrl(page, urlOpts)}
    />
  );
}
