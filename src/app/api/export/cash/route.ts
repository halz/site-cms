import { audit } from "@/lib/data/audit";
import { listCashEntries } from "@/lib/data/reports";
import { toCashCsv } from "@/lib/domain/csv";
import { csvResponse, exportRange } from "@/lib/domain/export-range";

// 収入・支出の調整。認証は proxy で実施済み
export async function GET(request: Request) {
  const range = exportRange(new URL(request.url).searchParams);
  if ("error" in range) return new Response(range.error, { status: 400 });
  const entries = await listCashEntries(range.from, range.to);
  await audit("export.cash", { targetType: "export", details: { from: range.from, to: range.to, entries: entries.length } });
  return csvResponse(toCashCsv(entries), `cash-${range.label}.csv`);
}
