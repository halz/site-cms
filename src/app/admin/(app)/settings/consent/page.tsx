import type { Metadata } from "next";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/components/ui";
import { getActiveMenus } from "@/lib/data/menus";
import { getConsentSettings } from "@/lib/settings";
import { ConsentTypesEditor } from "./consent-form";

export const metadata: Metadata = { title: "同意書" };

export default async function ConsentSettingsPage() {
  await connection();
  const [c, menus] = await Promise.all([getConsentSettings(), getActiveMenus()]);
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="同意書（施術前の同意）" back="/admin/settings" />
      <p className="text-[13px] leading-relaxed text-soft">
        カラー・パーマなど、施術前にお客様に確認してもらう文面を種類ごとに作り、必要なメニューを紐付けます。
        紐付けたメニューを含む予約では、予約詳細のカルテと会計画面に未署名の注意が出ます。お客様に端末を渡して署名してもらうと、署名時点の文面と署名画像がその予約のカルテに添付されます。
      </p>
      <Section title="同意書の種類">
        <ConsentTypesEditor initial={c.types} menus={menus.map((m) => ({ id: m.id, name: m.name, category: m.category }))} />
      </Section>
    </div>
  );
}
