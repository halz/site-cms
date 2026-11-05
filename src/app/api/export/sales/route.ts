import { getSalesForExport } from "@/lib/data/reports";
import { toSalesCsv } from "@/lib/domain/csv";
import { csvResponse, exportRange } from "@/lib/domain/export-range";

// 認証は proxy で実施済み
export async function GET(request: Request) {
  const range = exportRange(new URL(request.url).searchParams);
  if ("error" in range) return new Response(range.error, { status: 400 });
  const rows = await getSalesForExport(range.from, range.to);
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
