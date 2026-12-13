import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { Section, Tag } from "@/components/ui";
import { isGodMode } from "@/lib/auth";
import { socialAccess } from "@/lib/social/access";
import { isConfigured, type Provider } from "@/lib/social/publishing/providers";
import { listAccounts, listPosts } from "@/lib/social/publishing/store";
import { callbackUri, providerNames, publishingOrigin } from "@/lib/social/publishing/web";
import { approveDraft, cancelDraft, disconnectPublishingAccount } from "./actions";
import { Composer } from "./composer";

export const metadata: Metadata = { title: "SNS予約投稿" };
const platforms = Object.keys(providerNames) as Provider[];
const statusNames: Record<string, string> = {
  draft: "下書き", scheduled: "予約済み", publishing: "送信中",
  published: "投稿済み", review: "要確認", cancelled: "取消済み",
};
const notices: Record<string, string> = {
  connected: "連携しました。投稿ごとに投稿先を選択できます。",
  disconnected: "連携を解除しました。該当アカウントの未投稿分は取り消しました。",
  draft: "保存しました。承認するまで投稿されません。",
  scheduled: "承認して予約しました。",
  cancelled: "取り消しました。",
  state: "ログイン確認の期限切れ、またはタブの不一致です。接続し直してください。",
  denied: "連携が許可されませんでした。",
  invalid: "投稿先・本文・画像URL、または未来の日時を確認してください。",
  forbidden: "この操作の権限がありません。",
  failed: "処理を完了できませんでした。画面を更新して状態を確認してください。",
  connection_failed: "連携できませんでした。提供元の公開設定、権限、戻り先URLをご確認ください。",
};
const jst = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo", dateStyle: "medium", timeStyle: "short",
});

export default async function PublishingPage({ searchParams }: PageProps<"/admin/marketing/publishing">) {
  await connection();
  const access = await socialAccess();
  if (!access.view) redirect("/admin/settings");
  const [accounts, posts, god, origin, query] = await Promise.all([
    listAccounts(), listPosts(), isGodMode(), publishingOrigin(), searchParams,
  ]);
  const notice = typeof query.notice === "string" && Object.hasOwn(notices, query.notice) ? notices[query.notice] : null;
  const destinations = accounts.map((a) => ({
    id: `${a.provider}:${a.accountId}`, provider: a.provider, label: `${providerNames[a.provider]}：${a.displayName}`,
  }));
  const keyReady = /^[a-f0-9]{64}$/i.test(process.env.SOCIAL_ENCRYPTION_KEY ?? "");
  const canManage = access.manage && process.env.VERCEL_ENV !== "preview";
  const jobEnabled = process.env.SOCIAL_PUBLISH_ENABLED === "1" && process.env.VERCEL_ENV !== "preview";
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="SNS予約投稿" />
      <Link className="text-sm underline" href="/admin/marketing">口コミ・集客へ戻る</Link>
      {notice && <p role="status" className="card">{notice}</p>}
      {!jobEnabled && <p className="card text-sm text-soft">投稿の自動送信はオフです。下書きは保存できます。運用を開始するには環境変数と予約実行の設定が必要です。</p>}
      <Section title="投稿アカウント">
        <p className="mb-2 text-sm text-soft">この連携は投稿専用です。LPのInstagram取り込みには影響しません。接続・解除はオーナーが行います。</p>
        <ul className="list">
          {platforms.map((provider) => {
            const connected = accounts.filter((a) => a.provider === provider);
            return <li key={provider} className="space-y-2 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>{providerNames[provider]}</strong>
                {god && canManage && (origin && keyReady && isConfigured(provider)
                  ? <a className="btn-secondary" href={`/api/social-publishing/${provider}/connect`}>{connected.length ? "再接続・追加" : "接続する"}</a>
                  : <Tag>環境設定が必要</Tag>)}
              </div>
              {god && origin && <p className="break-all text-xs text-soft">戻り先URL：<code>{callbackUri(origin, provider)}</code></p>}
              {connected.length === 0 && <p className="text-sm text-soft">未接続</p>}
              {connected.map((account) => <div className="flex items-center justify-between gap-2" key={account.accountId}>
                <p className="break-all text-sm">{account.displayName}</p>
                {god && canManage && <form action={disconnectPublishingAccount}>
                  <input name="provider" type="hidden" value={provider} />
                  <input name="accountId" type="hidden" value={account.accountId} />
                  <button className="btn-secondary" title="未投稿の予約も取り消します">接続を解除</button>
                </form>}
              </div>)}
            </li>;
          })}
        </ul>
      </Section>
      {canManage && <Section title="下書きを作る">
        {destinations.length ? <Composer destinations={destinations} /> : <p className="card">投稿アカウントを接続すると下書きを作成できます。</p>}
      </Section>}
      <Section title="下書き・予約履歴">
        {posts.length === 0 && <p className="card">まだ投稿がありません。</p>}
        <ul className="space-y-3">
          {posts.map((post) => {
            const account = accounts.find((a) => a.provider === post.provider && a.accountId === post.accountId);
            return <li key={post.id} className="card space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <strong>{providerNames[post.provider]}：{account?.displayName ?? post.accountId}</strong>
                <Tag>{statusNames[post.status] ?? post.status}</Tag>
                {post.scheduledAt && <time className="text-sm text-soft" dateTime={post.scheduledAt}>{jst.format(new Date(post.scheduledAt))}（日本時間）</time>}
              </div>
              <p className="break-words whitespace-pre-wrap">{post.text}</p>
              {post.imageUrl && <p className="break-all text-xs text-soft">画像URL：{post.imageUrl}</p>}
              {post.remoteId && <p className="text-xs text-soft">投稿ID：{post.remoteId}</p>}
              {post.status === "review" && <p className="text-sm text-warning">投稿先で公開済みか確認してください。二重投稿を防ぐため自動では再送しません。</p>}
              {canManage && post.status === "draft" && <form action={approveDraft} className="flex flex-wrap items-end gap-2">
                <input name="id" type="hidden" value={post.id} />
                <label className="block text-sm">予約日時（日本時間）
                  <input name="scheduledAt" type="datetime-local" className="field mt-1 block" required />
                </label>
                <button className="btn-primary" disabled={!jobEnabled}>この内容で承認・予約</button>
              </form>}
              {canManage && ["draft", "scheduled"].includes(post.status) && <form action={cancelDraft}>
                <input name="id" type="hidden" value={post.id} />
                <button className="btn-secondary">取り消す</button>
              </form>}
            </li>;
          })}
        </ul>
      </Section>
    </div>
  );
}
