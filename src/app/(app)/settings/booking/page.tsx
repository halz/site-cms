import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import { CopyButton } from "@/components/copy-button";
import { TrashIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/components/ui";
import { findBlobCredential } from "@/lib/blob";
import { listBlocks } from "@/lib/data/booking";
import { formatDateJa, jstDate, minToHm } from "@/lib/domain/time";
import { fetchQuota } from "@/lib/notify/line";
import { getBookingSettings, getSettings } from "@/lib/settings";
import { deleteScheduleBlock } from "./actions";
import { chatManagerUrl } from "@/lib/domain/line-chat";
import { BlockForm, LineLoginForm, MessagingForm, NoticeModeForm, RulesForm } from "./booking-forms";

export const metadata: Metadata = { title: "Web 予約" };

// シークレットは画面に出さない(設定済みかどうかと末尾 4 文字だけ)
const masked = (v: string | null) => (v ? `設定済み(…${v.slice(-4)})` : null);

export default async function BookingSettingsPage() {
  await connection();
  const today = jstDate();
  const [b, shop, blocks, h] = await Promise.all([getBookingSettings(), getSettings(), listBlocks(today), headers()]);
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "rota-hairsalon.vercel.app";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const origin = `${proto}://${host}`;
  const bookUrl = `${origin}/book`;
  const callbackUrl = `${origin}/api/auth/line/callback`;
  const lineReady = Boolean(b.lineChannelId && b.lineChannelSecret);
  const { lineChannelId, lineChannelSecret, messagingToken, noticeMode, lineChatUrl, lineBasicId, lineBotName, ...rules } = b;
  void rules;
  const quota = messagingToken ? await fetchQuota(messagingToken) : null;
  const blob = findBlobCredential();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Web 予約・LINE" back="/settings" />

      <Section title="お客様向け予約ページ">
        <div className="card space-y-3">
          {!b.enabled && (
            <p className="banner-warning">Web 予約は停止中です。下の「Web 予約を受け付ける」にチェックすると公開されます。</p>
          )}
          {b.enabled && !lineReady && (
            <p className="banner-warning">LINE ログインが未設定のため、お客様は予約を送信できません。下の「LINE ログイン」を設定してください。</p>
          )}
          <div className="rounded-lg border border-line-strong bg-secondary px-3 py-2 font-mono text-[12px] break-all select-all">{bookUrl}</div>
          <div className="flex flex-wrap gap-2">
            <CopyButton text={bookUrl} label="URL をコピー" className="btn-primary" />
            <a href="/book" target="_blank" rel="noreferrer" className="btn-secondary">
              予約ページを開く
            </a>
          </div>
          <p className="text-[12px] leading-relaxed text-subtle">
            Instagram のプロフィールや LINE 公式アカウントのリッチメニューに貼ってください。届いた予約は「承認待ち」として予約表に入り、承認すると確定します。
          </p>
          <p className="text-[12px] leading-relaxed text-subtle">
            参考画像の保存先:{" "}
            {blob ? (
              <span className="text-ink">Vercel Blob に接続済み（環境変数 {blob.name}）</span>
            ) : (
              <span className="text-danger">未設定 — Vercel の Storage で Blob ストアを作成してこのプロジェクトに接続すると、予約フォームとマイページに参考画像の欄が出ます（接続後は再デプロイが必要）</span>
            )}
          </p>
        </div>
      </Section>

      <Section title="事前アンケート（カウンセリングシート）">
        <div className="card flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 text-[13px] leading-relaxed text-soft">
            予約フォームで聞く質問（{b.questions.length} 問: {b.questions.map((q) => q.label).join(" / ")}）。質問の追加・並べ替え・必須の設定ができます。
          </p>
          <Link href="/settings/booking/questions" className="btn-secondary shrink-0">
            質問を編集
          </Link>
        </div>
      </Section>

      <Section title="受付のルール">
        <p className="mb-2 text-[13px] leading-relaxed text-soft">
          空き枠は、<Link href="/settings" className="text-accent hover:underline">営業時間・定休日・予約の刻み・同時施術の上限（{shop.maxParallel}名）</Link>、
          <Link href="/settings/menus" className="text-accent hover:underline">メニューの所要時間と放置時間</Link>、下の予約不可の時間から自動で計算します。
          放置時間中は、手作業が重ならない範囲で別のお客様の予約を受け付けます。
        </p>
        <RulesForm s={rules} />
      </Section>

      <Section title="LINE ログイン">
        <div className="card space-y-3">
          <ol className="list-decimal space-y-1 pl-5 text-[13px] leading-relaxed text-soft">
            <li>
              <a href="https://developers.line.biz/console/" target="_blank" rel="noreferrer" className="text-accent hover:underline">
                LINE Developers コンソール
              </a>
              で、公式アカウントと同じプロバイダーに <b>新規チャネル →「LINEログイン」</b> を作成（アプリタイプは「ウェブアプリ」）
            </li>
            <li>
              「LINEログイン設定」タブの <b>コールバック URL</b> に次の URL を登録
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <code className="rounded bg-secondary px-2 py-1 text-[12px] break-all">{callbackUrl}</code>
                <CopyButton text={callbackUrl} label="コピー" className="btn-ghost" />
              </div>
            </li>
            <li>「チャネル基本設定」タブの <b>チャネル ID</b> と <b>チャネルシークレット</b> を下に入れて保存</li>
            <li>チャネルを「公開済み」にする（開発中のままだと、チャネルの管理者しかログインできません）</li>
            <li>（おすすめ）「チャネル基本設定」の <b>リンクされた LINE 公式アカウント</b> に自店のアカウントを選ぶと、ログイン時に友だち追加も案内されます</li>
          </ol>
          <LineLoginForm channelId={lineChannelId} secret={masked(lineChannelSecret)} />
        </div>
      </Section>

      <Section title="公式 LINE での返信（チャット）">
        <div id="chat" className="card scroll-mt-20 space-y-3">
          <p className="text-[13px] leading-relaxed text-soft">
            お客様への返信は、公式アカウント管理画面の <b>チャット</b> で送ると無料プランでも通数を使いません。
            このアプリは文面を用意して、<a href={chatManagerUrl({ override: lineChatUrl, basicId: lineBasicId })} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">チャット画面</a>
            を開くところまでを行い、送信はオーナーがチャットで行います{lineBotName ? `（${lineBotName}）` : ""}。
          </p>
          <ol className="list-decimal space-y-1 pl-5 text-[13px] leading-relaxed text-soft">
            <li>
              LINE 公式アカウント管理画面の <b>設定 → 応答設定</b> で「チャット」をオンにする（Messaging API と併用できます）
            </li>
            <li>
              チャットは、お客様から先に何か送ってもらわないと始められません。予約後のお客様のマイページに
              「公式 LINE で予約番号を送る」ボタンを出しているので、お客様がそれを押すとチャット一覧に出てきます
            </li>
            <li>予約詳細の「LINE で返信」で文面をコピー → チャット画面でお客様を選んで貼り付け → 送信 → 「返信済みにする」</li>
          </ol>
          <NoticeModeForm s={{ noticeMode, lineChatUrl, lineBasicId }} hasToken={Boolean(messagingToken)} />
        </div>
      </Section>

      <Section title="公式 LINE からの送信（Messaging API）">
        <div id="messaging" className="card scroll-mt-20 space-y-3">
          <p className="text-[13px] leading-relaxed text-soft">
            アクセストークンを設定すると、公式アカウントから <b>Push</b> で送れます（<b>連絡（リマインド・お礼など。ボタンで送信）</b>、
            <b>顧客詳細からの個別メッセージ</b>、上で「自動送信」を選んだときの予約のお知らせ）。Push は月の無料通数を使います。
          </p>
          <ol className="list-decimal space-y-1 pl-5 text-[13px] leading-relaxed text-soft">
            <li>
              LINE Developers で、公式アカウントの <b>Messaging API チャネル</b> を開く（<b>上の LINE ログインと同じプロバイダー</b>
              にあること。違うとお客様の ID が一致せず届きません）
            </li>
            <li>
              「Messaging API設定」タブの一番下 <b>チャネルアクセストークン（長期）</b> をコピーして下に貼り付け。
              <b className="text-danger">すでに値が表示されている場合は「再発行」を押さず、その値をコピー</b>してください（再発行すると、同じトークンを使っている他のツールが止まることがあります）
            </li>
            <li>LINE ログインのチャネルの「リンクされた LINE 公式アカウント」に同じアカウントを選ぶと、ログイン時に友だち追加が案内されます（友だちでないと届きません）</li>
          </ol>
          {quota && (
            <p className="text-[13px]">
              今月の送信数 <b className="tabular-nums">{quota.used}</b>
              {quota.limit != null && (
                <>
                  {" "}
                  / 上限 <span className="tabular-nums">{quota.limit}</span> 通（他のツールからの配信も含む）
                </>
              )}
            </p>
          )}
          <MessagingForm token={masked(messagingToken)} />
        </div>
      </Section>

      <Section title="予約不可の時間（臨時休業・休憩・用事）">
        <BlockForm today={today} />
        {blocks.length > 0 && (
          <ul className="list mt-3">
            {blocks.map((x) => (
              <li key={x.id} className="flex items-center gap-3 px-4 py-2.5 text-[14px]">
                <span className="w-24 shrink-0 tabular-nums">{formatDateJa(x.date)}</span>
                <span className="w-28 shrink-0 text-soft tabular-nums">
                  {x.startMin === 0 && x.endMin === 24 * 60 ? "終日" : `${minToHm(x.startMin)}–${minToHm(x.endMin)}`}
                </span>
                <span className="min-w-0 flex-1 truncate text-subtle">{x.note}</span>
                <form action={deleteScheduleBlock.bind(null, x.id)}>
                  <button className="btn-ghost h-8 px-2" aria-label="削除">
                    <TrashIcon className="size-3.5" />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
