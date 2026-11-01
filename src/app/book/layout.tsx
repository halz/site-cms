import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getMember } from "@/lib/member";
import { getBookingSettings, getSettings } from "@/lib/settings";
import { LiffProvider } from "./liff-provider";

export const metadata: Metadata = {
  title: { default: "Web 予約", template: "%s | Web 予約" },
};

/** お客様向けの予約ページ(管理画面のメニューは出さない) */
export default async function BookLayout({ children }: LayoutProps<"/book">) {
  await connection();
  const [s, member, b] = await Promise.all([
    getSettings(),
    getMember(),
    getBookingSettings(),
  ]);
  return (
    <LiffProvider liffId={b.liffId} loggedIn={Boolean(member)}>
      <div className="min-h-dvh bg-background">
        <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-xl items-center gap-3 px-4">
            <Link
              href="/book"
              className="min-w-0 flex-1 truncate text-[16px] font-semibold tracking-tight"
            >
              {s.shopName}
            </Link>
            {member ? (
              <Link href="/book/mypage" className="btn-secondary">
                マイページ
              </Link>
            ) : (
              <Link href="/book/login?next=/book/mypage" className="btn-ghost">
                ログイン
              </Link>
            )}
          </div>
        </header>
        <main className="mx-auto max-w-xl px-4 pt-5 pb-28">{children}</main>
        <footer className="mx-auto max-w-xl px-4 pb-8 text-center text-[12px] text-subtle">
          {s.shopName}
          {s.shopPhone && (
            <>
              {" "}
              ・ お電話{" "}
              <a href={`tel:${s.shopPhone}`} className="tabular-nums underline">
                {s.shopPhone}
              </a>
            </>
          )}
        </footer>
      </div>
    </LiffProvider>
  );
}
