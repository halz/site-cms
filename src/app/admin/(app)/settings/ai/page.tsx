import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { isGodMode } from "@/lib/auth";
import { getAiSettings } from "@/lib/ai/settings";
import { countLpAiThisMonth } from "@/lib/data/ai-usage";
import { AI_FEATURES, AI_PROVIDERS, AI_SECRET_FIELDS, type AiProviderId, isProviderReady, maskSecret } from "@/lib/domain/ai";
import { isCmsMode } from "@/lib/app-mode";
import { getLpSettings } from "@/lp/public";
import { CredentialsForm, type CredentialsView, FeatureForm } from "./ai-forms";

export const metadata: Metadata = { title: "AI 連携" };

/** 設定 → AI 連携。AI の接続先(LLM プロバイダー)の認証情報と、機能ごとの接続先・モデル。オーナー(Godmode)だけが開ける */
export default async function AiSettingsPage() {
  if (!(await isGodMode())) redirect("/admin/settings");
  const [s, lp, usedThisMonth] = await Promise.all([getAiSettings(), getLpSettings(), countLpAiThisMonth()]);
  const env = { ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY };
  const ready = Object.fromEntries(AI_PROVIDERS.map((p) => [p, isProviderReady(s, p, env)])) as Record<AiProviderId, boolean>;

  // 秘密の値は画面に出さない(伏せ字だけ)
  const views = AI_PROVIDERS.map((p): CredentialsView => {
    const c = s.credentials[p] as Record<string, string | null>;
    const secrets = AI_SECRET_FIELDS[p] as string[];
    return {
      provider: p,
      ready: ready[p],
      values: Object.fromEntries(Object.entries(c).filter(([k]) => !secrets.includes(k))) as Record<string, string | null>,
      secrets: Object.fromEntries(secrets.map((k) => [k, maskSecret(c[k])])),
      envKey: p === "anthropic" && !c.apiKey && Boolean(env.ANTHROPIC_API_KEY),
    };
  });

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="AI 連携" back="/admin/settings" />
      <div className="space-y-2 text-[13px] leading-relaxed text-soft">
        <p>AI を使う機能ごとに、接続先（LLM プロバイダー）とモデルを選べます。接続先の API キーなどは下の「接続先の設定」で入力します。入力した値は伏せ字でだけ表示し、操作の記録にも残しません。</p>
        <p>AI に送るのは、その機能に必要な内容だけです（伝票の写真、LP の文章・店舗情報・メニューなど）。お客様の個人情報は送りません。</p>
      </div>

      <section className="space-y-3">
        <h2 className="section-title">機能ごとの接続先</h2>
        {/* 仕入伝票の読み取り(ocr)はサロンの管理画面だけ(CMS モードでは LP の AI 編集だけ) */}
        {AI_FEATURES.filter((f) => !isCmsMode() || f === "lp").map((f) => (
          <FeatureForm
            key={f}
            feature={f}
            config={s.features[f]}
            ready={ready}
            lp={f === "lp" ? { ...s.lpAi, lpEnabled: lp.enabled, usedThisMonth } : undefined}
          />
        ))}
        {!lp.enabled && (
          <p className="text-[12px] text-subtle">
            LP の AI 編集は、LP 作成の機能がオンのときだけ使えます（
            <Link href="/admin/settings/permissions" className="underline">
              設定 → 権限
            </Link>
            ）。
          </p>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="section-title">接続先の設定</h2>
        {views.map((v) => (
          <CredentialsForm key={v.provider} view={v} />
        ))}
      </section>
    </div>
  );
}
