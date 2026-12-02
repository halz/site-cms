import Link from "next/link";

/** 管理画面で見つからないページ(削除・まとめた後の古いリンクなど)。サイドバー・ヘッダーはそのまま */
export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <p className="text-[40px] leading-none font-semibold text-subtle tabular-nums">404</p>
      <h2 className="mt-3 text-[17px] font-medium">ページが見つかりません</h2>
      <p className="mt-2 text-[13px] leading-relaxed text-soft">
        削除された、またはまとめられた可能性があります。
        <br />
        古いタブやブックマークから開いた場合は、一覧から開き直してください。
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Link href="/admin" className="btn-primary">
          ダッシュボードへ
        </Link>
        <Link href="/admin/reservations" className="btn-secondary">
          予約一覧へ
        </Link>
      </div>
    </div>
  );
}
