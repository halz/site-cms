import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import { CopyButton } from "@/components/copy-button";
import { liffUrl } from "@/lib/domain/line-chat";
import { TrashIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/components/ui";
import { findBlobCredential } from "@/lib/blob";
import { listBlocks } from "@/lib/data/booking";
import { formatDateJa, jstDate, minToHm } from "@/lib/domain/time";
import { getBookingSettings, getSettings } from "@/lib/settings";
import { deleteScheduleBlock } from "./actions";
import { BlockForm, RulesForm } from "./booking-forms";

export const metadata: Metadata = { title: "Web 予約" };

export default async function BookingSettingsPage() {
  await connection();
  const today = jstDate();
  const [b, shop, blocks, h] = await Promise.all([getBookingSettings(), getSettings(), listBlocks(today), headers()]);
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "rota-hairsalon.vercel.app";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const origin = `${proto}://${host}`;
  const bookUrl = `${origin}/book`;
  const lineReady = Boolean(b.lineChannelId && b.lineChannelSecret);
  const blob = findBlobCredential();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Web 予約" back="/admin/settings" />

      <Section title="お客様向け予約ページ">
        <div className="card space-y-3">
          {!b.enabled && (
            <p className="banner-warning">Web 予約は停止中です。下の「Web 予約を受け付ける」にチェックすると公開されます。</p>
          )}
          {b.enabled && !lineReady && (
            <p className="banner-warning">
              LINE ログインが未設定のため、お客様は予約を送信できません。
              <Link href="/admin/settings/line" className="ml-1 underline">
                LINE 連携の設定へ
              </Link>
            </p>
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
          {b.liffId && (
            <>
              <p className="text-[12px] text-subtle">LINE 内で開く予約 URL（リッチメニュー用。ログイン不要・予約時に公式 LINE へ自動で一言送信）</p>
              <div className="rounded-lg border border-line-strong bg-secondary px-3 py-2 font-mono text-[12px] break-all select-all">{liffUrl(b.liffId)}</div>
              <CopyButton text={liffUrl(b.liffId)} label="LINE 用 URL をコピー" className="btn-secondary" />
            </>
          )}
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
          <Link href="/admin/settings/booking/questions" className="btn-secondary shrink-0">
            質問を編集
          </Link>
        </div>
      </Section>

      <Section title="受付のルール">
        <p className="mb-2 text-[13px] leading-relaxed text-soft">
          空き枠は、<Link href="/admin/settings" className="text-accent hover:underline">営業時間・定休日・予約の刻み・同時施術の上限（{shop.maxParallel}名）</Link>、
          <Link href="/admin/settings/menus" className="text-accent hover:underline">メニューの所要時間と放置時間</Link>、下の予約不可の時間から自動で計算します。
          放置時間中は、手作業が重ならない範囲で別のお客様の予約を受け付けます。
        </p>
        <RulesForm s={b} />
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
