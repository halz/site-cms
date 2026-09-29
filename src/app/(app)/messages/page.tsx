import { connection } from "next/server";
import type { Metadata } from "next";
import { Empty } from "@/components/page-header";
import type { MessageKind } from "@/db/schema";
import {
  generateMessageTasks,
  getPendingTasks,
  getRecentDoneTasks,
  MESSAGE_KIND_LABELS,
  type PendingTask,
} from "@/lib/data/messages";
import { formatDateJa, jstDate, minToHm } from "@/lib/domain/time";
import { getChannels } from "@/lib/notify";
import { getSettings } from "@/lib/settings";
import { reopenTask } from "./actions";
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
  const [pending, done, s] = await Promise.all([getPendingTasks(today), getRecentDoneTasks(), getSettings()]);
  const channels = getChannels();
  const sms = channels.find((c) => c.id === "sms")!;
  const email = channels.find((c) => c.id === "email")!;

  const groups = (Object.keys(MESSAGE_KIND_LABELS) as MessageKind[]).map((kind) => ({
    kind,
    tasks: pending.filter((t) => t.kind === kind),
  }));

  const sub = (t: PendingTask) =>
    t.reservation ? `${formatDateJa(t.reservation.date)} ${minToHm(t.reservation.startMin)}` : formatDateJa(t.dueDate);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">連絡</h1>
        <p className="mt-1 text-xs text-muted">
          送る相手と文面は自動で用意されます。内容を確認してボタンを押すだけで送れます。文面は設定から変更できます。
        </p>
      </div>

      {pending.length === 0 && <Empty>今日送る連絡はありません 🎉</Empty>}

      {groups
        .filter((g) => g.tasks.length > 0)
        .map((g) => (
          <section key={g.kind} id={g.kind} className="scroll-mt-16">
            <h2 className="text-base font-bold">
              {MESSAGE_KIND_LABELS[g.kind]}
              <span className="chip ml-2 bg-accent-soft text-accent">{g.tasks.length}件</span>
            </h2>
            <p className="mb-2 text-xs text-muted">{KIND_HINTS[g.kind]}</p>
            <ul className="space-y-3">
              {g.tasks.map((t) => {
                const subject = `【${s.shopName}】${MESSAGE_KIND_LABELS[t.kind]}`;
                return (
                  <TaskCard
                    key={t.id}
                    id={t.id}
                    customerId={t.customerId}
                    customerName={t.customer.name}
                    body={t.body}
                    sub={sub(t)}
                    smsHref={sms.available(t.customer) ? sms.link!(t.customer, t.body, subject) : null}
                    mailHref={email.available(t.customer) ? email.link!(t.customer, t.body, subject) : null}
                    canAutoEmail={!!email.autoSend && email.available(t.customer)}
                  />
                );
              })}
            </ul>
          </section>
        ))}

      {done.length > 0 && (
        <section>
          <h2 className="section-title">最近の送信履歴</h2>
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface text-sm">
            {done.map((t) => (
              <li key={t.id} className="flex items-center gap-2 px-4 py-2">
                <span className="flex-1 truncate">
                  {t.customer.name} 様 <span className="text-xs text-muted">{MESSAGE_KIND_LABELS[t.kind]}</span>
                </span>
                <span className="text-xs text-muted">{t.status === "sent" ? `送信済(${t.channel})` : "スキップ"}</span>
                <form action={reopenTask.bind(null, t.id)}>
                  <button className="text-xs text-accent underline">戻す</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
