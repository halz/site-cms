import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import QRCode from "qrcode";
import { CopyButton } from "@/components/copy-button";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/components/ui";
import { ACTION_LABELS, listAuditLogs } from "@/lib/data/audit";
import { isGodMode } from "@/lib/auth";
import { CHECKIN_PATH } from "@/lib/domain/checkin";
import { getCheckinSettings } from "@/lib/settings";
import { CheckinSettingsForm } from "./checkin-form";
import { PrintQrButton } from "./print-button";

export const metadata: Metadata = { title: "チェックイン" };

const fmt = (iso: string) =>
  new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export default async function CheckinSettingsPage() {
  await connection();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const url = `${proto}://${host}${CHECKIN_PATH}`;
  const [c, logs, qr] = await Promise.all([
    getCheckinSettings(),
    // 会計の作成・修正・削除の記録はオーナー(Godmode)だけ
    isGodMode().then((god) => listAuditLogs({ limit: 30, includeSales: god })),
    QRCode.toString(url, { type: "svg", margin: 1, width: 240, errorCorrectionLevel: "M" }),
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="チェックイン（NFC / QR での来店受付）" back="/admin/settings" />
      <p className="text-[13px] leading-relaxed text-soft">
        受付に置いた NFC タグや QR コードから、お客様自身のスマホでチェックインしてもらう機能です。LINE でログインしたお客様がボタンを押すと、
        当日の予約があればその予約が「来店済」になり、予約がなければ「受付待ち」としてスタッフに通知されます。スマホをお持ちでない方はスタッフが手動でチェックインできます。
        機能全体は下のスイッチで丸ごとオン・オフできます。
      </p>

      <Section title="機能の設定">
        <CheckinSettingsForm s={c} />
      </Section>

      <Section title="チェックイン用の URL・QR コード">
        <div className="card space-y-4">
          <div className="flex flex-col items-start gap-4 sm:flex-row">
            <div className="shrink-0 rounded-xl border border-border bg-white p-2 [&>svg]:size-[180px]" dangerouslySetInnerHTML={{ __html: qr }} />
            <div className="min-w-0 flex-1 space-y-2 text-[13px] leading-relaxed">
              <p className="font-medium text-foreground">
                <a href={url} target="_blank" rel="noreferrer" className="break-all text-accent underline">
                  {url}
                </a>
              </p>
              <p className="text-soft">この URL を NFC タグに書き込み、同じ URL の QR コードを受付に掲示します。タグや QR にはお客様の情報は一切入りません。</p>
              <div className="flex flex-wrap gap-1.5">
                <CopyButton text={url} label="URL をコピー" />
                <PrintQrButton svg={qr} url={url} />
              </div>
              {!c.enabled && <p className="text-warning">機能がオフのため、今はこの URL を開いても案内だけが表示されます。</p>}
            </div>
          </div>
        </div>
      </Section>

      <Section title="NFC タグの用意">
        <div className="card space-y-2 text-[13px] leading-relaxed text-soft">
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>NTAG213 / NTAG215 などの NFC タグ（シール型・コースター型）を用意します。iPhone・Android の両方が読めるタイプです。</li>
            <li>スマホに「NFC Tools」などの書き込みアプリを入れ、「URL / URI」レコードとして上の URL を書き込みます。</li>
            <li>書き込み後は「書き込みロック（読み取り専用）」にしておくと、第三者に書き換えられません。</li>
            <li>受付に貼り、横に同じ URL の QR コードも掲示します（NFC 非対応・読み取りにくい端末向け）。</li>
          </ol>
          <p>
            タグをタッチしたお客様のスマホには、LINE ログイン → チェックインの画面が開きます。共有された URL から店外でも開けるため、来店の証明としては使わず、
            受付待ち・来店済の一覧でスタッフが確認する運用にしてください。
          </p>
        </div>
      </Section>

      <Section title="操作履歴（直近 30 件）">
        {logs.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-[13px] text-subtle">まだ記録はありません</p>
        ) : (
          <ul className="list text-[13px]">
            {logs.map((l) => (
              <li key={l.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="w-[72px] shrink-0 text-[12px] text-subtle tabular-nums">{fmt(l.createdAt)}</span>
                <span className="min-w-0 flex-1 truncate">
                  {ACTION_LABELS[l.action] ?? l.action}
                  <span className="ml-1 text-subtle">（{l.actor === "owner" ? "スタッフ" : "お客様"}）</span>
                </span>
                {l.targetType === "reservation" && l.targetId && (
                  <Link href={`/admin/reservations/${l.targetId}`} className="shrink-0 text-accent hover:underline">
                    予約 #{l.targetId}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
