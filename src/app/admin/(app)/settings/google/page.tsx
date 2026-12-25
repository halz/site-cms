import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CopyButton } from "@/components/copy-button";
import { PageHeader } from "@/components/page-header";
import { Tag } from "@/components/ui";
import { isGodMode } from "@/lib/auth";
import { lpPagesUsingSection, REVIEW_POOL } from "@/lp/public";
import { directionsUrl, mapsEmbedUrl } from "@/lib/domain/social";
import { deniedHref } from "@/lib/mycrm/embed-view";
import { ReadOnlyNote } from "../../embed-readonly-note";
import { socialAccess } from "@/lib/social/access";
import { googleApp, socialApps } from "@/lib/social/config";
import type { GoogleLocation } from "@/lib/social/google";
import { getPlacesEnabled, getPlacesLimit, PLACES_REVIEW_MAX, placesUsage } from "@/lib/social/places-reviews";
import { getConnection, getSocialSettings, latestReviewsWithText, reviewSummary } from "@/lib/social/store";
import { socialRedirectUri } from "@/lib/social/urls";
import { getEffectiveSettings } from "@/lib/shop-info";
import { disconnect, syncNow } from "../social/actions";
import { appFields, ConnectBanners, dt, IntegrationCard, Row } from "../social/parts";
import { ActionButton, AppSettingsForm, LocationPicker, MapSettingsForm, PlaceSearch, PlacesEnabledForm, PlacesLimitForm } from "../social/social-forms";

export const metadata: Metadata = { title: "Google 連携" };

/**
 * 設定 → Google 連携(LP 作成に含まれる機能)。
 * 先頭に「Google の口コミを LP に表示する」までの手順(進み具合つき)。
 * そのあと、申請・審査の要らないもの(地図・経路・お店の場所)と、Google の承認が要るもの(ビジネスプロフィール)を分けて出す。
 * 見られるのは LP を開ける人、変えられるのは LP を公開できる人、提供側の設定は Godmode だけ
 */
export default async function GoogleSettingsPage({ searchParams }: PageProps<"/admin/settings/google">) {
  await connection();
  const access = await socialAccess();
  if (!access.view) redirect(await deniedHref("google", "/admin/settings"));
  const [sp, s, shop, google, apps, god, redirectUri, pages, placesOn, placesLimit, placesUsed] = await Promise.all([
    searchParams,
    getSocialSettings(),
    getEffectiveSettings(),
    getConnection("google"),
    socialApps(),
    isGodMode(),
    socialRedirectUri("google"),
    lpPagesUsingSection("reviews"),
    getPlacesEnabled(),
    getPlacesLimit(),
    placesUsage(),
  ]);
  const ro = !access.manage;
  const app = await googleApp(apps);
  const connected = Boolean(google?.locationName);
  const [summary, withText] = connected ? await Promise.all([reviewSummary(), latestReviewsWithText(REVIEW_POOL)]) : [null, []];
  const placeId = s.placeId ?? ((google?.meta?.placeId as string | null | undefined) ?? null);
  const place = { placeId, name: shop.shopName, address: shop.shopAddress };
  // Places の道の状態(公開ページが使うのは、設定で選んだお店の Place ID だけ)
  const placesState = connected
    ? { tone: "blue" as const, text: "ビジネスプロフィールを使用中" }
    : !placesOn
      ? { tone: "neutral" as const, text: "オフ" }
      : !s.placeId
        ? { tone: "neutral" as const, text: "お店の場所が未設定" }
        : !apps.placesApiKey.value
          ? { tone: "orange" as const, text: "提供側のキーがまだ" }
          : placesLimit === 0
            ? { tone: "neutral" as const, text: "リンクだけ（上限 0）" }
            : placesUsed >= placesLimit
              ? { tone: "yellow" as const, text: "今月は上限に達した" }
              : { tone: "green" as const, text: "使える" };
  const embed = mapsEmbedUrl(apps.mapsEmbedKey.value, place);
  const directions = directionsUrl(place);
  // 「Google の口コミ」セクションを置いている LP(公開中 / 下書きだけ)
  const shownOn = pages.filter((p) => p.state === "published");
  const draftOnly = pages.filter((p) => p.state === "draft");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Google 連携" back="/admin/settings" />
      <ConnectBanners sp={sp} name="Google ビジネスプロフィール" />
      {ro && <ReadOnlyNote />}

      <section className="card space-y-4" aria-label="Google の口コミを LP に表示するには">
        <div className="space-y-1">
          <h2 className="text-[15px] font-semibold">Google の口コミを LP に表示するには</h2>
          <p className="text-[13px] leading-relaxed text-soft">
            Google ビジネスプロフィールの口コミを取り込み、LP の「Google の口コミ」セクションにカードで並べます。並ぶのは本文のある口コミで、評価の高い順か新しい順に 3 件か 6
            件です。口コミの取り込みには Google の承認が必要なため、次の順に進めます。
          </p>
        </div>
        <p className="text-[13px] leading-relaxed text-soft">
          申請なしで出す方法もあります: 下の「Google マップの口コミ（最大 {PLACES_REVIEW_MAX} 件）」（提供側がオンにします）。次の手順は、ビジネスプロフィールで出す場合のものです。
        </p>
        <ol className="space-y-3">
          <Step
            n={1}
            title="提供側の準備"
            who="提供側"
            done={Boolean(app)}
            status={app ? "設定済み" : "まだ"}
          >
            Google Cloud で Business Profile API の利用を申請して承認を受け、OAuth クライアントを作って、下の「Google ビジネスプロフィール」に入れます。
            {god ? "手順は下の「Google Cloud の準備」にあります。" : "サービスの提供元が行います。"}
          </Step>
          <Step
            n={2}
            title="Google を接続して、お店を選ぶ"
            who="お店"
            done={connected}
            status={connected ? `接続中（${google?.locationTitle}）` : google ? "お店を選んでください" : "まだ"}
          >
            下の「Google ビジネスプロフィール」の「Google を接続」から、お店のオーナーか管理者の Google アカウントでログインし、つなぐお店を選びます。
          </Step>
          <Step
            n={3}
            title="口コミの取り込み"
            who="自動"
            done={withText.length > 0}
            status={!connected ? "接続のあと" : summary && summary.total > 0 ? `${summary.total} 件（本文あり ${withText.length} 件${summary.average != null ? `・平均 ★${summary.average.toFixed(1)}` : ""}）` : "まだありません"}
          >
            接続すると口コミを取り込み、そのあとは毎朝取り込みます（「口コミを取り込む」で今すぐ取り込むこともできます）。星だけで本文のない口コミは LP に出ません。
          </Step>
          <Step
            n={4}
            title="LP に「Google の口コミ」セクションを追加して公開"
            who="お店"
            done={shownOn.length > 0}
            status={shownOn.length ? "表示中" : draftOnly.length ? "下書きに追加済み" : "まだ"}
          >
            LP の編集画面で「セクションを追加」→「Instagram・Google の情報」→「Google の口コミ」を選びます。右の「内容」で並べ方（評価の高い順・新しい順）、並べる数（3 件・6
            件）、平均の評価・投稿者名を出すかを選び、「公開する」（公開済みの LP なら「変更を公開」）を押します。
            {(shownOn.length > 0 || draftOnly.length > 0) && (
              <span className="mt-1.5 block">
                {shownOn.map((p) => (
                  <LpLink key={p.id} id={p.id} title={p.title} note="公開中" />
                ))}
                {draftOnly.map((p) => (
                  <LpLink key={p.id} id={p.id} title={p.title} note="下書きだけ（公開すると表示されます）" />
                ))}
              </span>
            )}
            <span className="mt-1.5 block">
              <Link href="/admin/lp" className="ab-tight underline">
                LP 作成を開く
              </Link>
            </span>
          </Step>
        </ol>
        <p className="text-[12px] leading-relaxed text-subtle">
          口コミは Google から取り込んだまま表示し、書き換えません（AI も口コミの本文は変えません）。LP には「口コミは Google より」の表示と、Google ですべての口コミを見るリンクが付きます。
        </p>
      </section>

      <h2 className="section-title">申請・審査なしで使えるもの</h2>

      <IntegrationCard
        title="Google マップの地図と経路"
        approval="key"
        can={["LP の「アクセス」「Google マップ」セクションに地図を出す", "「Google マップで経路を見る」ボタン（住所があれば、キーが無くても使えます）"]}
        data={["地図を見るお客様のブラウザが、Google から地図を読み込みます（送るのはお店の場所だけ。お客様の情報は送りません）"]}
        prep={["提供側: Maps Embed API だけを許可した API キー（無料・回数無制限）。キーはページに出るので、管理画面と LP のドメインに制限してください", "お店: 住所（設定 → 店舗情報）"]}
        status={embed ? <Tag tone="green">地図を表示中</Tag> : directions ? <Tag tone="blue">経路のボタンだけ</Tag> : <Tag>住所が未設定</Tag>}
      >
        {embed ? (
          <iframe src={embed} title="お店の地図" loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="aspect-[16/9] w-full rounded-lg border border-border bg-hover" />
        ) : (
          <p className="text-[13px] text-soft">
            {!shop.shopAddress.trim()
              ? "設定 → 店舗情報 で住所を入れると、地図と経路のボタンが出ます。"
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
        title={`Google マップの口コミ（最大 ${PLACES_REVIEW_MAX} 件）`}
        approval="key"
        can={[
          "LP の「Google の口コミ」セクションに、Google の関連度順で口コミを出す（投稿者の画像・名前つき）",
          "ビジネスプロフィールを接続していないお店だけで使う（接続すると、自動でそちらに切り替わる）",
        ]}
        data={["Google に送るのはお店の ID（Place ID）だけ（お客様の情報は送りません）", "口コミは保存しません。公開ページが表示されるときに、毎回 Google から読み込みます"]}
        prep={["提供側: この方式をオンにする（お店のサイトの利用規約の記載を確かめてから）", "お店: 下の「お店の場所」で、Google マップ上のお店を選ぶ", "提供側: Places API (New) の API キー（下の「お店の場所」と同じキー）", "LP に「Google の口コミ」セクションを追加して公開"]}
        status={<Tag tone={placesState.tone}>{placesState.text}</Tag>}
      >
        <p className="text-[13px] text-soft">
          今月の読み込み: <span className="tabular-nums">{placesUsed.toLocaleString()}</span> 回 / 上限 <span className="tabular-nums">{placesLimit.toLocaleString()}</span> 回
          {placesOn && placesUsed >= placesLimit && `（${placesLimit === 0 ? "上限が 0 のため" : "今月は"}口コミを出さず、Google へのリンクだけになります）`}
        </p>
        {god ? (
          <>
            <PlacesEnabledForm on={placesOn} />
            <PlacesLimitForm limit={placesLimit} />
          </>
        ) : (
          !placesOn && <p className="text-[13px] text-soft">この方式はオフです。使うには、サービスの提供元がオンにする必要があります。</p>
        )}
      </IntegrationCard>

      <IntegrationCard
        title="お店の場所（Google マップ上のお店）"
        approval="key"
        can={["地図に出すお店を、Google マップ上のお店に合わせる（地図にお店の名前・評価が出る）"]}
        data={["お店を探すときだけ、入力した店名・住所を Google に送ります（Places API）", "保存するのはお店の ID（Place ID）だけ（Google の規約による）"]}
        prep={["提供側: 探す機能には Places API だけを許可した API キー（毎月の無料枠のあとは有料）", "キーが無くても、Place ID を直接入れて使えます"]}
        status={placeId ? <Tag tone="green">選択済み</Tag> : <Tag>未設定（住所で地図を表示）</Tag>}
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
          <summary className="cursor-pointer text-[13px] text-soft">Place ID を直接入れる</summary>
          <div className="mt-3">
            <MapSettingsForm placeId={s.placeId} disabled={ro} />
          </div>
        </details>
        {god && (
          <AppSettingsForm
            note="Google Cloud のコンソールで Places API (New) を有効にし、その API だけに制限したキーを作って入れてください（サーバーだけで使い、ページには出ません）。お店の検索と、口コミ（最大 5 件）の表示に使います。"
            fields={appFields(apps, [{ key: "placesApiKey", placeholder: "AIza…" }])}
          />
        )}
      </IntegrationCard>

      <h2 className="section-title">提供側の申請・承認が必要なもの</h2>

      <IntegrationCard
        id="gbp"
        title="Google ビジネスプロフィール"
        approval="review"
        can={[
          "口コミを取り込み、LP の「Google の口コミ」セクションに並べる",
          "口コミの確認・返信（AI の下書き）",
          "営業時間・定休日・臨時休業を Google に反映（毎朝の自動反映も選べる）",
          "検索・マップでの表示、電話、経路検索、サイトへのクリックを月ごとに見る",
        ]}
        data={[
          "受け取る: お店の情報（名前・住所・営業時間）、口コミ（投稿者の表示名・星・本文）、実績の数",
          "送る: 営業時間・臨時休業、口コミへの返信",
          "お客様の情報は送りません。AI の下書きには投稿者の名前を渡しません",
        ]}
        prep={[
          "提供側: Business Profile API の利用申請と承認（確認済みで 60 日以上運用しているビジネスプロフィールと、そのお店のウェブサイトが必要。承認まで数日〜数週間）",
          "提供側: Google Cloud の OAuth クライアント（ウェブアプリ）と、戻り先 URL の登録",
          "お店: お店のオーナーか管理者の Google アカウントでログイン",
        ]}
        status={connected ? <Tag tone="green">接続中</Tag> : google ? <Tag tone="yellow">お店を選んでください</Tag> : app ? <Tag>未接続</Tag> : <Tag tone="orange">提供側の設定がまだ</Tag>}
      >
        <p className="text-[13px] text-soft">承認が下りて接続すると、LP の口コミは自動でこちら（件数が多く、新しい順も選べ、返信もできる）に切り替わります。</p>
        {god && <GoogleCloudGuide />}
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
              <Link href="/admin/marketing/reviews" className="btn-secondary">
                口コミを見る
              </Link>
              <Link href="/admin/marketing" className="btn-secondary">
                実績を見る
              </Link>
              {!ro && <ActionButton run={syncNow.bind(null, "google")} label="口コミを取り込む" pendingLabel="取り込み中…" />}
            </div>
            {!ro && (
              <div className="border-t border-border pt-4">
                <ActionButton
                  run={disconnect.bind(null, "google")}
                  label="接続を解除"
                  pendingLabel="解除中…"
                  className="btn-ghost text-danger"
                  confirm="Google ビジネスプロフィールの接続を解除します。取り込んだ口コミもこの画面から消え、LP の「Google の口コミ」セクションは出なくなります（Google 上の口コミ・返信は消えません）。よろしいですか？"
                />
              </div>
            )}
          </>
        )}
      </IntegrationCard>
    </div>
  );
}

/** 口コミを表示するまでの手順の 1 段(済んだかどうかの印つき) */
function Step({ n, title, who, done, status, children }: { n: number; title: string; who: string; done: boolean; status: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        className={`flex size-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold ${done ? "bg-success text-background" : "border border-line-strong text-soft"}`}
        aria-hidden
      >
        {done ? "✓" : n}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[14px] font-medium">
            {n}. {title}
          </h3>
          <span className="text-[11px] text-subtle">{who}</span>
          <span className="ml-auto">
            <Tag tone={done ? "green" : "neutral"}>{status}</Tag>
          </span>
        </div>
        <p className="text-[13px] leading-relaxed text-soft">{children}</p>
      </div>
    </li>
  );
}

function LpLink({ id, title, note }: { id: number; title: string; note: string }) {
  return (
    <span className="mr-3 inline-block">
      <Link href={`/admin/lp/${id}`} className="ab-tight underline">
        {title}
      </Link>
      <span className="text-subtle">（{note}）</span>
    </span>
  );
}

/** Godmode 向け: Google Cloud で Business Profile API を使えるようにする手順 */
function GoogleCloudGuide() {
  const a = (href: string, label: string) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="underline">
      {label}
    </a>
  );
  return (
    <details className="rounded-lg border border-border p-3 text-[12px] leading-relaxed">
      <summary className="cursor-pointer font-medium">Google Cloud の準備（Business Profile API）</summary>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-soft">
        <li>{a("https://console.cloud.google.com/projectcreate", "Google Cloud のコンソール")}でプロジェクトを作り、ダッシュボードの「プロジェクト番号」を控える</li>
        <li>
          {a("https://support.google.com/business/contact/api_default", "Business Profile API の問い合わせフォーム")}で「Application for Basic API Access」を選び、プロジェクト番号を入れて申請する。
          申請するメールアドレスは、確認済みで 60 日以上運用しているビジネスプロフィールのオーナーか管理者のもの。そのお店のウェブサイトも必要
        </li>
        <li>承認されたかは、コンソールの「割り当て」で Business Profile の API が 0 から 300（1 分あたり）になったかで分かる（数日〜数週間）</li>
        <li>
          承認後、「API とサービス」→「ライブラリ」で次を有効にする: Google My Business API（口コミ）、My Business Account Management API、My Business Business Information API（お店・営業時間）、My
          Business Place Actions API（予約ボタン）、Business Profile Performance API（実績）
        </li>
        <li>
          「Google Auth Platform」（OAuth 同意画面）で、対象を「外部」にし、データアクセスにスコープ <code className="font-mono">https://www.googleapis.com/auth/business.manage</code> を追加する。
          テスト中は「テストユーザー」に入れた Google アカウントだけが接続でき、接続は 7 日で切れる。全店で使うには「本番環境」に公開し、Google の確認を受ける
        </li>
        <li>「認証情報」→「OAuth クライアント ID を作成」で種類を「ウェブ アプリケーション」にし、「承認済みのリダイレクト URI」に下の戻り先 URL を入れる</li>
        <li>クライアント ID とクライアント シークレットを下に入れて保存する</li>
      </ol>
      <p className="mt-2 text-subtle">{a("https://developers.google.com/my-business/content/prereqs", "Google の説明（英語）")}</p>
    </details>
  );
}
