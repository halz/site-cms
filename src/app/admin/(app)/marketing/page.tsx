import type { Metadata } from "next";
import { isCmsMode } from "@/lib/app-mode";
import Link from "next/link";
import { redirect } from "next/navigation";
import { unstable_cache } from "next/cache";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { Section, Tag } from "@/components/ui";
import { yen } from "@/lib/domain/report";
import { BOOKING_SOURCES, bookingLink, lastMonths, METRIC_GROUP_LABELS, type MetricGroup, sourceTable } from "@/lib/domain/social";
import { CopyButton } from "@/components/copy-button";
import { currentAdminOrigin, getLpSettings } from "@/lp/public";
import { jstDate } from "@/lib/domain/time";
import { socialAccess } from "@/lib/social/access";
import { fetchGoogleMetrics } from "@/lib/social/google";
import { bookingsBySource, getConnection, reviewSummary } from "@/lib/social/store";

export const metadata: Metadata = { title: "口コミ・集客" };

// Google の実績は集計が数日遅れるうえ呼び出し回数に上限があるので、6 時間ためておく
const cachedMetrics = unstable_cache((today: string, location: string) => fetchGoogleMetrics(today, location), ["google-metrics"], { revalidate: 21600 });

const monthEnd = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, "0")}`;
};
const shift = (m: string, d: number) => {
  const [y, mo] = m.split("-").map(Number);
  const x = new Date(Date.UTC(y, mo - 1 + d, 1));
  return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, "0")}`;
};
const monthJa = (m: string) => `${Number(m.slice(0, 4))}年${Number(m.slice(5))}月`;

/** 口コミ・集客(LP 作成に含まれる機能): 予約の経路・Google の口コミと実績・Instagram */
export default async function MarketingPage({ searchParams }: PageProps<"/admin/marketing">) {
  await connection();
  const access = await socialAccess();
  if (!access.view) redirect("/admin");
  const sp = await searchParams;
  const today = jstDate();
  const thisMonth = today.slice(0, 7);
  const month = typeof sp.m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.m) && sp.m <= thisMonth ? sp.m : thisMonth;
  const cms = isCmsMode();
  const [rows, google, ig, reviews, lp, origin] = await Promise.all([
    cms ? [] : bookingsBySource(`${month}-01`, monthEnd(month)),
    getConnection("google"),
    getConnection("instagram"),
    reviewSummary(),
    getLpSettings(),
    currentAdminOrigin(),
  ]);
  const bookingOrigin = lp.adminOrigin ?? origin;
  const table = sourceTable(rows);
  const total = table.reduce((a, r) => ({ bookings: a.bookings + r.bookings, visited: a.visited + r.visited, sales: a.sales + r.sales }), { bookings: 0, visited: 0, sales: 0 });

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

      {/* Web 予約の経路はサロンの管理画面だけ(CMS モードには Web 予約が無い) */}
      {!cms && (
        <>
          <Section
            title={`予約の経路（${monthJa(month)}）`}
            action={
              <div className="flex items-center gap-2 text-[13px]">
                <Link href={`/admin/marketing?m=${shift(month, -1)}`} className="btn-ghost">
                  ← 前の月
                </Link>
                {month < thisMonth && (
                  <Link href={`/admin/marketing?m=${shift(month, 1)}`} className="btn-ghost">
                    次の月 →
                  </Link>
                )}
              </div>
            }
          >
            <div className="card overflow-x-auto p-0">
              <table className="w-full min-w-[480px] text-[14px]">
                <thead>
                  <tr className="border-b border-border text-left text-[12px] text-soft">
                    <th className="px-4 py-2.5 font-normal">経路</th>
                    <th className="px-4 py-2.5 text-right font-normal">Web 予約</th>
                    <th className="px-4 py-2.5 text-right font-normal">来店済み</th>
                    <th className="px-4 py-2.5 text-right font-normal">売上</th>
                  </tr>
                </thead>
                <tbody>
                  {table.map((r) => (
                    <tr key={r.source || "none"} className="border-b border-border last:border-0">
                      <td className={`px-4 py-2.5 ${r.source ? "" : "text-soft"}`}>{r.label}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{r.bookings}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{r.visited}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{yen(r.sales)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border font-medium">
                    <td className="px-4 py-2.5">合計</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{total.bookings}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{total.visited}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{yen(total.sales)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-soft">
              予約日がこの月の Web 予約（お断りしたものを除く）。経路は、下の「経路つきの予約リンク」から来て予約したときに記録されます。売上は、その予約の会計の合計です。
            </p>
          </Section>

          <Section title="経路つきの予約リンク">
            <div className="card space-y-3">
              <p className="text-[12px] leading-relaxed text-soft">
                それぞれの場所には、そこ用のリンクを貼ってください。このリンクから予約されると経路を記録し、初めてのお客様は「来店のきっかけ」にも自動で入ります。申請や設定は要りません。
              </p>
              {bookingOrigin ? (
                <ul className="divide-y divide-border">
                  {BOOKING_SOURCES.map((b) => {
                    const url = bookingLink(bookingOrigin, b.key);
                    return (
                      <li key={b.key} className="space-y-1 py-3 first:pt-0 last:pb-0">
                        <p className="text-[14px] font-medium">{b.label}</p>
                        <p className="text-[12px] text-soft">{b.where}</p>
                        <div className="flex items-center gap-2">
                          <code className="min-w-0 flex-1 truncate rounded bg-hover px-2 py-1.5 text-[12px]">{url}</code>
                          <CopyButton text={url} label="コピー" />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-[13px] text-subtle">管理画面のドメインで開き直すと表示されます。</p>
              )}
            </div>
          </Section>
        </>
      )}

      <Section title="Google の口コミ" action={google?.locationName ? <Link href="/admin/marketing/reviews" className="btn-secondary">口コミを見る</Link> : undefined}>
        {!google?.locationName ? (
          <NotConnected what="Google ビジネスプロフィール" />
        ) : (
          <div className="card grid gap-4 sm:grid-cols-4">
            <Stat label="平均の評価" value={reviews.average != null ? `★ ${reviews.average.toFixed(1)}` : "—"} />
            <Stat label="口コミ" value={`${typeof google.meta?.totalReviewCount === "number" ? google.meta.totalReviewCount : reviews.total} 件`} />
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
