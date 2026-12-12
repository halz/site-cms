/**
 * ページを削除する前の確認の文(一覧・詳細・編集画面で同じ文を使う。文ごとに改行する)。
 * title = ページの名前(空なら「このページ」)/ published = 公開中か / inNav = 公開中でナビにも出ているか
 */
export function deleteConfirmText({ title, published, inNav }: { title: string; published: boolean; inNav: boolean }): string {
  const name = title.trim();
  return [
    name ? `「${name}」を削除しますか？` : "このページを削除しますか？",
    published ? "公開中のページも見られなくなります。" : null,
    inNav ? "ナビにも出ているページです。ナビからも外れます。" : null,
    "元に戻せません。",
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}
