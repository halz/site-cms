import { connection } from "next/server";
import { asc } from "drizzle-orm";
import { db } from "@/db/client";
import { audit } from "@/lib/data/audit";
import { customers } from "@/db/schema";
import { CUSTOMER_TEMPLATE_HEADER, toCsv } from "@/lib/domain/csv-import";
import { jstDate } from "@/lib/domain/time";
import { apiGuard } from "@/lib/api-guard";

// 認証は proxy で実施済み
export async function GET(request: Request) {
  const off = await apiGuard("export"); // 設定 → API でオフなら 404
  if (off) return off;
  await connection();
  const type = new URL(request.url).searchParams.get("type") ?? "customers";
  let rows: (string | number | null)[][];
  let name: string;
  if (type === "template") {
    name = "customers-template";
    rows = [CUSTOMER_TEMPLATE_HEADER, ["山田 花子", "ヤマダ ハナコ", "090-1234-5678", "", "1990/1/2", "紹介", "猫アレルギー"]];
  } else {
    name = `customers-${jstDate()}`;
    const list = await db.select().from(customers).orderBy(asc(customers.kana), asc(customers.name));
    rows = [CUSTOMER_TEMPLATE_HEADER, ...list.map((c) => [c.name, c.kana, c.phone, c.email, c.birthday, c.source, c.notes])];
  }
  await audit("export.customers", { targetType: "export", details: { type, rows: rows.length - 1 } });
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}.csv"`,
    },
  });
}
