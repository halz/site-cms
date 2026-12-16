import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { Tag } from "@/components/ui";
import { isGodMode } from "@/lib/auth";
import { countsText, FAIL_MESSAGES, hoursSince, isStale, STATUS_FAIL_MESSAGES } from "@/lib/mycrm/format";
import { getConn, getImportRow, getKeyLast4 } from "@/lib/mycrm/store";
import { EmbedSwitch, MycrmForm } from "./mycrm-forms";

export const metadata: Metadata = { title: "MyCRM 連携" };

const dt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");

/** 設定 → MyCRM 連携。オーナー(Godmode)だけが開ける。キーは、末尾 4 文字までしか画面に出さない */
export default async function MycrmSettingsPage() {
  await connection();
  if (!(await isGodMode())) redirect("/admin/settings");
  const [conn, last4, imp] = await Promise.all([getConn(), getKeyLast4(), getImportRow()]);
  const enabled = conn?.enabled ?? false;
  const usable = Boolean(conn && imp?.data && imp.origin === conn.url);
  const stale = enabled && isStale(imp?.fetchedAt ?? null);
  const hours = hoursSince(imp?.fetchedAt ?? null);
  // MyCRM へ状態を送った結果。いまの宛先の行のものだけ(URL を変えた直後の古い行は出さない)
  const sent = enabled && conn && imp?.origin === conn.url ? imp : null;
  const sendError = sent?.statusError ?? null;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="MyCRM 連携" back="/admin/settings" />
      <p className="text-[13px] leading-relaxed text-soft">
        MyCRM の店舗情報・メニュー・スタッフ・キャンペーン・Web 予約の行き先を読み込んで、LP に出します。はじめはオフで、オフのあいだは MyCRM に通信しません。公開ページは MyCRM を待たず、最後に取り込めた内容を出します。
      </p>

      <section className="card space-y-4" aria-label="MyCRM 連携の状態">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[15px] font-semibold">状態</h3>
          <span className="ml-auto text-[12px]">{enabled ? <Tag tone="green">連携オン</Tag> : <Tag>オフ</Tag>}</span>
        </div>
        {stale && (
          <p className="banner-warning font-medium" role="alert" data-mycrm-stale>
            {hours === null ? "まだ MyCRM から取り込めていません。" : `MyCRM の内容を ${hours} 時間以上取り込めていません。`}
            公開ページには、{hours === null ? "MyCRM の内容はまだ出ていません" : "最後に取り込めた内容を出しています"}。下の「最新の失敗」を確かめてください。
          </p>
        )}
        <dl className="grid gap-2 text-[13px] sm:grid-cols-[max-content_1fr] sm:gap-x-6">
          <dt className="text-soft">最後に取り込めた時刻</dt>
          <dd data-mycrm-last-ok>{dt(imp?.fetchedAt ?? null)}</dd>
          <dt className="text-soft">取り込んだ内容</dt>
          <dd className="min-w-0 break-words" data-mycrm-counts>
            {usable && imp?.data ? countsText(imp.data) : "—"}
          </dd>
          <dt className="text-soft">最新の失敗</dt>
          <dd className="min-w-0 break-words" data-mycrm-last-error>
            {imp?.lastError ? `${dt(imp.lastError.at)}: ${FAIL_MESSAGES[imp.lastError.kind] ?? FAIL_MESSAGES.unreachable}` : "なし"}
          </dd>
          {enabled && (
            <>
              <dt className="text-soft">MyCRM へ状態を送った時刻</dt>
              <dd className="min-w-0 break-words" data-mycrm-status-sent>
                <span data-mycrm-status-time>{dt(sent?.statusSentAt ?? null)}</span>
                {sendError && (
                  <span className="mt-0.5 block text-[12px] text-soft" data-mycrm-status-error={sendError.kind}>
                    {dt(sendError.at)}: {STATUS_FAIL_MESSAGES[sendError.kind] ?? STATUS_FAIL_MESSAGES.unreachable}
                  </span>
                )}
              </dd>
            </>
          )}
        </dl>
      </section>

      {enabled && Boolean(last4) && <EmbedSwitch initial={conn?.embed ?? false} edit={conn?.embedEdit ?? false} publish={conn?.embedPublish ?? false} />}

      <MycrmForm initial={{ enabled, url: conn?.url ?? "", keyLast4: last4, connected: Boolean(conn) }} />
    </div>
  );
}
