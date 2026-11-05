import { isValidDate, monthRange } from "./time";

/** 書き出しの期間: ?from=&to=(YYYY-MM-DD)か ?month=YYYY-MM。最大 1 年 */
export function exportRange(sp: URLSearchParams): { from: string; to: string; label: string } | { error: string } {
  const month = sp.get("month");
  if (month) {
    if (!/^\d{4}-\d{2}$/.test(month)) return { error: "month=YYYY-MM を指定してください" };
    return { ...monthRange(month), label: month };
  }
  const from = sp.get("from");
  const to = sp.get("to");
  if (!isValidDate(from) || !isValidDate(to)) return { error: "from=YYYY-MM-DD と to=YYYY-MM-DD を指定してください" };
  if (from > to) return { error: "開始日が終了日より後になっています" };
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
  if (days > 366) return { error: "期間は 1 年以内にしてください" };
  return { from, to, label: from === to ? from : `${from}_${to}` };
}

export function csvResponse(csv: string, filename: string): Response {
  return new Response(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"` },
  });
}
