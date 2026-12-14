// 「表示するときの今日」(日本時間の日付)。純関数。
// 公開ページのデータは 60 秒キャッシュされ、期限が切れたあとの最初の 1 回は古い値のまま返る(unstable_cache の動き)。
// なので、日付で変わる表示(お知らせの「古くなったら隠す」)の「今日」は、キャッシュの中ではなく、表示のたびにキャッシュの外で決めて、データに重ねる。

/** 日本時間の日付(YYYY-MM-DD) */
export function jstToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}

type Dated = { startDate: string | null; endDate: string | null };

/** 期間(開始日・終了日。どちらも日を含む。無ければ制限なし)に今日が入っているか */
export function inPeriod(p: Dated, today: string): boolean {
  return (!p.startDate || p.startDate <= today) && (!p.endDate || today <= p.endDate);
}

/**
 * キャッシュから返ったデータの「今日」を、いまの日本時間の日付に差し替える。
 * プロモーションも、表示のたびに今日の期間で見直す(期間が終わったものは、作り直しを待たずに出さない)
 */
export function withToday<D extends { today: string; promotions?: Dated[] }>(data: D, now: Date = new Date()): D {
  const today = jstToday(now);
  return data.promotions ? { ...data, today, promotions: data.promotions.filter((p) => inPeriod(p, today)) } : { ...data, today };
}
