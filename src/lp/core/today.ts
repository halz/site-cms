// 「表示するときの今日」(日本時間の日付)。純関数。
// 公開ページのデータは 60 秒キャッシュされ、期限が切れたあとの最初の 1 回は古い値のまま返る(unstable_cache の動き)。
// なので、日付で変わる表示(お知らせの「古くなったら隠す」)の「今日」は、キャッシュの中ではなく、表示のたびにキャッシュの外で決めて、データに重ねる。

/** 日本時間の日付(YYYY-MM-DD) */
export function jstToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}

/** キャッシュから返ったデータの「今日」を、いまの日本時間の日付に差し替える */
export function withToday<D extends { today: string }>(data: D, now: Date = new Date()): D {
  return { ...data, today: jstToday(now) };
}
