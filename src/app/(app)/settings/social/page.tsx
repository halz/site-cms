import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CopyButton } from "@/components/copy-button";
import { PageHeader } from "@/components/page-header";
import { Section, Tag } from "@/components/ui";
import { listStaff } from "@/lib/data/staff";
import { getLpSettings } from "@/lib/lp/settings";
import { currentAdminOrigin } from "@/lib/lp/origin";
import { BOOKING_SOURCES, bookingLink, mapsEmbedUrl, reviewUrlFor, SPECIAL_HOURS_DAYS } from "@/lib/domain/social";
import { formatDateJa } from "@/lib/domain/time";
import { socialAccess } from "@/lib/social/access";
import { googleApp, instagramApp, mapsEmbedKey, placesApiKey } from "@/lib/social/config";
import type { GoogleLocation } from "@/lib/social/google";
import { googleBookingState, googleHoursPreview } from "@/lib/social/google-sync";
import { getConnection, getSocialSettings, listInstagramPosts } from "@/lib/social/store";
import { SOCIAL_FLASH_COOKIE } from "@/lib/social/urls";
import { getSettings } from "@/lib/settings";
import { disconnect, pushBookingLink, pushHoursToGoogle, setAutoSync, syncNow } from "./actions";
import { ActionButton, LocationPicker, MapSettingsForm, PlaceSearch, StaffInstagramForm } from "./social-forms";

export const metadata: Metadata = { title: "Instagram・Google 連携" };

const dt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");

const ERRORS: Record<string, string> = {
  forbidden: "接続を変更する権限がありません（LP を公開できる人だけ）",
  not_configured: "提供側のアプリの設定がまだのため、接続できません",
  state: "ログインの確認ができませんでした。もう一度「接続」からやり直してください",
  denied: "ログイン画面で許可されなかったため、接続しませんでした",
  failed: "接続に失敗しました",
};

/** 設定 → Instagram・Google(LP 作成に含まれる機能)。見られるのは LP を開ける人、変えられるのは LP を公開できる人 */
export default async function SocialSettingsPage({ searchParams }: PageProps<"/settings/social">) {
  await connection();
  const access = await socialAccess();
  if (!access.view) redirect("/settings");
  const sp = await searchParams;
  const [s, shop, ig, google, staff, posts, lp, origin, store] = await Promise.all([
    getSocialSettings(),
    getSettings(),
    getConnection("instagram"),
    getConnection("google"),
    listStaff(),
    listInstagramPosts(100),
    getLpSettings(),
    currentAdminOrigin(),
    cookies(),
  ]);
  const ro = !access.manage;
  const placeId = s.placeId ?? ((google?.meta?.placeId as string | null | undefined) ?? null);
  const reviewUrl = reviewUrlFor({ placeId, reviewUrl: s.reviewUrl }, (google?.meta?.newReviewUri as string | null | undefined) ?? null);
  const embed = mapsEmbedUrl(mapsEmbedKey(), { placeId, name: shop.shopName, address: shop.shopAddress });
  const bookingOrigin = lp.adminOrigin ?? origin;
  const error = typeof sp.error === "string" ? sp.error : null;
  const flash = error === "failed" ? decodeURIComponent(store.get(SOCIAL_FLASH_COOKIE)?.value ?? "") : "";
  const connected = typeof sp.connected === "string" ? sp.connected : null;
  const disconnected = sp.disconnected === "instagram" || sp.disconnected === "google" ? sp.disconnected : null;

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <PageHeader title="Instagram・Google 連携" back="/settings" />

      {connected && (
        <p className="rounded-lg border border-[var(--tag-green-border)] bg-[var(--tag-green-bg)] px-3 py-2.5 text-[13px] text-[var(--tag-green-text)]" role="status">
          {connected === "instagram" ? "Instagram を接続しました。" : "Google ビジネスプロフィールを接続しました。"}
        </p>
      )}
      {disconnected && (
        <p className="rounded-lg border border-border bg-hover px-3 py-2.5 text-[13px]" role="status">
          {disconnected === "instagram" ? "Instagram の接続を解除しました。" : "Google ビジネスプロフィールの接続を解除しました。"}
        </p>
      )}
      {error && (
        <p className="rounded-lg border border-[var(--tag-red-border)] bg-[var(--tag-red-bg)] px-3 py-2.5 text-[13px] text-[var(--tag-red-text)]" role="alert">
          {ERRORS[error] ?? "接続できませんでした"}
          {flash && `：${flash}`}
        </p>
      )}
      {ro && <p className="banner-warning text-[13px]">見るだけです。接続や変更は、LP を公開できる人（オーナー、または設定 → 権限で許可されたスタッフ）ができます。</p>}

      {/* ---- Google マップ ---- */}
      <Section title="Google マップ（地図・口コミのお願い）">
        <div className="card space-y-5">
          <div className="space-y-2">
            <p className="text-[13px] font-medium">お店の場所</p>
            {embed ? (
              <iframe src={embed} title="お店の地図" loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="aspect-[16/9] w-full rounded-lg border border-border" />
            ) : (
              <p className="text-[13px] text-soft">
                {mapsEmbedKey() ? "住所（設定 → 店舗・営業時間）か、下の Place ID を入れると地図が出ます。" : "地図の埋め込みは提供側の設定（GOOGLE_MAPS_EMBED_KEY）がまだです。LP には「経路を見る」のリンクだけが出ます。"}
              </p>
            )}
            <p className="text-[12px] text-soft">
              {placeId ? (
                <>
                  Google マップのお店を選んであります（Place ID: <span className="font-mono">{placeId}</span>）。
                </>
              ) : (
                "Google マップのお店はまだ選んでいません。いまは住所で地図を出しています。お店を選ぶと、地図にお店の名前・評価が出て、口コミの URL も作れます。"
              )}
            </p>
            {placesApiKey() && <PlaceSearch initialQuery={`${shop.shopName} ${shop.shopAddress}`.trim()} disabled={ro} />}
          </div>
          <details className="group">
            <summary className="cursor-pointer text-[13px] text-soft">Place ID・口コミの URL を直接入れる</summary>
            <div className="mt-3">
              <MapSettingsForm placeId={s.placeId} reviewUrl={s.reviewUrl} disabled={ro} />
            </div>
          </details>
          <div className="space-y-2 border-t border-border pt-4">
            <p className="text-[13px] font-medium">口コミを書いてもらう URL</p>
            {reviewUrl ? (
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded bg-hover px-2 py-1.5 text-[12px]">{reviewUrl}</code>
                <CopyButton text={reviewUrl} label="コピー" />
              </div>
            ) : (
              <p className="text-[13px] text-subtle">お店を選ぶか、URL を入れると使えます。</p>
            )}
            <p className="text-[12px] leading-relaxed text-soft">
              来店お礼などのメッセージの文面に <code className="font-mono">{"{reviewUrl}"}</code> と書くと、この URL が入ります（
              <Link href="/settings" className="underline">
                設定 → 店舗・営業時間
              </Link>
              の「メッセージの文面」）。Google の規約で、満足したお客様だけを選んで頼むことや、割引・特典と引き換えに頼むことはできません。お礼のメッセージに、どなたにも同じように添えてください。
            </p>
          </div>
        </div>
      </Section>

      {/* ---- Instagram ---- */}
      <Section title="Instagram">
        <div className="card space-y-4">
          {!instagramApp() ? (
            <p className="text-[13px] text-soft">提供側の設定（INSTAGRAM_APP_ID・INSTAGRAM_APP_SECRET）がまだのため、接続できません。</p>
          ) : !ig ? (
            <>
              <p className="text-[13px] leading-relaxed text-soft">
                お店の Instagram を接続すると、新しい投稿が LP の「Instagram」セクションに自動で並び、ギャラリーにも取り込めます。接続できるのはプロアカウント（ビジネス・クリエイター）です。
              </p>
              {!ro && (
                <a href="/api/social/instagram/connect" className="btn-primary inline-flex">
                  Instagram を接続
                </a>
              )}
            </>
          ) : (
            <>
              <div className="grid gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
                <Row label="アカウント">
                  <span className="font-medium">@{ig.accountName}</span>
                </Row>
                <Row label="フォロワー">{typeof ig.meta?.followers === "number" ? `${ig.meta.followers.toLocaleString()} 人` : "—"}</Row>
                <Row label="取り込んだ投稿">{posts.length} 件</Row>
                <Row label="最後の取り込み">{dt(ig.lastSyncAt)}</Row>
                <Row label="接続の期限">{ig.tokenExpiresAt ? `${dt(ig.tokenExpiresAt)}（毎朝自動で延長）` : "—"}</Row>
                <Row label="状態">{ig.lastError ? <span className="text-danger">{ig.lastError}</span> : <Tag tone="green">接続中</Tag>}</Row>
              </div>
              {!ro && (
                <div className="flex flex-wrap gap-3">
                  <ActionButton run={syncNow.bind(null, "instagram")} label="今すぐ取り込む" pendingLabel="取り込み中…" />
                  <ActionButton
                    run={disconnect.bind(null, "instagram")}
                    label="接続を解除"
                    pendingLabel="解除中…"
                    className="btn-ghost text-danger"
                    confirm="Instagram の接続を解除します。LP の「Instagram」セクションは表示されなくなります（ギャラリーに取り込んだ写真は残ります）。よろしいですか？"
                  />
                </div>
              )}
            </>
          )}
        </div>
      </Section>

      {/* ---- Google ビジネスプロフィール ---- */}
      <Section title="Google ビジネスプロフィール">
        <div className="card space-y-5">
          {!googleApp() ? (
            <p className="text-[13px] text-soft">提供側の設定（GOOGLE_OAUTH_CLIENT_ID・GOOGLE_OAUTH_CLIENT_SECRET）がまだのため、接続できません。</p>
          ) : !google ? (
            <>
              <p className="text-[13px] leading-relaxed text-soft">
                Google のお店のページ（ビジネスプロフィール）を接続すると、営業時間・臨時休業の反映、「予約」ボタンの設定、口コミの確認と返信、検索・マップでの実績の確認ができます。お店のオーナーか管理者の Google アカウントで接続してください。
              </p>
              {!ro && (
                <a href="/api/social/google/connect" className="btn-primary inline-flex">
                  Google を接続
                </a>
              )}
            </>
          ) : !google.locationName ? (
            ro ? (
              <p className="text-[13px] text-soft">つなぐお店がまだ選ばれていません。</p>
            ) : (
              <LocationPicker candidates={(google.meta?.candidates ?? []) as GoogleLocation[]} />
            )
          ) : (
            <>
              <div className="grid gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
                <Row label="お店">
                  <span className="font-medium">{google.locationTitle}</span>
                </Row>
                <Row label="アカウント">{google.accountName}</Row>
                <Row label="口コミの取り込み">{dt(google.lastSyncAt)}</Row>
                <Row label="状態">{google.lastError ? <span className="text-danger">{google.lastError}</span> : <Tag tone="green">接続中</Tag>}</Row>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link href="/marketing/reviews" className="btn-secondary">
                  口コミを見る
                </Link>
                <Link href="/marketing" className="btn-secondary">
                  実績を見る
                </Link>
                {!ro && <ActionButton run={syncNow.bind(null, "google")} label="口コミを取り込む" pendingLabel="取り込み中…" />}
              </div>
              <GoogleHours ro={ro} autoSync={s.gbpAutoSync} />
              <GoogleBooking ro={ro} />
              {!ro && (
                <div className="border-t border-border pt-4">
                  <ActionButton
                    run={disconnect.bind(null, "google")}
                    label="接続を解除"
                    pendingLabel="解除中…"
                    className="btn-ghost text-danger"
                    confirm="Google ビジネスプロフィールの接続を解除します。取り込んだ口コミもこの画面から消えます（Google 上の口コミ・返信は消えません）。よろしいですか？"
                  />
                </div>
              )}
            </>
          )}
        </div>
      </Section>

      {/* ---- 経路つきの予約リンク ---- */}
      <Section title="経路つきの予約リンク">
        <div className="card space-y-3">
          <p className="text-[12px] leading-relaxed text-soft">
            このリンクから予約されると、どこから来た予約かを記録し、
            <Link href="/marketing" className="underline">
              口コミ・集客
            </Link>
            で経路ごとの予約数・売上を見られます。初めてのお客様は「来店のきっかけ」にも自動で入ります。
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

      {/* ---- スタッフの Instagram ---- */}
      <Section title="スタッフの Instagram">
        <div className="card space-y-3">
          <p className="text-[12px] leading-relaxed text-soft">LP の「スタッフ紹介」に、それぞれの Instagram へのリンクが出ます。</p>
          <StaffInstagramForm staff={staff.filter((st) => st.active).map((st) => ({ id: st.id, name: st.name, handle: s.staffInstagram[String(st.id)] ?? "" }))} disabled={ro} />
        </div>
      </Section>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="w-24 shrink-0 text-soft">{label}</span>
      <span className="min-w-0">{children}</span>
    </div>
  );
}

/** 営業時間・臨時休業: Google にいま載っている内容と、この管理画面の比べ */
async function GoogleHours({ ro, autoSync }: { ro: boolean; autoSync: boolean }) {
  let preview: Awaited<ReturnType<typeof googleHoursPreview>> | null = null;
  let error: string | null = null;
  try {
    preview = await googleHoursPreview();
  } catch (e) {
    error = e instanceof Error ? e.message : "Google の営業時間を読み込めませんでした";
  }
  return (
    <div className="space-y-3 border-t border-border pt-4">
      <p className="text-[13px] font-medium">営業時間・臨時休業</p>
      {error && <p className="text-[13px] text-danger">{error}</p>}
      {preview && (
        <>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-[12px] text-soft">
                <th className="py-1 font-normal">曜日</th>
                <th className="py-1 font-normal">Google</th>
                <th className="py-1 font-normal">この管理画面</th>
              </tr>
            </thead>
            <tbody>
              {preview.regular.map((r) => (
                <tr key={r.day} className={r.changed ? "text-warning" : ""}>
                  <td className="py-1">{r.day}</td>
                  <td className="py-1 tabular-nums">{r.google}</td>
                  <td className="py-1 tabular-nums">{r.ours}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-[12px] leading-relaxed text-soft">
            臨時休業（予約表で終日「予約不可」にした日。今日から {SPECIAL_HOURS_DAYS} 日先まで）:
            {preview.special.add.length === 0 && preview.special.remove.length === 0 && " 違いはありません"}
            {preview.special.add.length > 0 && <span className="block">Google に休みとして載せる: {preview.special.add.map((d) => formatDateJa(d)).join("、")}</span>}
            {preview.special.remove.length > 0 && <span className="block">Google から外す: {preview.special.remove.map((d) => formatDateJa(d)).join("、")}</span>}
          </div>
          {!ro && (
            <div className="flex flex-wrap items-start gap-3">
              <ActionButton run={pushHoursToGoogle} label={preview.changed ? "Google に反映" : "Google と同じです"} pendingLabel="反映中…" className="btn-primary" disabled={!preview.changed} />
              <ActionButton run={setAutoSync.bind(null, !autoSync)} label={autoSync ? "毎朝の自動反映を止める" : "毎朝自動で反映する"} pendingLabel="保存中…" />
            </div>
          )}
          {autoSync && <p className="text-[12px] text-soft">毎朝、この管理画面の営業時間・臨時休業を Google に反映しています。</p>}
        </>
      )}
    </div>
  );
}

/** Google の「予約」ボタンの行き先 */
async function GoogleBooking({ ro }: { ro: boolean }) {
  let state: Awaited<ReturnType<typeof googleBookingState>> | null = null;
  let error: string | null = null;
  try {
    state = await googleBookingState();
  } catch (e) {
    error = e instanceof Error ? e.message : "Google の予約ボタンを読み込めませんでした";
  }
  const set = state?.uri ? state.links.some((l) => l.uri === state.uri) : false;
  return (
    <div className="space-y-2 border-t border-border pt-4">
      <p className="text-[13px] font-medium">Google の「予約」ボタン</p>
      {error && <p className="text-[13px] text-danger">{error}</p>}
      {state && (
        <>
          <p className="text-[12px] leading-relaxed text-soft">
            {set
              ? "この管理画面の Web 予約ページが設定されています。"
              : state.links.length
                ? `いまの行き先: ${state.links.map((l) => l.uri).join("、")}`
                : "まだ設定されていません。"}
            {state.uri && <span className="block font-mono">{state.uri}</span>}
          </p>
          {/* 設定したあとも同じ場所に残し、結果の文が消えないようにする */}
          {!ro && <ActionButton run={pushBookingLink} label={set ? "設定済み" : "Web 予約ページを設定"} pendingLabel="設定中…" className={set ? "btn-secondary" : "btn-primary"} disabled={!state.uri || set} />}
        </>
      )}
    </div>
  );
}
