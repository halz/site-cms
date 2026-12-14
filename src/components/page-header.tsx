import Link from "next/link";
import { ChevronLeft } from "./icons";

/** 詳細画面などの見出し帯: 戻る + タイトル + 右側の操作 */
export function PageHeader({
  title,
  back,
  action,
  meta,
}: {
  title: string;
  back?: string;
  action?: React.ReactNode;
  meta?: React.ReactNode;
}) {
  // 幅 640 未満で右の操作があるとき(「ページの設定」など、ボタンが 2 つ)だけ、入らない操作を次の行の右端へ送る(折り返す)。タイトルが 0〜40px に潰れないように、最小 88px(「ページを作成」の 320 ではタイトルが 95px で 1 行に入る。最小が 96 だと 1px 足りず、折り返してしまう)。
  // 操作のない画面は、高さも下の余白も 1px も変えない(クラスを足さない)。操作が 1 行に入る画面(ページを作成など)も、1 行のまま
  const wrap = !!action;
  return (
    <div className={`mb-5 flex min-h-[30px] items-center gap-2 ${wrap ? "max-sm:flex-wrap" : ""}`}>
      {back && (
        <Link href={back} className="btn-icon max-sm:-m-1 max-sm:size-11" aria-label="戻る">
          <ChevronLeft />
        </Link>
      )}
      <h2 className={`min-w-0 truncate text-[16px] leading-none font-medium ${wrap ? "max-sm:min-w-[88px] max-sm:flex-1" : ""}`}>{title}</h2>
      {meta}
      <div className="ml-auto flex items-center gap-1.5">{action}</div>
    </div>
  );
}

/** 一覧画面のツールバー: 左に絞り込み・日付、右に主操作 */
export function Toolbar({ children, action }: { children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>
      {action && <div className="flex flex-wrap items-center gap-1.5">{action}</div>}
    </div>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p
      className="rounded-lg border px-3 py-2 text-[13px] leading-snug"
      style={{ color: "var(--tag-red-text)", background: "var(--tag-red-bg)", borderColor: "var(--tag-red-border)" }}
    >
      {message}
    </p>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-10 text-center text-[13px] text-subtle">{children}</p>;
}
