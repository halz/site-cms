import { audit } from "@/lib/data/audit";
import { getSalesForExport } from "@/lib/data/reports";
import { toSalesCsv } from "@/lib/domain/csv";
import { csvResponse, exportRange } from "@/lib/domain/export-range";
import { apiGuard } from "@/lib/api-guard";

// 認証は proxy で実施済み
export async function GET(request: Request) {
  const off = await apiGuard("export"); // 設定 → API でオフなら 404
  if (off) return off;
  const range = exportRange(new URL(request.url).searchParams);
  if ("error" in range) return new Response(range.error, { status: 400 });
  const rows = await getSalesForExport(range.from, range.to);
  await audit("export.sales", { targetType: "export", details: { from: range.from, to: range.to, sales: rows.length } });
  const csv = toSalesCsv(
    rows.map((s) => ({
      date: s.date,
      saleId: s.id,
      customer: s.customer?.name ?? "",
      paymentMethod: s.paymentMethod,
      items: s.items,
    })),
  );
  return csvResponse(csv, `sales-${range.label}.csv`);
}
