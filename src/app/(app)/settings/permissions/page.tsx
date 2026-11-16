import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { isGodMode } from "@/lib/auth";
import { getPermissionSettings, getSmsSettings } from "@/lib/settings";
import { FeatureToggles, PermissionsForm } from "./permissions-form";

export const metadata: Metadata = { title: "権限" };

/** 設定 → 権限。オーナー(Godmode)だけが開ける */
export default async function PermissionsPage() {
  if (!(await isGodMode())) redirect("/settings");
  const [p, sms] = await Promise.all([getPermissionSettings(), getSmsSettings()]);
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="権限" back="/settings" />
      <div className="space-y-2 text-[13px] leading-relaxed text-soft">
        <p>
          Godmode（オーナー専用のパスワードでのログイン）は、いつでもすべての操作ができます。ここでは、共通パスワードでログインしたスタッフに許可する操作を選びます。
        </p>
        <p>修正・削除は、誰が行っても「会計の履歴」に残ります。会計の履歴（変更前後・削除した会計・修正回数）を見られるのは Godmode だけです。</p>
      </div>
      <FeatureToggles smsEnabled={sms.enabled} />
      <PermissionsForm p={p} />
    </div>
  );
}
