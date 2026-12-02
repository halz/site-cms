import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { after, connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { getAiSettings, isAiFeatureReady } from "@/lib/ai/settings";
import { socialAccess } from "@/lib/social/access";
import { syncGoogleReviews } from "@/lib/social/google";
import { getConnection, listReviews, markReviewsSeen, reviewSummary } from "@/lib/social/store";
import { ReviewCard } from "./review-card";

export const metadata: Metadata = { title: "Google の口コミ" };

const date = (iso: string) => new Date(iso).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric" });

/** Google の口コミの一覧と返信(LP 作成に含まれる機能) */
export default async function ReviewsPage({ searchParams }: PageProps<"/admin/marketing/reviews">) {
  await connection();
  const access = await socialAccess();
  if (!access.view) redirect("/admin");
  const sp = await searchParams;
  const filter = sp.f === "unreplied" ? "unreplied" : "all";
  const google = await getConnection("google");
  if (!google?.locationName) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader title="Google の口コミ" back="/admin/marketing" />
        <p className="card text-[13px] text-soft">
          <Link href="/admin/settings/google" className="underline">
            設定 → Google 連携
          </Link>
          で Google ビジネスプロフィールを接続すると、口コミの確認と返信ができます。
        </p>
      </div>
    );
  }
  // 30 分以上たっていれば取り込み直す(失敗しても、前に取り込んだ分は出す)
  const sync = await syncGoogleReviews({ staleMinutes: 30 });
  const [rows, summary, ai] = await Promise.all([listReviews(filter), reviewSummary(), getAiSettings()]);
  const aiOn = access.manage && ai.lpAi.enabled && (await isAiFeatureReady("lp", ai));
  // 開いた時点の口コミを「見た」にする(この表示では「新着」の印を残す)
  after(() => markReviewsSeen());

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="Google の口コミ" back="/admin/marketing" />
      <div className="flex flex-wrap items-center gap-3 text-[13px]">
        <span className="font-medium">{google.locationTitle}</span>
        {summary.average != null && <span className="tabular-nums">★ {summary.average.toFixed(1)}</span>}
        <span className="text-soft">{summary.total} 件・未返信 {summary.unreplied} 件</span>
        <div className="ml-auto flex gap-1">
          <Link href="/admin/marketing/reviews" className={filter === "all" ? "btn-secondary" : "btn-ghost"} aria-current={filter === "all" ? "page" : undefined}>
            すべて
          </Link>
          <Link href="/admin/marketing/reviews?f=unreplied" className={filter === "unreplied" ? "btn-secondary" : "btn-ghost"} aria-current={filter === "unreplied" ? "page" : undefined}>
            未返信
          </Link>
        </div>
      </div>
      {!sync.ok && <p className="banner-warning text-[13px]">{sync.error}（前回取り込んだ口コミを表示しています）</p>}
      {!access.manage && <p className="text-[12px] text-soft">返信できるのは、LP を公開できる人（オーナー、または設定 → 権限で許可されたスタッフ）です。</p>}
      {rows.length === 0 ? (
        <p className="card text-[13px] text-subtle">{filter === "unreplied" ? "未返信の口コミはありません。" : "口コミはまだありません。"}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <ReviewCard
              key={r.id}
              canReply={access.manage}
              aiOn={aiOn}
              r={{
                id: r.id,
                stars: r.stars,
                comment: r.comment,
                reviewerName: r.reviewerName,
                createdAt: date(r.createTime),
                reply: r.replyComment,
                replyAt: r.replyUpdateTime ? date(r.replyUpdateTime) : null,
                isNew: r.seenAt == null,
              }}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
