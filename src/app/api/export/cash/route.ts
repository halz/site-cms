import { listCashEntries } from "@/lib/data/reports";
import { toCashCsv } from "@/lib/domain/csv";
import { csvResponse, exportRange } from "@/lib/domain/export-range";

// 収入・支出の調整。認証は proxy で実施済み
export async function GET(request: Request) {
  const range = exportRange(new URL(request.url).searchParams);
  if ("error" in range) return new Response(range.error, { status: 400 });
  return csvResponse(toCashCsv(await listCashEntries(range.from, range.to)), `cash-${range.label}.csv`);
}
