// 会計の明細: 割引(円 / %)の計算。画面とサーバーで同じ計算を使う

import type { SaleItemKind } from "@/db/schema";

export type DiscountMode = "yen" | "percent";

export type DraftItem = {
  kind: SaleItemKind;
  name: string;
  /** 施術・物販は金額、割引で mode = "yen" なら割引額(正の数で入れてよい) */
  amount: number;
  menuId?: number | null;
  /** 割引のみ: 円 か % か */
  mode?: DiscountMode;
  /** 割引のみ: % のときの割合(0〜100) */
  rate?: number;
};

export type ResolvedItem = { kind: SaleItemKind; name: string; amount: number; menuId: number | null };

export const MAX_PERCENT = 100;

/** % 表記を名前に付ける(すでに付いていれば付けない) */
function withRate(name: string, rate: number): string {
  const n = name.trim() || "割引";
  return /%|％/.test(n) ? n : `${n}（${rate}%）`;
}

/**
 * 明細を確定する。施術・物販はプラス、割引はマイナスにそろえ、% の割引は
 * 「施術 + 物販 − セット割」(=割引前の小計)に対する割合で計算する(1 円未満切り捨て)。
 * @param setSaving セット割の割引額の合計(正の数)
 */
export function resolveDiscounts(items: DraftItem[], setSaving = 0): { items: ResolvedItem[]; subtotal: number; discount: number; error?: string } {
  const subtotal = items.filter((i) => i.kind !== "discount").reduce((a, i) => a + Math.abs(Math.round(i.amount)), 0) - Math.max(0, setSaving);
  let discount = 0;
  const out: ResolvedItem[] = [];
  for (const i of items) {
    if (i.kind !== "discount") {
      out.push({ kind: i.kind, name: i.name.trim(), amount: Math.abs(Math.round(i.amount)), menuId: i.kind === "service" ? (i.menuId ?? null) : null });
      continue;
    }
    let value: number;
    let name = i.name.trim() || "割引";
    if (i.mode === "percent") {
      const rate = Number(i.rate);
      if (!Number.isFinite(rate) || rate <= 0 || rate > MAX_PERCENT) return { items: [], subtotal, discount: 0, error: "割引の % は 1〜100 で入力してください" };
      value = Math.floor((Math.max(0, subtotal) * rate) / 100);
      name = withRate(name, rate);
    } else {
      value = Math.abs(Math.round(i.amount));
    }
    if (value === 0) continue; // 0 円の割引行は保存しない
    discount += value;
    out.push({ kind: "discount", name, amount: -value, menuId: null });
  }
  if (discount > Math.max(0, subtotal)) return { items: [], subtotal, discount, error: "割引が合計を超えています" };
  return { items: out, subtotal, discount };
}
