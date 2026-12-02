import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CopyButton } from "@/components/copy-button";
import { PageHeader } from "@/components/page-header";
import { Section, Tag } from "@/components/ui";
import { canManageSms, isGodMode } from "@/lib/auth";
import { listRecentSms, smsReadyError, smsUsageThisMonth } from "@/lib/data/sms";
import { smsErrorLabel, SMS_STATUS_LABELS } from "@/lib/domain/sms";
import { getSmsSettings } from "@/lib/settings";
import { RegenerateWebhookButton, SmsConnectionForm, SmsRefreshButton, SmsTestForm } from "./sms-forms";

export const metadata: Metadata = { title: "SMS 連携" };

const masked = (v: string | null) => (v ? `設定済み(…${v.slice(-4)})` : null);
const dt = (iso: string) => new Date(iso).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** 設定 → SMS 連携(SMSLINK の API 版 CPaaS NOW)。見られるのは Godmode と、権限で許可されたスタッフ */
export default async function SmsSettingsPage() {
  await connection();
  if (!(await canManageSms())) redirect("/admin/settings");
  const [s, god, usage, recent, h] = await Promise.all([getSmsSettings(), isGodMode(), smsUsageThisMonth(), listRecentSms(20), headers()]);
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "rota-hairsalon.vercel.app";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const webhookUrl = s.webhookSecret ? `${proto}://${host}/api/sms/webhook/${s.webhookSecret}` : null;
  const notReady = smsReadyError(s);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="SMS 連携" back="/admin/settings" />

      {!s.enabled && (
        <p className="rounded-lg border border-[var(--tag-orange-border)] bg-[var(--tag-orange-bg)] px-3 py-2.5 text-[13px] leading-relaxed text-[var(--tag-orange-text)]">
          SMS 送信は今オフです。オンにできるのはオーナー（Godmode）だけです
          {god && (
            <>
              （
              <Link href="/admin/settings/permissions" className="underline">
                設定 → 権限 の「機能」
              </Link>
              ）
            </>
          )}
          。オフの間も、ここで接続の準備はできます。
        </p>
      )}

      {/* 接続状況 */}
      <div className="card grid gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
        <Row label="SMS 送信">{s.enabled ? <Tag tone="green">オン</Tag> : <Tag>オフ</Tag>}</Row>
        <Row label="環境">{s.env === "production" ? <Tag tone="blue">本番</Tag> : <Tag tone="yellow">開発環境（テスト）</Tag>}</Row>
        <Row label="API トークン">{s.apiToken ? <span className="text-success">{masked(s.apiToken)}</span> : <span className="text-subtle">未設定</span>}</Row>
        <Row label="今月の送信">
          <span className="tabular-nums">
            {usage.usage} 通{s.monthlyLimit != null && ` / 上限 ${s.monthlyLimit} 通`}
            {usage.failed > 0 && <span className="ml-1.5 text-danger">（届かなかった {usage.failed} 件）</span>}
          </span>
        </Row>
        <Row label="送信できるか">{notReady ? <span className="text-warning">{notReady}</span> : <span className="text-success">送信できます</span>}</Row>
      </div>

      <Section title="接続と送り方">
        <SmsConnectionForm
          s={{
            env: s.env,
            productionUrl: s.productionUrl,
            tokenMasked: masked(s.apiToken),
            monthlyLimit: s.monthlyLimit,
            autoBookingNotice: s.autoBookingNotice,
            autoReminder: s.autoReminder,
          }}
        />
      </Section>

      <Section title="配信結果の受け取り（Webhook）" action={webhookUrl ? <RegenerateWebhookButton /> : undefined}>
        <div className="card space-y-2 text-[13px] leading-relaxed">
          {webhookUrl ? (
            <>
              <p className="flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded bg-secondary px-2 py-1 font-mono text-[12px]">{webhookUrl}</code>
                <CopyButton text={webhookUrl} className="btn-ghost h-7 px-2.5 text-[12px]" label="コピー" />
              </p>
              <p className="text-soft">
                SMSLINK（CPaaS NOW）の管理画面の Webhook 設定に、この URL を登録してください。届いた・届かなかったがすぐに反映されます。登録しなくても、毎朝の自動処理と「結果を確認」で反映されます。
              </p>
            </>
          ) : (
            <p className="text-soft">設定を一度保存すると URL が作られます。</p>
          )}
          <p className="text-[12px] text-subtle">
            SMSLINK の管理画面で「IP アドレスの制限」は使わないでください（この管理画面のサーバーは送信元の IP アドレスが固定ではないため、送信できなくなります）。
          </p>
        </div>
      </Section>

      <Section title="テスト送信">
        <div className="card">
          <SmsTestForm sandbox={s.env === "sandbox"} />
        </div>
      </Section>

      <Section title="送信の記録（最近 20 件）" action={<SmsRefreshButton />}>
        {recent.length === 0 ? (
          <p className="card text-center text-[13px] text-subtle">まだ送信していません</p>
        ) : (
          <ul className="list">
            {recent.map((m) => (
              <li key={m.id} className="space-y-0.5 px-4 py-2.5 text-[13px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-subtle tabular-nums">{dt(m.createdAt)}</span>
                  <span className="tabular-nums">{m.to}</span>
                  {m.customerId && (
                    <Link href={`/admin/customers/${m.customerId}`} className="text-accent hover:underline">
                      カルテ
                    </Link>
                  )}
                  <span className="ml-auto">
                    <Tag tone={m.status === "delivered" ? "green" : m.status === "failed" ? "red" : "neutral"}>{SMS_STATUS_LABELS[m.status]}</Tag>
                  </span>
                  {m.usageCount != null && m.usageCount > 1 && <span className="text-[12px] text-subtle tabular-nums">{m.usageCount} 通</span>}
                </div>
                <p className="truncate text-soft">{m.body}</p>
                {m.status === "failed" && <p className="text-[12px] text-danger">{smsErrorLabel(m.error, m.error)}</p>}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="はじめての設定">
        <ol className="card list-decimal space-y-1.5 pl-8 text-[13px] leading-relaxed text-soft">
          <li>SMSLINK（ネクスウェイ）の API タイプ「CPaaS NOW」を申し込み、管理画面にログインする</li>
          <li>管理画面の「設定」にある API トークンを、上の「API トークン」に貼り付けて保存する</li>
          <li>開発環境のままテスト送信（09001111101）をして、記録が「届きました」になるのを確かめる</li>
          <li>Webhook の URL を SMSLINK の管理画面に登録する</li>
          <li>契約時に案内された本番の URL を入れ、環境を「本番」にして保存する。自分の携帯にテスト送信して届くのを確かめる</li>
        </ol>
      </Section>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-28 shrink-0 text-subtle">{label}</span>
      <span className="min-w-0 flex-1">{children}</span>
    </div>
  );
}
