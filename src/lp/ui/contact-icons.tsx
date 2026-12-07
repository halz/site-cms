// 連絡手段のアイコン(電話・LINE・予約・メール・Instagram・リンク)。文字のラベルと一緒に使う(アイコンだけにしない)。
// フックは使わない(サーバーでもブラウザでも描ける)
import type { ContactKind } from "@/lp/core/doc";

const svg = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export function ContactIcon({ kind, className = "size-5" }: { kind: ContactKind; className?: string }) {
  switch (kind) {
    case "tel":
      return (
        <svg {...svg} className={className}>
          <path d="M5 4h3l1.5 4-2 1.2a11 11 0 0 0 5.3 5.3L14 12.5l4 1.5v3a2 2 0 0 1-2.2 2A16 16 0 0 1 3 6.2 2 2 0 0 1 5 4z" />
        </svg>
      );
    case "line":
      return (
        <svg {...svg} className={className}>
          <path d="M12 4C7.6 4 4 6.9 4 10.5c0 2.2 1.4 4.2 3.5 5.4-.1.9-.4 2-.9 2.9 1.6-.2 3-.9 4-1.7.4.1.9.1 1.4.1 4.4 0 8-2.9 8-6.5S16.4 4 12 4z" />
          <path d="M9 9.5v3h2M13 9.5v3M15.5 12.5v-3l2 3v-3" />
        </svg>
      );
    case "booking":
      return (
        <svg {...svg} className={className}>
          <rect x="4" y="5.5" width="16" height="14" rx="2.5" />
          <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M9 14.5l2 2 4-4" />
        </svg>
      );
    case "mail":
      return (
        <svg {...svg} className={className}>
          <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
          <path d="M4 7.5l8 6 8-6" />
        </svg>
      );
    case "instagram":
      return (
        <svg {...svg} className={className}>
          <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.2" cy="6.8" r="0.6" fill="currentColor" />
        </svg>
      );
    default:
      return (
        <svg {...svg} className={className}>
          <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
          <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
        </svg>
      );
  }
}

/** ボタンの動詞(手段の名前とは別に、押すとどうなるか) */
export const CONTACT_ACTIONS: Record<ContactKind, string> = { tel: "電話をかける", line: "LINE で相談する", booking: "予約する", mail: "メールを送る", instagram: "Instagram を見る", url: "開く" };
