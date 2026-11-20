import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CopyButton } from "@/components/copy-button";
import { PageHeader } from "@/components/page-header";
import { Tag } from "@/components/ui";
import { isGodMode } from "@/lib/auth";
import { listStaff } from "@/lib/data/staff";
import { bookingLink, instagramProfileUrl } from "@/lib/domain/social";
import { getLpSettings } from "@/lib/lp/settings";
import { currentAdminOrigin } from "@/lib/lp/origin";
import { socialAccess } from "@/lib/social/access";
import { instagramApp, socialApps } from "@/lib/social/config";
import { getConnection, getSocialSettings, listInstagramPosts } from "@/lib/social/store";
import { socialRedirectUri } from "@/lib/social/urls";
import { disconnect, syncNow } from "../social/actions";
import { appFields, ConnectBanners, dt, IntegrationCard, Row } from "../social/parts";
import { ActionButton, AppSettingsForm, InstagramHandleForm, StaffInstagramForm } from "../social/social-forms";

export const metadata: Metadata = { title: "Instagram 連携" };

/**
 * 設定 → Instagram 連携(LP 作成に含まれる機能)。
 * 申請・審査の要らないもの(アカウント名・スタッフ)と、Meta のアプリが要るもの(投稿の取り込み)を分けて出す。
 * 見られるのは LP を開ける人、変えられるのは LP を公開できる人、提供側の設定は Godmode だけ
 */
export default async function InstagramSettingsPage({ searchParams }: PageProps<"/settings/instagram">) {
  await connection();
  const access = await socialAccess();
  if (!access.view) redirect("/settings");
  const [sp, s, ig, staff, posts, apps, god, lp, origin, redirectUri] = await Promise.all([
    searchParams,
    getSocialSettings(),
    getConnection("instagram"),
    listStaff(),
    listInstagramPosts(100),
    socialApps(),
    isGodMode(),
    getLpSettings(),
    currentAdminOrigin(),
    socialRedirectUri("instagram"),
  ]);
  const ro = !access.manage;
  const app = await instagramApp(apps);
  const bookingOrigin = lp.adminOrigin ?? origin;
  const handle = ig?.accountName ?? s.instagramHandle;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Instagram 連携" back="/settings" />
      <ConnectBanners sp={sp} name="Instagram " />
      {ro && <p className="banner-warning text-[13px]">見るだけです。変更は、LP を公開できる人（オーナー、または設定 → 権限で許可されたスタッフ）ができます。</p>}

      <h2 className="section-title">申請・審査なしで使えるもの</h2>

      <IntegrationCard
        title="お店の Instagram（リンク）"
        approval="none"
        can={["LP のボタンの行き先に「Instagram」を選べる", "LP の「Instagram」セクションに「フォロー」のボタンを出す", "Instagram のプロフィールに貼る、経路つきの予約リンク"]}
        data={["Instagram とのやりとりはありません（プロフィールへのリンクを出すだけ）"]}
        prep={["アカウント名を入れるだけ"]}
        status={handle ? <Tag tone="green">@{handle}</Tag> : <Tag>未設定</Tag>}
      >
        {ig ? (
          <p className="text-[13px] text-soft">接続中の @{ig.accountName} を使っています（接続を解除すると、下のアカウント名に戻ります）。</p>
        ) : null}
        <InstagramHandleForm handle={s.instagramHandle} disabled={ro} />
        {handle && (
          <p className="text-[12px] text-soft">
            プロフィール:{" "}
            <a href={instagramProfileUrl(handle)} target="_blank" rel="noopener noreferrer" className="underline">
              {instagramProfileUrl(handle)}
            </a>
          </p>
        )}
        {bookingOrigin && (
          <div className="space-y-1 border-t border-border pt-3">
            <p className="text-[13px] font-medium">プロフィールに貼る予約リンク</p>
            <p className="text-[12px] text-soft">ここから予約されると「Instagram から来た予約」として数えます（口コミ・集客）。</p>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded bg-hover px-2 py-1.5 text-[12px]">{bookingLink(bookingOrigin, "instagram")}</code>
              <CopyButton text={bookingLink(bookingOrigin, "instagram")} label="コピー" />
            </div>
          </div>
        )}
      </IntegrationCard>

      <IntegrationCard
        title="スタッフの Instagram"
        approval="none"
        can={["LP の「スタッフ紹介」に、それぞれの Instagram へのリンクを出す"]}
        data={["Instagram とのやりとりはありません（リンクを出すだけ）"]}
        prep={["アカウント名を入れるだけ"]}
      >
        <StaffInstagramForm staff={staff.filter((st) => st.active).map((st) => ({ id: st.id, name: st.name, handle: s.staffInstagram[String(st.id)] ?? "" }))} disabled={ro} />
      </IntegrationCard>

      <h2 className="section-title">提供側の準備が必要なもの</h2>

      <IntegrationCard
        title="投稿の取り込み（Instagram を接続）"
        approval="review"
        can={[
          "新しい投稿を LP の「Instagram」セクションに自動で並べる（1 時間ごとに更新）",
          "LP のギャラリーに Instagram の投稿を取り込む",
          "フォロワー数・投稿数を「口コミ・集客」に出す",
        ]}
        data={[
          "受け取る: プロフィール（アカウント名・フォロワー数・投稿数）と、投稿（写真・キャプション・投稿へのリンク）",
          "送る: なし（投稿・コメント・DM はしません。使う権限は instagram_business_basic だけ）",
          "接続の期限は 60 日。毎朝自動で延長します",
        ]}
        prep={[
          "提供側: Meta for Developers のアプリ（Instagram ログインの API）と、戻り先 URL の登録",
          "提供側: アプリの審査前は、アプリの「Instagram テスター」に追加したアカウントだけ接続できます。全店で使うにはアプリ審査（アドバンスアクセス）が必要です",
          "お店: プロアカウント（ビジネス・クリエイター）の Instagram",
        ]}
        status={ig ? <Tag tone="green">接続中</Tag> : app ? <Tag>未接続</Tag> : <Tag tone="orange">提供側の設定がまだ</Tag>}
      >
        {god && (
          // Meta のアプリ作成では、用途の一覧に Threads しか出てこないことがある(Threads は別の API で、この連携には使わない)
          <details className="rounded-lg border border-border p-3 text-[12px] leading-relaxed">
            <summary className="cursor-pointer font-medium">Meta のアプリの作り方（用途に「Threads」しか出てこないとき）</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-soft">
              <li>
                <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener noreferrer" className="underline">
                  Meta for Developers のアプリ一覧
                </a>
                で「アプリを作成」
              </li>
              <li>ユースケース（用途）では「Threads」ではなく、一覧の下の「その他」を選ぶ（「Instagram でメッセージとコンテンツを管理」が出ていれば、それでも可）</li>
              <li>アプリの種類で「ビジネス」を選び、アプリ名と連絡先メールを入れて作成</li>
              <li>ダッシュボードの製品の一覧で「Instagram」の「設定」を押す →「Instagram ログインによる API 設定」が追加される</li>
              <li>「Instagram ビジネスログインを設定」でリダイレクト URL に下の戻り先 URL を登録</li>
              <li>同じ画面の「Instagram アプリ ID」「Instagram アプリシークレット」を下に入れる（アプリ全体の ID とは別の値です）</li>
              <li>審査前に試すときは、「アプリの役割」でお店の Instagram をテスターに追加し、Instagram 側で招待を承認する</li>
            </ol>
            <p className="mt-2 text-subtle">すでに Threads 用に作ったアプリには Instagram を追加できないことがあります。そのときは上の手順で新しくアプリを作ってください。</p>
          </details>
        )}
        {god && (
          <AppSettingsForm
            note="Meta for Developers のアプリの「Instagram」→「Instagram ログインによる API 設定」にある Instagram アプリ ID・シークレットです。"
            fields={appFields(apps, [
              { key: "instagramAppId", placeholder: "例: 1234567890123456" },
              { key: "instagramAppSecret", placeholder: "Instagram アプリシークレット" },
            ])}
          />
        )}
        {god && redirectUri && (
          <div className="space-y-1">
            <p className="text-[12px] text-soft">アプリの「リダイレクト URI（戻り先 URL）」に、次の URL を登録してください。</p>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded bg-hover px-2 py-1.5 text-[12px]">{redirectUri}</code>
              <CopyButton text={redirectUri} label="コピー" />
            </div>
          </div>
        )}
        {!app ? (
          <p className="text-[13px] text-soft">提供側の設定（アプリ ID・シークレット）がまだのため、接続できません。</p>
        ) : !ig ? (
          !ro && (
            <a href="/api/social/instagram/connect" className="btn-primary inline-flex">
              Instagram を接続
            </a>
          )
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
                  confirm="Instagram の接続を解除します。LP の「Instagram」セクションに投稿は並ばなくなります（ギャラリーに取り込んだ写真は残ります）。よろしいですか？"
                />
              </div>
            )}
          </>
        )}
      </IntegrationCard>
    </div>
  );
}
