/** ページを削除する前の確認の文(一覧・詳細・編集画面で同じ文を使う)。published = 公開中か / inNav = 公開中でナビにも出ているか */
export function deleteConfirmText({ published, inNav }: { published: boolean; inNav: boolean }): string {
  return `この LP を削除しますか？\n${published ? "公開中のページも見られなくなります。" : ""}${inNav ? "ナビにも出ているページです。ナビからも外れます。\n" : ""}元に戻せません。`;
}
