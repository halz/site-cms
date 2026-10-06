import { z } from "zod";
import type { ItemKind } from "@/db/schema";
import { ITEM_KIND_LABELS } from "./inventory";

/** RFC 4180 の CSV を2次元配列に(引用符内のカンマ・改行・"" に対応。空行は除く) */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/** Excel の Shift_JIS 保存にも対応: UTF-8 として不正なら Shift_JIS で読む */
export function decodeCsvBytes(buf: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("shift_jis").decode(buf);
  }
}

function cell(v: string | number | null | undefined): string {
  const s = v == null ? "" : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Excel で文字化けしないよう BOM 付き */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

// ---- 列の対応(日本語・英語どちらの見出しでも可) ----

type ColumnDef<K extends string> = Record<K, string[]>;

const ITEM_COLUMNS = {
  name: ["品名", "商品名", "名前", "name"],
  kind: ["種別", "kind"],
  category: ["カテゴリ", "カテゴリー", "分類", "category"],
  supplier: ["仕入先", "supplier"],
  barcode: ["バーコード", "jan", "janコード", "barcode"],
  sku: ["品番", "型番", "sku"],
  unit: ["単位", "unit"],
  contentAmount: ["内容量", "content"],
  contentUnit: ["内容量単位", "content_unit"],
  cost: ["仕入単価", "仕入値", "原価", "cost"],
  price: ["販売価格", "売価", "price"],
  reorderPoint: ["発注点", "reorder_point"],
  stock: ["在庫数", "在庫", "stock"],
  notes: ["メモ", "備考", "notes"],
} satisfies ColumnDef<string>;

const SUPPLIER_COLUMNS = {
  name: ["仕入先名", "仕入先", "会社名", "名前", "name"],
  contactName: ["担当者", "contact"],
  phone: ["電話", "電話番号", "tel", "phone"],
  email: ["メール", "メールアドレス", "email"],
  website: ["url", "ウェブサイト", "website"],
  address: ["住所", "address"],
  terms: ["取引条件", "支払条件", "terms"],
  notes: ["メモ", "備考", "notes"],
} satisfies ColumnDef<string>;

export const ITEM_TEMPLATE_HEADER = [
  "品名",
  "種別",
  "カテゴリ",
  "仕入先",
  "バーコード",
  "品番",
  "単位",
  "内容量",
  "内容量単位",
  "仕入単価",
  "販売価格",
  "発注点",
  "在庫数",
  "メモ",
];
export const SUPPLIER_TEMPLATE_HEADER = ["仕入先名", "担当者", "電話", "メール", "URL", "住所", "取引条件", "メモ"];

function headerIndex<K extends string>(header: string[], defs: ColumnDef<K>): Partial<Record<K, number>> {
  const norm = header.map((h) => h.normalize("NFKC").trim().toLowerCase());
  const out: Partial<Record<K, number>> = {};
  for (const [key, aliases] of Object.entries(defs) as [K, string[]][]) {
    const i = norm.findIndex((h) => aliases.includes(h));
    if (i >= 0) out[key] = i;
  }
  return out;
}

const text = z
  .string()
  .trim()
  .transform((v) => v || null);
const num = (label: string) =>
  z
    .string()
    .trim()
    .transform((v) => v.normalize("NFKC").replace(/[,¥円\s]/g, ""))
    .refine((v) => v === "" || !Number.isNaN(Number(v)), `${label}は数字で入力してください`)
    .transform((v) => (v === "" ? null : Number(v)));

function parseKind(v: string): ItemKind | null {
  const s = v.normalize("NFKC").trim();
  if (!s) return "material";
  for (const [k, label] of Object.entries(ITEM_KIND_LABELS) as [ItemKind, string][]) {
    if (s === k || s === label || label.includes(s)) return k;
  }
  if (["材料", "薬剤"].includes(s)) return "material";
  if (["店販", "物販", "商品"].includes(s)) return "retail";
  if (["備品", "消耗品"].includes(s)) return "supply";
  return null;
}

export type ImportedItem = {
  name: string;
  kind: ItemKind;
  category: string | null;
  supplier: string | null;
  barcode: string | null;
  sku: string | null;
  unit: string;
  contentAmount: number | null;
  contentUnit: string | null;
  cost: number;
  price: number | null;
  reorderPoint: number;
  stock: number | null;
  notes: string | null;
};

export type ImportedSupplier = {
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  terms: string | null;
  notes: string | null;
};

export type ImportResult<T> = { rows: { line: number; value: T }[]; errors: { line: number; message: string }[] };

function mapRows<K extends string, T>(
  csv: string[][],
  defs: ColumnDef<K>,
  build: (get: (k: K) => string) => { ok: true; value: T } | { ok: false; message: string },
): ImportResult<T> {
  const [header, ...body] = csv;
  if (!header) return { rows: [], errors: [{ line: 1, message: "CSV が空です" }] };
  const idx = headerIndex(header, defs);
  if (idx["name" as K] == null) return { rows: [], errors: [{ line: 1, message: "1行目に「品名」または「仕入先名」の見出しが必要です" }] };
  const result: ImportResult<T> = { rows: [], errors: [] };
  body.forEach((r, i) => {
    const line = i + 2; // 見出しが1行目
    const get = (k: K) => {
      const j = idx[k];
      return j == null ? "" : (r[j] ?? "");
    };
    const out = build(get);
    if (out.ok) result.rows.push({ line, value: out.value });
    else result.errors.push({ line, message: out.message });
  });
  return result;
}

const ItemRow = z.object({
  name: z.string().trim().min(1, "品名が空です"),
  category: text,
  supplier: text,
  barcode: text.transform((v) => (v ? v.normalize("NFKC").replace(/\s/g, "") : null)),
  sku: text,
  unit: text.transform((v) => v ?? "個"),
  contentAmount: num("内容量"),
  contentUnit: text,
  cost: num("仕入単価"),
  price: num("販売価格"),
  reorderPoint: num("発注点"),
  stock: num("在庫数"),
  notes: text,
});

export function mapItemRows(csv: string[][]): ImportResult<ImportedItem> {
  return mapRows(csv, ITEM_COLUMNS, (get) => {
    const kind = parseKind(get("kind"));
    if (!kind) return { ok: false, message: `種別「${get("kind")}」が不明です(施術材料・店販品・備品・消耗品)` };
    const p = ItemRow.safeParse({
      name: get("name"),
      category: get("category"),
      supplier: get("supplier"),
      barcode: get("barcode"),
      sku: get("sku"),
      unit: get("unit"),
      contentAmount: get("contentAmount"),
      contentUnit: get("contentUnit"),
      cost: get("cost"),
      price: get("price"),
      reorderPoint: get("reorderPoint"),
      stock: get("stock"),
      notes: get("notes"),
    });
    if (!p.success) return { ok: false, message: p.error.issues[0].message };
    const d = p.data;
    return {
      ok: true,
      value: {
        ...d,
        kind,
        cost: Math.round(d.cost ?? 0),
        price: d.price == null ? null : Math.round(d.price),
        reorderPoint: d.reorderPoint ?? 0,
      },
    };
  });
}

const SupplierRow = z.object({
  name: z.string().trim().min(1, "仕入先名が空です"),
  contactName: text,
  phone: text,
  email: text,
  website: text,
  address: text,
  terms: text,
  notes: text,
});

export function mapSupplierRows(csv: string[][]): ImportResult<ImportedSupplier> {
  return mapRows(csv, SUPPLIER_COLUMNS, (get) => {
    const p = SupplierRow.safeParse(Object.fromEntries(Object.keys(SUPPLIER_COLUMNS).map((k) => [k, get(k as keyof typeof SUPPLIER_COLUMNS)])));
    return p.success ? { ok: true, value: p.data } : { ok: false, message: p.error.issues[0].message };
  });
}
