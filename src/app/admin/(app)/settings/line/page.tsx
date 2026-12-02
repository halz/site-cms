import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import { CopyButton } from "@/components/copy-button";
import { PageHeader } from "@/components/page-header";
import { Section, Tag } from "@/components/ui";
import { chatManagerUrl, liffUrl } from "@/lib/domain/line-chat";
import { fetchQuota } from "@/lib/notify/line";
import { getBookingSettings } from "@/lib/settings";
import {
  ChatModuleForm,
  LiffForm,
  LineLoginForm,
  MessagingForm,
  NoticeModeForm,
} from "../booking/booking-forms";

export const metadata: Metadata = { title: "LINE 連携" };

// シークレットは画面に出さない(設定済みかどうかと末尾 4 文字だけ)
const masked = (v: string | null) => (v ? `設定済み(…${v.slice(-4)})` : null);

/** LINE 連携(ログイン・チャットでの返信・Messaging API)。Web 予約の設定とは分けて、手順をここにまとめる */
export default async function LineSettingsPage() {
  await connection();
  const [b, h] = await Promise.all([getBookingSettings(), headers()]);
  const host =
    h.get("x-forwarded-host") ?? h.get("host") ?? "rota-hairsalon.vercel.app";
  const proto =
    h.get("x-forwarded-proto") ??
    (host.startsWith("localhost") ? "http" : "https");
  const callbackUrl = `${proto}://${host}/api/auth/line/callback`;
  const {
    lineChannelId,
    lineChannelSecret,
    messagingToken,
    noticeMode,
    lineChatUrl,
    lineBasicId,
    lineBotName,
    requestNotice,
    liffId,
    chatReply,
  } = b;
  const bookEndpoint = `${proto}://${host}/book`;
  const loginReady = Boolean(lineChannelId && lineChannelSecret);
  const quota = messagingToken ? await fetchQuota(messagingToken) : null;
  const chatUrl = chatManagerUrl({
    override: lineChatUrl,
    basicId: lineBasicId,
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="LINE 連携" back="/admin/settings" />

      {/* 接続状況のまとめ */}
      <div className="card grid gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
        <Row label="LINE ログイン">
          {loginReady ? (
            <Tag tone="green">設定済み</Tag>
          ) : (
            <Tag tone="orange">未設定（お客様が予約を送れません）</Tag>
          )}
        </Row>
        <Row label="公式アカウント">
          {lineBotName || lineBasicId ? (
            `${lineBotName ?? ""} ${lineBasicId ?? ""}`.trim()
          ) : (
            <span className="text-subtle">未取得</span>
          )}
        </Row>
        <Row label="返信の方法">
          {noticeMode === "push" ? (
            messagingToken ? (
              "Push で自動送信"
            ) : (
              <Tag tone="orange">
                Push で自動送信（アクセストークン未設定のため送れません）
              </Tag>
            )
          ) : (
            "チャットで手動返信（無料）"
          )}
        </Row>
        <Row label="チャット返信">
          {chatReply ? <Tag tone="green">オン</Tag> : <Tag>オフ</Tag>}
        </Row>
        {chatReply && (
          <Row label="会話の始め方">
            {liffId && requestNotice && messagingToken
              ? "LINE 内の予約はお客様から自動送信、それ以外は受付の Push"
              : liffId
                ? "LINE 内の予約はお客様から自動送信"
                : requestNotice && messagingToken
                  ? "予約リクエスト時に受付の Push"
                  : "お客様がマイページのボタンで予約番号を送る"}
          </Row>
        )}
        <Row label="Push（Messaging API）">
          {messagingToken ? (
            <>
              <Tag tone="green">設定済み</Tag>
              {quota && (
                <span className="ml-2 tabular-nums">
                  今月 {quota.used}
                  {quota.limit != null ? ` / ${quota.limit} 通` : " 通"}
                </span>
              )}
            </>
          ) : (
            <Tag>未設定</Tag>
          )}
        </Row>
        <p className="text-[12px] leading-relaxed text-subtle sm:col-span-2">
          予約ページの URL・受付ルール・事前アンケートは{" "}
          <Link
            href="/admin/settings/booking"
            className="text-accent hover:underline"
          >
            Web 予約
          </Link>{" "}
          で設定します。
        </p>
      </div>

      <Section title="LINE ログイン">
        <div id="login" className="card scroll-mt-20 space-y-3">
          <ol className="list-decimal space-y-1 pl-5 text-[13px] leading-relaxed text-soft">
            <li>
              <a
                href="https://developers.line.biz/console/"
                target="_blank"
                rel="noreferrer"
                className="text-accent hover:underline"
              >
                LINE Developers コンソール
              </a>
              で、公式アカウントと同じプロバイダーに{" "}
              <b>新規チャネル →「LINEログイン」</b>{" "}
              を作成（アプリタイプは「ウェブアプリ」）
            </li>
            <li>
              「LINEログイン設定」タブの <b>コールバック URL</b> に次の URL
              を登録
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <code className="rounded bg-secondary px-2 py-1 text-[12px] break-all">
                  {callbackUrl}
                </code>
                <CopyButton
                  text={callbackUrl}
                  label="コピー"
                  className="btn-ghost"
                />
              </div>
            </li>
            <li>
              「チャネル基本設定」タブの <b>チャネル ID</b> と{" "}
              <b>チャネルシークレット</b> を下に入れて保存
            </li>
            <li>
              チャネルを「公開済み」にする（開発中のままだと、チャネルの管理者しかログインできません）
            </li>
            <li>
              （おすすめ）「チャネル基本設定」の{" "}
              <b>リンクされた LINE 公式アカウント</b>{" "}
              に自店のアカウントを選ぶと、ログイン時に友だち追加も案内されます
            </li>
          </ol>
          <LineLoginForm
            channelId={lineChannelId}
            secret={masked(lineChannelSecret)}
          />
        </div>
      </Section>

      <Section title="公式 LINE での返信（チャット）">
        <div id="chat" className="card scroll-mt-20 space-y-3">
          <ChatModuleForm enabled={chatReply} />
          {!chatReply && (
            <p className="text-[13px] leading-relaxed text-soft">
              チャット返信はオフです。予約の確定・お断り・日時提案のお知らせは、下の
              Messaging API（Push）で自動送信されます
              {messagingToken
                ? "。"
                : "。アクセストークンが未設定のため、今は送れません。"}
            </p>
          )}
          {chatReply && (
            <>
              <p className="text-[13px] leading-relaxed text-soft">
                お客様への返信は、公式アカウント管理画面の <b>チャット</b>{" "}
                で送ると無料プランでも通数を使いません。
                このアプリは文面を用意して、
                <a
                  href={chatUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent hover:underline"
                >
                  チャット画面
                </a>
                を開くところまでを行い、送信はオーナーがチャットで行います
                {lineBotName ? `（${lineBotName}）` : ""}。
              </p>
              <ol className="list-decimal space-y-1 pl-5 text-[13px] leading-relaxed text-soft">
                <li>
                  LINE 公式アカウント管理画面の <b>設定 → 応答設定</b>{" "}
                  で「チャット」をオンにする（Messaging API と併用できます）
                </li>
                <li>
                  チャットは、お客様との会話がチャット一覧に出ていないと始められません。会話は次のいずれかで自動で始まります:
                  下の「受付のお知らせを Push」（店から 1 通）、または「LINE
                  内から予約」（お客様側から自動で一言）。どちらも無い場合は、予約後のマイページの「公式
                  LINE で予約番号を送る」ボタンをお客様に押してもらいます
                </li>
                <li>
                  予約詳細の「LINE で返信」で文面をコピー →
                  チャット画面でお客様を選んで貼り付け → 送信 →
                  「返信済みにする」
                </li>
              </ol>
              <NoticeModeForm
                s={{ noticeMode, lineChatUrl, lineBasicId, requestNotice }}
                hasToken={Boolean(messagingToken)}
              />
            </>
          )}
        </div>
      </Section>

      <Section title="LINE 内から予約（LIFF）">
        <div id="liff" className="card scroll-mt-20 space-y-3">
          <p className="text-[13px] leading-relaxed text-soft">
            予約ページを LINE
            の中で開けるようにすると、公式アカウントのトーク（リッチメニューなど）から予約したお客様は{" "}
            <b>ログイン画面なしで予約でき</b>、 送信時に{" "}
            <b>お客様側から予約番号の一言が自動で送られる</b>{" "}
            ので、通数を使わずにチャットの会話が始まります。
            通常のブラウザ（Safari など）から開いた場合は今までどおり動きます。
          </p>
          <ol className="list-decimal space-y-1 pl-5 text-[13px] leading-relaxed text-soft">
            <li>
              <a
                href="https://developers.line.biz/console/"
                target="_blank"
                rel="noreferrer"
                className="text-accent hover:underline"
              >
                LINE Developers コンソール
              </a>
              で、上の <b>LINE ログインのチャネル</b> を開き「LIFF」タブ → 追加
            </li>
            <li>
              LIFF アプリ名は任意、サイズ <b>Full</b>、エンドポイント URL
              に次を入力
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <code className="rounded bg-secondary px-2 py-1 text-[12px] break-all">
                  {bookEndpoint}
                </code>
                <CopyButton
                  text={bookEndpoint}
                  label="コピー"
                  className="btn-ghost"
                />
              </div>
            </li>
            <li>
              スコープは <b>profile</b>・<b>openid</b>・
              <b>chat_message.write</b> の 3 つにチェック（chat_message.write
              が無いと自動送信できません）。ボットリンク機能は{" "}
              <b>On (Normal)</b>
            </li>
            <li>
              作成後に表示される <b>LIFF ID</b> を下に貼り付けて保存
            </li>
            <li>
              公式アカウント管理画面のリッチメニューやあいさつメッセージに、下の「LINE
              内で開く予約 URL」を置く （お客様がトークからこの URL
              を開いたときだけ自動送信できます。QR
              などトーク以外から開いた場合はマイページのボタンでお願いします）
            </li>
          </ol>
          {liffId && (
            <div className="rounded-lg border border-line-strong bg-secondary px-3 py-2 text-[12px]">
              <p className="text-subtle">
                LINE 内で開く予約 URL（リッチメニュー・あいさつメッセージ用）
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <code className="break-all select-all">{liffUrl(liffId)}</code>
                <CopyButton
                  text={liffUrl(liffId)}
                  label="コピー"
                  className="btn-ghost"
                />
              </div>
            </div>
          )}
          <LiffForm liffId={liffId} />
        </div>
      </Section>

      <Section title="公式 LINE からの送信（Messaging API）">
        <div id="messaging" className="card scroll-mt-20 space-y-3">
          <p className="text-[13px] leading-relaxed text-soft">
            アクセストークンを設定すると、公式アカウントから <b>Push</b>{" "}
            で送れます（<b>連絡（リマインド・お礼など。ボタンで送信）</b>、
            <b>顧客詳細からの個別メッセージ</b>
            、上で「自動送信」を選んだときの予約のお知らせ）。Push
            は月の無料通数を使います。
          </p>
          <ol className="list-decimal space-y-1 pl-5 text-[13px] leading-relaxed text-soft">
            <li>
              LINE Developers で、公式アカウントの <b>Messaging API チャネル</b>{" "}
              を開く（<b>上の LINE ログインと同じプロバイダー</b>
              にあること。違うとお客様の ID が一致せず届きません）
            </li>
            <li>
              「Messaging API設定」タブの一番下{" "}
              <b>チャネルアクセストークン（長期）</b> をコピーして下に貼り付け。
              <b className="text-danger">
                すでに値が表示されている場合は「再発行」を押さず、その値をコピー
              </b>
              してください（再発行すると、同じトークンを使っている他のツールが止まることがあります）
            </li>
            <li>
              LINE ログインのチャネルの「リンクされた LINE
              公式アカウント」に同じアカウントを選ぶと、ログイン時に友だち追加が案内されます（友だちでないと届きません）
            </li>
          </ol>
          {quota && (
            <p className="text-[13px]">
              今月の送信数 <b className="tabular-nums">{quota.used}</b>
              {quota.limit != null && (
                <>
                  {" "}
                  / 上限 <span className="tabular-nums">
                    {quota.limit}
                  </span>{" "}
                  通（他のツールからの配信も含む）
                </>
              )}
            </p>
          )}
          <MessagingForm token={masked(messagingToken)} />
        </div>
      </Section>
    </div>
  );
}

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-36 shrink-0 text-subtle">{label}</span>
      <span className="min-w-0 flex-1">{children}</span>
    </div>
  );
}
