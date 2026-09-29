import { getSalesForExport } from "@/lib/data/reports";
import { toSalesCsv } from "@/lib/domain/csv";
import { monthRange } from "@/lib/domain/time";

// 認証は proxy で実施済み
export async function GET(request: Request) {
  const month = new URL(request.url).searchParams.get("month") ?? "";
  if (!/^\d{4}-\d{2}$/.test(month)) return new Response("month=YYYY-MM を指定してください", { status: 400 });
  const { from, to } = monthRange(month);
  const rows = await getSalesForExport(from, to);
  const csv = toSalesCsv(
    rows.map((s) => ({
      date: s.date,
      saleId: s.id,
      customer: s.customer?.name ?? "",
      paymentMethod: s.paymentMethod,
      items: s.items,
    })),
  );
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="sales-${month}.csv"`,
    },
  });
}
