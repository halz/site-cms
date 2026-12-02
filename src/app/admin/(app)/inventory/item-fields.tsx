"use client";

import { useState } from "react";
import { BarcodeScanner } from "@/components/barcode-scanner";
import { ScanIcon } from "@/components/icons";
import { ITEM_KINDS, type ItemKind } from "@/db/schema";
import { ITEM_KIND_LABELS } from "@/lib/domain/inventory";

export type Option = { id: number; name: string };
export type ItemDefaults = {
  name?: string;
  kind?: ItemKind;
  categoryId?: number | null;
  supplierId?: number | null;
  barcode?: string | null;
  sku?: string | null;
  unit?: string;
  contentAmount?: number | null;
  contentUnit?: string | null;
  cost?: number;
  price?: number | null;
  reorderPoint?: number;
  notes?: string | null;
  discountExempt?: boolean;
};

const UNITS = ["個", "本", "箱", "袋", "枚", "セット", "パック", "缶"];
const CONTENT_UNITS = ["g", "ml", "枚", "回"];

/** 品目の入力欄(通常の登録画面と、棚卸し・伝票からの簡易作成で共用) */
export function ItemFields({
  item,
  categories,
  suppliers,
  showStock = false,
  compact = false,
}: {
  item?: ItemDefaults;
  categories: Option[];
  suppliers: Option[];
  showStock?: boolean;
  compact?: boolean;
}) {
  const [barcode, setBarcode] = useState(item?.barcode ?? "");
  const [scanning, setScanning] = useState(false);
  const [kind, setKind] = useState<ItemKind>(item?.kind ?? "material");

  return (
    <>
      <div>
        <label className="label" htmlFor="item-name">品名 *</label>
        <input id="item-name" name="name" className="field" defaultValue={item?.name ?? ""} placeholder="例: アディクシー 8 サファイア" required />
      </div>

      <fieldset>
        <legend className="label">種別</legend>
        <div className="grid grid-cols-3 gap-1.5">
          {ITEM_KINDS.map((k) => (
            <label key={k} className="choice px-1.5 text-center">
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
              {ITEM_KIND_LABELS[k]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="item-category">カテゴリ</label>
          <select id="item-category" name="categoryId" className="field" defaultValue={item?.categoryId ?? ""}>
            <option value="">未分類</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="item-supplier">主な仕入先</label>
          <select id="item-supplier" name="supplierId" className="field" defaultValue={item?.supplierId ?? ""}>
            <option value="">—</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className={compact ? "" : "grid gap-3 sm:grid-cols-[1fr_12rem]"}>
        <div>
          <label className="label" htmlFor="item-barcode">バーコード(JAN)</label>
          <div className="flex gap-1.5">
            <input
              id="item-barcode"
              name="barcode"
              className="field tabular-nums"
              inputMode="numeric"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="カメラで読み取り or 手入力"
            />
            <button type="button" className="btn-secondary h-auto min-h-9 shrink-0" onClick={() => setScanning(true)}>
              <ScanIcon />
              読み取り
            </button>
          </div>
        </div>
        {!compact && (
          <div>
            <label className="label" htmlFor="item-sku">品番</label>
            <input id="item-sku" name="sku" className="field" defaultValue={item?.sku ?? ""} />
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="label" htmlFor="item-unit">数える単位</label>
          <input id="item-unit" name="unit" className="field" list="unit-options" defaultValue={item?.unit ?? "個"} required />
          <datalist id="unit-options">
            {UNITS.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </div>
        <div>
          <label className="label" htmlFor="item-content">内容量</label>
          <input
            id="item-content"
            name="contentAmount"
            className="field tabular-nums"
            inputMode="decimal"
            defaultValue={item?.contentAmount ?? ""}
            placeholder="80"
          />
        </div>
        <div>
          <label className="label" htmlFor="item-content-unit">内容量の単位</label>
          <input id="item-content-unit" name="contentUnit" className="field" list="content-unit-options" defaultValue={item?.contentUnit ?? ""} placeholder="g" />
          <datalist id="content-unit-options">
            {CONTENT_UNITS.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </div>
      </div>
      {!compact && (
        <p className="-mt-1 text-[12px] leading-relaxed text-subtle">
          内容量を入れると、メニュー原価を「カラー剤 40g」のように使用量で計算できます(例: 1本 = 80g)。
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <label className="label" htmlFor="item-cost">仕入単価(円)</label>
          <input id="item-cost" name="cost" className="field tabular-nums" inputMode="numeric" defaultValue={item?.cost ?? ""} placeholder="0" />
        </div>
        {(kind === "retail" || !compact) && (
          <div>
            <label className="label" htmlFor="item-price">販売価格(円)</label>
            <input
              id="item-price"
              name="price"
              className="field tabular-nums"
              inputMode="numeric"
              defaultValue={item?.price ?? ""}
              placeholder={kind === "retail" ? "店販価格" : "—"}
            />
          </div>
        )}
        {kind === "retail" && (
          <label className="col-span-2 flex items-start gap-2 self-end pb-2 text-[13px] sm:col-span-4">
            <input name="discountExempt" type="checkbox" defaultChecked={item?.discountExempt ?? false} className="mt-0.5 size-4 accent-[var(--accent)]" />
            <span>
              割引対象外
              <span className="block text-[11px] text-subtle">会計で合計に対する割引（% / 円）をかけるとき、この商品の金額を対象に含めません</span>
            </span>
          </label>
        )}
        <div>
          <label className="label" htmlFor="item-reorder">発注点</label>
          <input id="item-reorder" name="reorderPoint" className="field tabular-nums" inputMode="decimal" defaultValue={item?.reorderPoint || ""} placeholder="0" />
        </div>
        {showStock && (
          <div>
            <label className="label" htmlFor="item-stock">現在の在庫数</label>
            <input id="item-stock" name="stock" className="field tabular-nums" inputMode="decimal" placeholder="0" />
          </div>
        )}
      </div>

      {!compact && (
        <div>
          <label className="label" htmlFor="item-notes">メモ</label>
          <textarea id="item-notes" name="notes" rows={2} className="field" defaultValue={item?.notes ?? ""} placeholder="保管場所・使い方など" />
        </div>
      )}

      {scanning && (
        <BarcodeScanner
          onDetected={(code) => setBarcode(code)}
          onClose={() => setScanning(false)}
        />
      )}
    </>
  );
}
