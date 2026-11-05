import { getDailySummaries } from "@/lib/data/reports";
import { toDailyCsv } from "@/lib/domain/csv";
import { csvResponse, exportRange } from "@/lib/domain/export-range";

// 日報(1 日 1 行)。認証は proxy で実施済み
export async function GET(request: Request) {
  const range = exportRange(new URL(request.url).searchParams);
  if ("error" in range) return new Response(range.error, { status: 400 });
  return csvResponse(toDailyCsv(await getDailySummaries(range.from, range.to)), `daily-${range.label}.csv`);
}
