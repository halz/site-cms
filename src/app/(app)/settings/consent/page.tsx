import type { Metadata } from "next";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/components/ui";
import { getConsentSettings } from "@/lib/settings";
import { ConsentForm } from "./consent-form";

export const metadata: Metadata = { title: "同意書" };

export default async function ConsentSettingsPage() {
  await connection();
  const c = await getConsentSettings();
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="同意書（施術前の同意）" back="/settings" />
      <p className="text-[13px] leading-relaxed text-soft">
        カラーなどの施術前にお客様に確認してもらう文面です。対象のメニューを含む予約では、予約詳細のカルテに「同意書に署名してもらう」が出ます。
        お客様に端末を渡して署名してもらうと、署名時点の文面と署名画像がその予約のカルテに添付され、顧客詳細からも見られます。
      </p>
      <Section title="文面と対象メニュー">
        <ConsentForm c={c} />
      </Section>
    </div>
  );
}
