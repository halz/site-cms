import type { Metadata } from "next";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { getBookingSettings } from "@/lib/settings";
import { QuestionsEditor } from "./questions-editor";

export const metadata: Metadata = { title: "事前アンケート" };

/** Web 予約フォームの事前アンケート(カウンセリングシート)を編集する */
export default async function QuestionsPage() {
  await connection();
  const b = await getBookingSettings();
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="事前アンケート（カウンセリングシート）" back="/admin/settings/booking" />
      <p className="text-[13px] leading-relaxed text-soft">
        Web 予約の「お客様情報・ご要望」で聞く質問です。質問の追加・並べ替え・削除ができ、回答は予約詳細の「内容」に出ます。
        「ご要望・ご相談」と参考画像は固定で、この下に表示されます。
      </p>
      <QuestionsEditor initial={b.questions} />
    </div>
  );
}
