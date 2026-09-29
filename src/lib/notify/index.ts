// 送信チャネルの抽象。
// 今は「端末のSMSアプリを開くリンク」「メール(Resend設定時は自動送信)」「文面コピー」の半自動運用。
// LINE Messaging API を導入したら、ここに line チャネル(autoSend 実装)を追加するだけで送信キューから自動送信できる。

export type Recipient = { name: string; phone: string | null; email: string | null };

export type NotificationChannel = {
  id: "sms" | "email" | "line";
  label: string;
  /** 送信先があるか */
  available(to: Recipient): boolean;
  /** 端末アプリを開くリンク(半自動) */
  link?(to: Recipient, body: string, subject: string): string;
  /** サーバーから自動送信(設定済みの場合のみ) */
  autoSend?(to: Recipient, body: string, subject: string): Promise<void>;
};

export function normalizePhone(phone: string): string {
  return phone.replace(/[^0-9+]/g, "");
}

export const smsChannel: NotificationChannel = {
  id: "sms",
  label: "SMS",
  available: (to) => !!to.phone,
  // iOS / Android どちらでも本文が入る書式
  link: (to, body) => `sms:${normalizePhone(to.phone!)}?&body=${encodeURIComponent(body)}`,
};

export function emailChannel(opts: { apiKey?: string; from?: string }): NotificationChannel {
  const { apiKey, from } = opts;
  return {
    id: "email",
    label: "メール",
    available: (to) => !!to.email,
    link: (to, body, subject) =>
      `mailto:${to.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    autoSend:
      apiKey && from
        ? async (to, body, subject) => {
            const res = await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
              body: JSON.stringify({ from, to: [to.email], subject, text: body }),
            });
            if (!res.ok) throw new Error(`メール送信に失敗しました (${res.status}): ${await res.text()}`);
          }
        : undefined,
  };
}

export function getChannels(): NotificationChannel[] {
  return [
    smsChannel,
    emailChannel({ apiKey: process.env.RESEND_API_KEY, from: process.env.MAIL_FROM }),
  ];
}
