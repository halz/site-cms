import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { isGodMode } from "@/lib/auth";
import { getPermissionSettings } from "@/lib/settings";
import { PermissionsForm } from "./permissions-form";

export const metadata: Metadata = { title: "権限" };

/** 設定 → 権限。オーナー(Godmode)だけが開ける */
export default async function PermissionsPage() {
  if (!(await isGodMode())) redirect("/admin/settings");
  const p = await getPermissionSettings();
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="権限" back="/admin/settings" />
      <p className="text-[13px] leading-relaxed text-soft">
        オーナー（オーナー用のパスワードでのログイン）は、いつでもすべての操作ができます。ここでは、共通パスワードでログインしたスタッフに許可する操作を選びます。
      </p>
      <PermissionsForm p={p} cms />
    </div>
  );
}
