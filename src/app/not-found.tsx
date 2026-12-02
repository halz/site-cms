import Link from "next/link";
import { CMS_HOME, isCmsMode } from "@/lib/app-mode";

/** どのページにも当たらない URL(お客様向けページを含む)。アプリの色で表示する */
export default function NotFound() {
  // CMS モード(サイトの管理画面)には Web 予約が無いので、管理画面(LP 作成)へのボタンだけ
  const cms = isCmsMode();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 text-center text-foreground">
      <p className="text-[40px] leading-none font-semibold text-subtle tabular-nums">404</p>
      <h1 className="mt-3 text-[17px] font-medium">ページが見つかりません</h1>
      <p className="mt-2 text-[13px] leading-relaxed text-soft">URL が間違っているか、ページが削除された可能性があります。</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Link href={cms ? CMS_HOME : "/admin"} className="btn-primary">
          管理画面へ
        </Link>
        {!cms && (
          <Link href="/book" className="btn-secondary">
            Web 予約へ
          </Link>
        )}
      </div>
    </main>
  );
}
