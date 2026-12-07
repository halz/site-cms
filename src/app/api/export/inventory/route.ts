import { connection } from "next/server";
import { audit } from "@/lib/data/audit";
import { getPurchaseLines, listItems, listSuppliers } from "@/lib/data/inventory";
import { ITEM_TEMPLATE_HEADER, SUPPLIER_TEMPLATE_HEADER, toCsv } from "@/lib/domain/csv-import";
import { ITEM_KIND_LABELS, qty, stockValue } from "@/lib/domain/inventory";
import { isValidDate, jstDate } from "@/lib/domain/time";
import { apiGuard } from "@/lib/api-guard";

// 認証は proxy で実施済み
export async function GET(request: Request) {
  const off = await apiGuard("export"); // 設定 → API でオフなら 404
  if (off) return off;
  await connection();
  const sp = new URL(request.url).searchParams;
  const type = sp.get("type") ?? "items";
  const today = jstDate();
  let rows: (string | number | null)[][];
  let name: string;

  switch (type) {
    case "items-template":
      name = "items-template";
      rows = [ITEM_TEMPLATE_HEADER, ["アディクシー 8 サファイア", "施術材料", "カラー剤", "ABC美容商事", "4900000000000", "", "本", 80, "g", 1100, "", 2, 3, ""]];
      break;
    case "suppliers-template":
      name = "suppliers-template";
      rows = [SUPPLIER_TEMPLATE_HEADER, ["ABC美容商事", "山田", "03-0000-0000", "order@example.com", "", "", "月末締め翌月末払い", ""]];
      break;
    case "items": {
      name = `items-${today}`;
      const items = await listItems({ includeInactive: true });
      rows = [
        [...ITEM_TEMPLATE_HEADER, "在庫金額", "使用中"],
        ...items.map((i) => [
          i.name,
          ITEM_KIND_LABELS[i.kind],
          i.categoryName,
          i.supplierName,
          i.barcode,
          i.sku,
          i.unit,
          i.contentAmount,
          i.contentUnit,
          i.cost,
          i.price,
          i.reorderPoint,
          qty(i.stock),
          i.notes,
          stockValue(i),
          i.active ? "○" : "",
        ]),
      ];
      break;
    }
    case "suppliers": {
      name = `suppliers-${today}`;
      const sups = await listSuppliers();
      rows = [
        SUPPLIER_TEMPLATE_HEADER,
        ...sups.map((s) => [s.name, s.contactName, s.phone, s.email, s.website, s.address, s.terms, s.notes]),
      ];
      break;
    }
    case "purchases": {
      const from = sp.get("from") ?? "";
      const to = sp.get("to") ?? "";
      if (!isValidDate(from) || !isValidDate(to)) return new Response("from / to=YYYY-MM-DD を指定してください", { status: 400 });
      name = `purchases-${from}_${to}`;
      const lines = await getPurchaseLines(from, to);
      rows = [
        ["購入日", "伝票ID", "伝票番号", "仕入先", "品名", "種別", "カテゴリ", "数量", "単価", "金額"],
        ...lines.map((l) => [
          l.date,
          l.slipId,
          l.slipNo,
          l.supplierName,
          l.name,
          l.itemKind ? ITEM_KIND_LABELS[l.itemKind] : "",
          l.categoryName,
          qty(l.quantity),
          l.unitCost,
          l.amount,
        ]),
      ];
      break;
    }
    default:
      return new Response("type が不正です", { status: 400 });
  }

  await audit("export.inventory", { targetType: "export", details: { type, rows: rows.length - 1, ...(type === "purchases" ? { from: sp.get("from"), to: sp.get("to") } : {}) } });
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}.csv"`,
    },
  });
}
