import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { DENIED_SCREENS, isDeniedKey, isEmbedSession } from "@/lib/mycrm/embed-view";
import { EMBED_TARGETS } from "@/lib/mycrm/url";
import { lpAccess } from "@/lp/public";

export const metadata: Metadata = { title: "この画面は、MyCRM の中ではまだ使えません" };

/**
 * MyCRM の中から入った人が、許可の無い画面を押したときの案内。設定の画面へは移さず、押した画面の名前・理由・許す場所を出す。
 * 枠の中から入った人以外は、ここを使わない(設定へ移す)。許可が出ていれば、その画面へ移す
 */
export default async function EmbedDeniedPage({ searchParams }: PageProps<"/admin/embed-denied">) {
  await connection();
  const { to } = await searchParams;
  const key = Array.isArray(to) ? to[0] : to;
  if (!isDeniedKey(key) || !(await isEmbedSession())) redirect("/admin/settings");
  const access = await lpAccess();
  if (access.view) redirect(EMBED_TARGETS[key]);
  const reason = access.enabled
    ? "MyCRM の中から入った人には、この画面を開く許可がありません(「ページを作る・直す」が、まだ許可されていません)。"
    : "「LP 作成」の機能が、MyCMS でオフになっています。";
  return (
    <div className="mx-auto max-w-2xl space-y-4" data-embed-denied={key}>
      <PageHeader title={DENIED_SCREENS[key]} />
      <p className="text-[15px] font-semibold">この画面は、MyCRM の中ではまだ使えません</p>
      <p className="text-[13px] leading-relaxed text-soft">{reason}</p>
      <p className="text-[13px] leading-relaxed text-soft">
        使えるようにするには、オーナーが MyCMS を新しいタブで開き、オーナーのパスワードで入って、「設定 → MyCRM 連携 → MyCRM の中に表示する」の下で許可します。
      </p>
      <p>
        <a href="/admin/settings/mycrm" target="_blank" rel="noopener noreferrer" data-new-tab className="btn-secondary inline-flex min-h-11 items-center">
          MyCMS の設定を新しいタブで開く
        </a>
      </p>
    </div>
  );
}
