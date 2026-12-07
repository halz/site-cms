import { audit } from "@/lib/data/audit";
import { getDailySummaries } from "@/lib/data/reports";
import { toDailyCsv } from "@/lib/domain/csv";
import { csvResponse, exportRange } from "@/lib/domain/export-range";
import { apiGuard } from "@/lib/api-guard";

// 日報(1 日 1 行)。認証は proxy で実施済み
export async function GET(request: Request) {
  const off = await apiGuard("export"); // 設定 → API でオフなら 404
  if (off) return off;
  const range = exportRange(new URL(request.url).searchParams);
  if ("error" in range) return new Response(range.error, { status: 400 });
  const days = await getDailySummaries(range.from, range.to);
  await audit("export.daily", { targetType: "export", details: { from: range.from, to: range.to, days: days.length } });
  return csvResponse(toDailyCsv(days), `daily-${range.label}.csv`);
}
