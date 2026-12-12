import Link from "next/link";

/**
 * LP の一覧にページが 1 つも無いときの案内カード(入口)。かんたん開設(主)と、見本から作る(従)の 2 つ。
 * ai = AI が使える(P11b): 説明を、AI に材料を渡す案内にする。使えないときは、これまでの説明のまま。
 * 編集の権限が無い人には、ボタンの代わりに権限の案内だけを出す。表示だけの部品(データも状態も持たない)
 */
export function EmptyEntry({ canEdit, ai = false }: { canEdit: boolean; ai?: boolean }) {
  return (
    <section aria-labelledby="lp-empty-h" className="card flex flex-col items-start gap-3 p-5" data-testid="lp-empty-entry">
      <p id="lp-empty-h" className="text-[12px] font-medium text-soft">
        はじめてのページ
      </p>
      <p className="text-[16px] leading-snug font-semibold">まだページがありません。お店の材料から、下書きを作りましょう。</p>
      <p className="max-w-xl text-[13px] leading-relaxed text-soft" data-testid="lp-empty-text">
        {ai
          ? "お店の種類と雰囲気を選び、紹介文や写真を渡すと、公開できる形の下書きができます。書かれていないこと(数字・住所・電話など)は作らず、空のまま残します。"
          : "お店の種類と雰囲気を選ぶと、見本の文と店舗情報が入った下書きができます。見本の文は、お店の内容に書き換えてから公開します。"}
      </p>
      {canEdit ? (
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/lp/setup" className="btn-primary h-11! px-5! text-[14px]!">
            かんたん開設で作る
          </Link>
          <Link href="/admin/lp/new" className="btn-secondary h-11! px-5! text-[14px]!">
            見本から作る
          </Link>
        </div>
      ) : (
        <p className="text-[12px] text-subtle">ページを作る権限がありません</p>
      )}
    </section>
  );
}
