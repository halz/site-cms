import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMember, safeBookPath } from "@/lib/member";
import { getBookingSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "ログイン" };

const ERRORS: Record<string, string> = {
  cancelled: "LINE でのログインがキャンセルされました",
  state: "ログインの有効期限が切れました。もう一度お試しください",
  token: "LINE でのログインに失敗しました。もう一度お試しください",
  setup: "現在 LINE ログインを準備中です。お手数ですがお電話でご予約ください",
};

export default async function BookLoginPage({ searchParams }: PageProps<"/book/login">) {
  const sp = await searchParams;
  const next = safeBookPath(typeof sp.next === "string" ? sp.next : null);
  const [member, b] = await Promise.all([getMember(), getBookingSettings()]);
  if (member) redirect(next);
  const error = typeof sp.error === "string" ? ERRORS[sp.error] : undefined;
  const ready = Boolean(b.lineChannelId && b.lineChannelSecret);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight">LINE でログイン</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-soft">
          ご予約には LINE でのログインが必要です。会員登録やパスワードは不要で、次回からはご予約の確認・キャンセルもできます。
          LINE のお名前とプロフィール画像だけを受け取り、トークの内容や友だちは見られません。
        </p>
      </div>
      {error && <p className="banner-warning">{error}</p>}
      {ready ? (
        <a
          href={`/api/auth/line/login?next=${encodeURIComponent(next)}`}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#06C755] text-[15px] font-semibold text-white hover:bg-[#05b34c]"
        >
          LINE でログイン
        </a>
      ) : (
        <p className="card text-center text-[14px] text-soft">{ERRORS.setup}</p>
      )}
      {process.env.NODE_ENV === "development" && (
        <a href={`/api/auth/line/dev?next=${encodeURIComponent(next)}`} className="btn-ghost w-full">
          開発用ログイン（next dev のみ）
        </a>
      )}
    </div>
  );
}
