import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { isGodMode } from "@/lib/auth";
import { API_SWITCHES } from "@/lib/domain/api-switches";
import { getApiSwitches } from "@/lib/settings";
import { ApiSwitchesForm } from "./api-switches-form";

export const metadata: Metadata = { title: "API" };

/** 設定 → API。オーナー(Godmode)だけが開ける。既定はすべてオフ */
export default async function ApiSettingsPage() {
  await connection();
  if (!(await isGodMode())) redirect("/admin/settings");
  const switches = await getApiSwitches();
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="API" back="/admin/settings" />
      <p className="text-[13px] leading-relaxed text-soft">
        API ごとに、使うかどうかを選びます。はじめはすべてオフです。オフの API を呼ぶと「見つかりません（404）」を返します。Instagram・Google の接続、毎朝の定期処理、ファビコン、監査ログの CSV は、いつも使えます。
      </p>
      <ApiSwitchesForm switches={switches} items={API_SWITCHES} />
    </div>
  );
}
