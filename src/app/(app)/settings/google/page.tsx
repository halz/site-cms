import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CopyButton } from "@/components/copy-button";
import { PageHeader } from "@/components/page-header";
import { Tag } from "@/components/ui";
import { isGodMode } from "@/lib/auth";
import { directionsUrl, mapsEmbedUrl, reviewUrlFor } from "@/lib/domain/social";
import { socialAccess } from "@/lib/social/access";
import { googleApp, socialApps } from "@/lib/social/config";
import type { GoogleLocation } from "@/lib/social/google";
import { getConnection, getSocialSettings } from "@/lib/social/store";
import { socialRedirectUri } from "@/lib/social/urls";
import { getSettings } from "@/lib/settings";
import { disconnect, syncNow } from "../social/actions";
import { appFields, ConnectBanners, dt, GoogleBooking, GoogleHours, IntegrationCard, Row } from "../social/parts";
import { ActionButton, AppSettingsForm, LocationPicker, MapSettingsForm, PlaceSearch } from "../social/social-forms";

export const metadata: Metadata = { title: "Google 連携" };

/**
 * 設定 → Google 連携(LP 作成に含まれる機能)。
 * 申請・審査の要らないもの(地図・経路・お店の場所・口コミのページ)と、Google の承認が要るもの(ビジネスプロフィール)を分けて出す。
 * 見られるのは LP を開ける人、変えられるのは LP を公開できる人、提供側の設定は Godmode だけ
 */
export default async function GoogleSettingsPage({ searchParams }: PageProps<"/settings/google">) {
  await connection();
  const access = await socialAccess();
  if (!access.view) redirect("/settings");
  const [sp, s, shop, google, apps, god, redirectUri] = await Promise.all([
    searchParams,
    getSocialSettings(),
    getSettings(),
    getConnection("google"),
    socialApps(),
    isGodMode(),
    socialRedirectUri("google"),
  ]);
  const ro = !access.manage;
  const app = await googleApp(apps);
  const placeId = s.placeId ?? ((google?.meta?.placeId as string | null | undefined) ?? null);
  const place = { placeId, name: shop.shopName, address: shop.shopAddress };
  const embed = mapsEmbedUrl(apps.mapsEmbedKey.value, place);
  const directions = directionsUrl(place);
  const reviewUrl = reviewUrlFor({ placeId, reviewUrl: s.reviewUrl }, (google?.meta?.newReviewUri as string | null | undefined) ?? null);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Google 連携" back="/settings" />
      <ConnectBanners sp={sp} name="Google ビジネスプロフィール" />
      {ro && <p className="banner-warning text-[13px]">見るだけです。変更は、LP を公開できる人（オーナー、または設定 → 権限で許可されたスタッフ）ができます。</p>}

      <h2 className="section-title">申請・審査なしで使えるもの</h2>

      <IntegrationCard
        title="Google マップの地図と経路"
        approval="key"
        can={["LP の「アクセス」「Google マップ」セクションに地図を出す", "「Google マップで経路を見る」ボタン（住所があれば、キーが無くても使えます）"]}
        data={["地図を見るお客様のブラウザが、Google から地図を読み込みます（送るのはお店の場所だけ。お客様の情報は送りません）"]}
        prep={["提供側: Maps Embed API だけを許可した API キー（無料・回数無制限）。キーはページに出るので、管理画面と LP のドメインに制限してください", "お店: 住所（設定 → 店舗・営業時間）"]}
        status={embed ? <Tag tone="green">地図を表示中</Tag> : directions ? <Tag tone="blue">経路のボタンだけ</Tag> : <Tag>住所が未設定</Tag>}
      >
        {embed ? (
          <iframe src={embed} title="お店の地図" loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="aspect-[16/9] w-full rounded-lg border border-border bg-hover" />
        ) : (
          <p className="text-[13px] text-soft">
            {!shop.shopAddress.trim()
              ? "設定 → 店舗・営業時間 で住所を入れると、地図と経路のボタンが出ます。"
              : "地図の埋め込みは、提供側の API キーがまだのため出ません。LP には「経路を見る」のボタンだけが出ます。"}
          </p>
        )}
        {god && (
          <AppSettingsForm
            note="Google Cloud のコンソールで Maps Embed API を有効にし、その API だけに制限したキーを作って入れてください。"
            fields={appFields(apps, [{ key: "mapsEmbedKey", placeholder: "AIza…" }])}
          />
        )}
      </IntegrationCard>

      <IntegrationCard
        title="お店の場所と口コミのページ"
        approval="key"
        can={[
          "地図に出すお店を、Google マップ上のお店に合わせる（名前・評価が地図に出る）",
          "Google の口コミを書くページの URL を作る（お礼メッセージの {reviewUrl}・LP の「口コミを書く」ボタン）",
        ]}
        data={["お店を探すときだけ、入力した店名・住所を Google に送ります（Places API）", "保存するのはお店の ID（Place ID）だけ（Google の規約による）"]}
        prep={["提供側: 探す機能には Places API だけを許可した API キー（毎月の無料枠のあとは有料）", "キーが無くても、Place ID や口コミの URL を直接入れて使えます"]}
        status={reviewUrl ? <Tag tone="green">口コミのページあり</Tag> : <Tag>未設定</Tag>}
      >
        <p className="text-[12px] text-soft">
          {placeId ? (
            <>
              Google マップのお店を選んであります（Place ID: <span className="font-mono">{placeId}</span>）。
            </>
          ) : (
            "Google マップのお店はまだ選んでいません。いまは住所で地図を出しています。"
          )}
        </p>
        {apps.placesApiKey.value ? (
          <PlaceSearch initialQuery={`${shop.shopName} ${shop.shopAddress}`.trim()} disabled={ro} />
        ) : (
          <p className="text-[12px] text-subtle">お店の検索は、提供側の API キーがまだのため使えません。下で Place ID を直接入れられます。</p>
        )}
        <details>
          <summary className="cursor-pointer text-[13px] text-soft">Place ID・口コミの URL を直接入れる</summary>
          <div className="mt-3">
            <MapSettingsForm placeId={s.placeId} reviewUrl={s.reviewUrl} disabled={ro} />
          </div>
        </details>
        <div className="space-y-2 border-t border-border pt-3">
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
            の「メッセージの文面」）。Google の規約で、満足したお客様だけを選んで頼むことや、割引・特典と引き換えに頼むことはできません。どなたにも同じように添えてください。
          </p>
        </div>
        {god && (
          <AppSettingsForm
            note="Google Cloud のコンソールで Places API (New) を有効にし、その API だけに制限したキーを作って入れてください（サーバーだけで使い、ページには出ません）。"
            fields={appFields(apps, [{ key: "placesApiKey", placeholder: "AIza…" }])}
          />
        )}
      </IntegrationCard>

      <h2 className="section-title">提供側の申請・承認が必要なもの</h2>

      <IntegrationCard
        title="Google ビジネスプロフィール"
        approval="review"
        can={[
          "営業時間・定休日・臨時休業（予約表の終日「予約不可」）を Google に反映（毎朝の自動反映も選べる）",
          "Google の「予約」ボタンの行き先を Web 予約ページに",
          "口コミの確認・返信（AI の下書き）",
          "検索・マップでの表示、電話、経路検索、サイトへのクリックを月ごとに見る",
        ]}
        data={[
          "受け取る: お店の情報（名前・住所・営業時間）、口コミ（投稿者の表示名・星・本文）、実績の数",
          "送る: 営業時間・臨時休業、予約ページの URL、口コミへの返信",
          "お客様の情報は送りません。AI の下書きには投稿者の名前を渡しません",
        ]}
        prep={[
          "提供側: Google Cloud の OAuth クライアント（ウェブアプリ）と、戻り先 URL の登録",
          "提供側: Business Profile API の利用申請と承認（数日〜数週間かかります。承認まで接続できません）",
          "お店: お店のオーナーか管理者の Google アカウントでログイン",
        ]}
        status={google?.locationName ? <Tag tone="green">接続中</Tag> : google ? <Tag tone="yellow">お店を選んでください</Tag> : app ? <Tag>未接続</Tag> : <Tag tone="orange">提供側の設定がまだ</Tag>}
      >
        {god && (
          <AppSettingsForm
            note="Google Cloud のコンソール →「API とサービス」→「認証情報」で作った OAuth クライアント（ウェブアプリケーション）の値です。"
            fields={appFields(apps, [
              { key: "googleClientId", placeholder: "例: 1234-xxxx.apps.googleusercontent.com" },
              { key: "googleClientSecret", placeholder: "例: GOCSPX-…" },
            ])}
          />
        )}
        {god && redirectUri && (
          <div className="space-y-1">
            <p className="text-[12px] text-soft">OAuth クライアントの「承認済みのリダイレクト URI」に、次の URL を登録してください。</p>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded bg-hover px-2 py-1.5 text-[12px]">{redirectUri}</code>
              <CopyButton text={redirectUri} label="コピー" />
            </div>
          </div>
        )}
        {!app ? (
          <p className="text-[13px] text-soft">提供側の設定（OAuth クライアント）がまだのため、接続できません。</p>
        ) : !google ? (
          !ro && (
            <a href="/api/social/google/connect" className="btn-primary inline-flex">
              Google を接続
            </a>
          )
        ) : !google.locationName ? (
          ro ? <p className="text-[13px] text-soft">つなぐお店がまだ選ばれていません。</p> : <LocationPicker candidates={(google.meta?.candidates ?? []) as GoogleLocation[]} />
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
      </IntegrationCard>
    </div>
  );
}
