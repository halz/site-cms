import { connection } from "next/server";
import type { Metadata } from "next";
import { Section, Tag } from "@/components/ui";
import type { MessageKind } from "@/db/schema";
import {
  generateMessageTasks,
  getPendingTasks,
  getRecentDoneTasks,
  MESSAGE_KIND_LABELS,
  type PendingTask,
} from "@/lib/data/messages";
import { formatDateJa, jstDate, minToHm } from "@/lib/domain/time";
import { listCustomersForPicker } from "@/lib/data/customers";
import { isLineMessagingReady } from "@/lib/data/line-messages";
import { chatManagerUrl } from "@/lib/domain/line-chat";
import { getChannels } from "@/lib/notify";
import { smsReadyError } from "@/lib/data/sms";
import { toSmsNumber } from "@/lib/domain/sms";
import { getBookingSettings, getSettings, getSmsSettings } from "@/lib/settings";
import { reopenTask } from "./actions";
import { PickLine } from "./pick-line";
import { TaskCard } from "./task-card";

export const metadata: Metadata = { title: "連絡" };

const KIND_HINTS: Record<MessageKind, string> = {
  reminder: "明日ご予約のお客様へ。無断キャンセルの予防に。",
  thanks: "昨日ご来店のお客様へのお礼。",
  revisit: "メニューごとの来店サイクルを過ぎ、次回予約がないお客様。",
  birthday: "今月がお誕生月のお客様。",
};

export default async function MessagesPage() {
  // DB の最新状態を毎回表示する(ビルド時に静的生成させない)
  await connection();
  const today = jstDate();
  await generateMessageTasks(today);
  const [pending, done, s, lineReady, picker, b, smsSettings] = await Promise.all([
    getPendingTasks(today),
    getRecentDoneTasks(),
    getSettings(),
    isLineMessagingReady(),
    listCustomersForPicker(),
    getBookingSettings(),
    getSmsSettings(),
  ]);
  const chatUrl = chatManagerUrl({ override: b.lineChatUrl, basicId: b.lineBasicId });
  const lineCustomers = picker.filter((c) => c.lineUserId).map(({ id, name, kana, phone }) => ({ id, name, kana, phone }));
  const channels = getChannels();
  const sms = channels.find((c) => c.id === "sms")!;
  const email = channels.find((c) => c.id === "email")!;
  const smsApiReady = !smsReadyError(smsSettings);

  const groups = (Object.keys(MESSAGE_KIND_LABELS) as MessageKind[]).map((kind) => ({
    kind,
    tasks: pending.filter((t) => t.kind === kind),
  }));

  const sub = (t: PendingTask) =>
    t.reservation ? `${formatDateJa(t.reservation.date)} ${minToHm(t.reservation.startMin)}` : formatDateJa(t.dueDate);

  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <p className="text-[13px] leading-relaxed text-soft">
        送る相手と文面は自動で用意されます。内容を確認してボタンを押すだけで送れます。文面は「設定 → 店舗・営業時間」の連絡文面テンプレートから変更できます。
      </p>

      <Section title="お客様を選んで LINE を送る">
        <div className="card">
          <PickLine options={lineCustomers} ready={lineReady} />
        </div>
      </Section>

      {pending.length === 0 && (
        <p className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-[13px] text-subtle">今日送る連絡はありません</p>
      )}

      {groups
        .filter((g) => g.tasks.length > 0)
        .map((g) => (
          <section key={g.kind} id={g.kind} className="scroll-mt-4">
            <div className="mb-2.5 flex items-center gap-2">
              <h2 className="text-[14px] leading-none font-medium">{MESSAGE_KIND_LABELS[g.kind]}</h2>
              <span className="count-badge">{g.tasks.length}</span>
              <span className="ml-1 truncate text-[12px] text-subtle">{KIND_HINTS[g.kind]}</span>
            </div>
            <ul className="list">
              {g.tasks.map((t) => {
                const subject = `【${s.shopName}】${MESSAGE_KIND_LABELS[t.kind]}`;
                return (
                  <TaskCard
                    key={t.id}
                    id={t.id}
                    customerId={t.customerId}
                    customerName={t.customer.name}
                    customerPicture={t.customer.linePictureUrl}
                    body={t.body}
                    sub={sub(t)}
                    smsHref={sms.available(t.customer) ? sms.link!(t.customer, t.body, subject) : null}
                    canSmsApi={smsApiReady && Boolean(toSmsNumber(t.customer.phone))}
                    mailHref={email.available(t.customer) ? email.link!(t.customer, t.body, subject) : null}
                    canAutoEmail={!!email.autoSend && email.available(t.customer)}
                    canLine={lineReady && !!t.customer.lineUserId}
                    chatUrl={b.chatReply && t.customer.lineUserId ? chatUrl : null}
                    pushDefault={b.noticeMode === "push"}
                  />
                );
              })}
            </ul>
          </section>
        ))}

      {done.length > 0 && (
        <Section title="最近の送信履歴">
          <ul className="list">
            {done.map((t) => (
              <li key={t.id} className="flex h-11 items-center gap-3 px-4 text-[14px]">
                <span className="min-w-0 flex-1 truncate">
                  {t.customer.name} 様 <span className="text-[12px] text-subtle">{MESSAGE_KIND_LABELS[t.kind]}</span>
                </span>
                {t.status === "sent" ? <Tag tone="green">送信済 {t.channel === "line" ? "LINE" : t.channel === "line-chat" ? "LINE チャット" : t.channel}</Tag> : <Tag>スキップ</Tag>}
                <form action={reopenTask.bind(null, t.id)}>
                  <button className="btn-ghost h-7 px-2.5 sm:h-6">戻す</button>
                </form>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
