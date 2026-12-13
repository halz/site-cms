import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { unstable_cache } from "next/cache";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { Section, Tag } from "@/components/ui";
import { lastMonths, METRIC_GROUP_LABELS, reviewMetaUsable, type MetricGroup } from "@/lib/domain/social";
import { jstDate } from "@/lib/domain/time";
import { socialAccess } from "@/lib/social/access";
import { fetchGoogleMetrics } from "@/lib/social/google";
import { getConnection, reviewSummary } from "@/lib/social/store";

export const metadata: Metadata = { title: "口コミ・集客" };

// Google の実績は集計が数日遅れるうえ呼び出し回数に上限があるので、6 時間ためておく
const cachedMetrics = unstable_cache((today: string, location: string) => fetchGoogleMetrics(today, location), ["google-metrics"], { revalidate: 21600 });

const monthJa = (m: string) => `${Number(m.slice(0, 4))}年${Number(m.slice(5))}月`;

/** 口コミ・集客(LP 作成に含まれる機能): Google の口コミと実績・Instagram */
export default async function MarketingPage() {
  await connection();
  const access = await socialAccess();
  if (!access.view) redirect("/admin/settings");
  const today = jstDate();
  const now = new Date();
  const [google, ig, reviews] = await Promise.all([
    getConnection("google"),
    getConnection("instagram"),
    reviewSummary(now),
  ]);

  let metrics: Awaited<ReturnType<typeof fetchGoogleMetrics>> | null = null;
  let metricsError: string | null = null;
  if (google?.locationName) {
    try {
      metrics = await cachedMetrics(today, google.locationName);
    } catch (e) {
      metricsError = e instanceof Error ? e.message : "Google の実績を読み込めませんでした";
    }
  }
  const groups = Object.keys(METRIC_GROUP_LABELS) as MetricGroup[];

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <PageHeader title="口コミ・集客" />
      <Link href="/admin/marketing/publishing" className="btn-secondary inline-flex">SNS予約投稿</Link>


      <Section title="Google の口コミ" action={google?.locationName ? <Link href="/admin/marketing/reviews" className="btn-secondary">口コミを見る</Link> : undefined}>
        {!google?.locationName ? (
          <NotConnected what="Google ビジネスプロフィール" />
        ) : (
          <div className="card grid gap-4 sm:grid-cols-4">
            <Stat label="平均の評価" value={reviews.average != null ? `★ ${reviews.average.toFixed(1)}` : "—"} />
            <Stat label="口コミ" value={`${reviewMetaUsable(google.lastSyncAt, now) && typeof google.meta?.totalReviewCount === "number" ? google.meta.totalReviewCount : reviews.total} 件`} />
            <Stat label="未返信" value={`${reviews.unreplied} 件`} tone={reviews.unreplied ? "warning" : undefined} />
            <Stat label="新着（未読）" value={`${reviews.unseen} 件`} tone={reviews.unseen ? "warning" : undefined} />
          </div>
        )}
      </Section>

      {google?.locationName && (
        <Section title="Google での実績（月ごと）">
          {metricsError && <p className="card text-[13px] text-danger">{metricsError}</p>}
          {metrics && (
            <div className="card overflow-x-auto p-0">
              <table className="w-full min-w-[560px] text-[14px]">
                <thead>
                  <tr className="border-b border-border text-left text-[12px] text-soft">
                    <th className="px-4 py-2.5 font-normal">月</th>
                    {groups.map((g) => (
                      <th key={g} className="px-4 py-2.5 text-right font-normal">
                        {METRIC_GROUP_LABELS[g]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...metrics].reverse().map((m) => (
                    <tr key={m.month} className="border-b border-border last:border-0">
                      <td className="px-4 py-2.5">{monthJa(m.month)}</td>
                      {groups.map((g) => (
                        <td key={g} className="px-4 py-2.5 text-right tabular-nums">
                          {m.values[g].toLocaleString()}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-[12px] text-soft">Google の集計は数日遅れて反映されます（{lastMonths(today, 6).length} か月分。6 時間ごとに更新）。</p>
        </Section>
      )}

      <Section title="Instagram">
        {!ig ? (
          <NotConnected what="Instagram" />
        ) : (
          <div className="card grid gap-4 sm:grid-cols-3">
            <Stat label="アカウント" value={`@${ig.accountName}`} />
            <Stat label="フォロワー" value={typeof ig.meta?.followers === "number" ? `${ig.meta.followers.toLocaleString()} 人` : "—"} />
            <Stat label="投稿" value={typeof ig.meta?.mediaCount === "number" ? `${ig.meta.mediaCount.toLocaleString()} 件` : "—"} />
          </div>
        )}
      </Section>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "warning" }) {
  return (
    <div className="space-y-1">
      <p className="text-[12px] text-soft">{label}</p>
      <p className={`text-[20px] leading-tight font-semibold tabular-nums ${tone === "warning" ? "text-warning" : ""}`}>{value}</p>
    </div>
  );
}

function NotConnected({ what }: { what: "Google ビジネスプロフィール" | "Instagram" }) {
  const google = what !== "Instagram";
  return (
    <p className="card text-[13px] text-soft">
      <Tag>未接続</Tag>{" "}
      <Link href={google ? "/admin/settings/google" : "/admin/settings/instagram"} className="underline">
        {google ? "設定 → Google 連携" : "設定 → Instagram 連携"}
      </Link>
      で{what}を接続すると表示されます。
    </p>
  );
}
