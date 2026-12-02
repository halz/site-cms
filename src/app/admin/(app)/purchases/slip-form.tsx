"use client";

import { useRef, useState, useTransition } from "react";
import { BarcodeScanner } from "@/components/barcode-scanner";
import { CameraIcon, PlusIcon, ScanIcon, TrashIcon, UploadIcon } from "@/components/icons";
import { FormError } from "@/components/page-header";
import { slipTotal } from "@/lib/domain/inventory";
import { slipMissing } from "@/lib/domain/slip-draft";
import { yen } from "@/lib/domain/report";
import { resizeImage } from "@/lib/image";
import type { Option } from "../inventory/item-fields";
import { QuickItemDialog, type CreatedItem } from "../inventory/quick-item-dialog";
import { createSupplierQuick } from "../suppliers/actions";
import { readSlip, savePurchase, updatePurchase, type SlipReadResult } from "./actions";

type ItemOpt = { id: number; name: string; barcode: string | null; unit: string; cost: number };
type Line = { key: number; itemId: number | null; name: string; quantity: string; unitCost: string };

let seq = 0;
const newLine = (p: Partial<Omit<Line, "key">> = {}): Line => ({ key: ++seq, itemId: null, name: "", quantity: "1", unitCost: "", ...p });
const num = (s: string) => {
  const n = Number(s.normalize("NFKC").replace(/[,¥円\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

/** 保存済みの伝票を直すときの、今の内容 */
export type SlipInitial = {
  slipId: number;
  supplierId: number | null;
  purchaseDate: string;
  slipNo: string | null;
  note: string | null;
  total: number | null; // 明細の合計と同じなら null(修正後の明細から計算し直す)
  photoUrl: string | null;
  photoPreview: string | null;
  source: "manual" | "ocr";
  lines: { itemId: number | null; name: string; quantity: number; unitCost: number }[];
};

/** 読み取れなかった(空の)欄の見た目 */
const MISSING = "border-[var(--tag-amber-border)] bg-[var(--tag-amber-bg)] placeholder:text-[var(--tag-amber-text)]";

function MissingHint({ ocr }: { ocr: boolean }) {
  return <span className="mt-0.5 block text-[11px] text-[var(--tag-amber-text)]">{ocr ? "読み取れませんでした。入力してください" : "入力してください"}</span>;
}

export function SlipForm({
  suppliers: initialSuppliers,
  items: initialItems,
  categories,
  ocrEnabled,
  defaultSupplierId,
  today,
  initial,
}: {
  suppliers: Option[];
  items: ItemOpt[];
  categories: Option[];
  ocrEnabled: boolean;
  defaultSupplierId: number | null;
  today: string;
  initial?: SlipInitial;
}) {
  const [suppliers, setSuppliers] = useState(initialSuppliers);
  const [items, setItems] = useState(initialItems);
  const [supplierId, setSupplierId] = useState<number | null>(initial ? initial.supplierId : defaultSupplierId);
  const [ocrSupplierName, setOcrSupplierName] = useState<string | null>(null);
  const [purchaseDate, setPurchaseDate] = useState(initial?.purchaseDate ?? "");
  const [slipNo, setSlipNo] = useState(initial?.slipNo ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [total, setTotal] = useState(initial?.total != null ? String(initial.total) : "");
  const [updateCost, setUpdateCost] = useState(true);
  const [lines, setLines] = useState<Line[]>(() =>
    initial?.lines.length
      ? initial.lines.map((l) => newLine({ itemId: l.itemId, name: l.name, quantity: String(l.quantity), unitCost: String(l.unitCost) }))
      : [newLine()],
  );
  const [photo, setPhoto] = useState<{ preview: string; url: string | null } | null>(
    initial?.photoPreview ? { preview: initial.photoPreview, url: initial.photoUrl } : null,
  );
  const [source, setSource] = useState<"manual" | "ocr">(initial?.source ?? "manual");
  // AI で読み取った直後と、保存しようとして足りなかったときは、空の必須欄を黄色にする
  const [ocrRead, setOcrRead] = useState(false);
  const [tried, setTried] = useState(false);
  const [showPhoto, setShowPhoto] = useState(false);
  const mark = ocrRead || tried;
  const [reading, setReading] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [creating, setCreating] = useState<{ lineKey: number | null; name?: string; barcode?: string; cost?: number } | null>(null);
  const [saving, startSave] = useTransition();
  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);

  const computed = slipTotal(lines.filter((l) => l.name.trim()).map((l) => ({ quantity: num(l.quantity), unitCost: num(l.unitCost) })));
  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setError(null);
    setNotice(null);
    setReading(true);
    try {
      const small = await resizeImage(file);
      setPhoto({ preview: URL.createObjectURL(small), url: null });
      const fd = new FormData();
      fd.set("photo", new File([small], "slip.jpg", { type: "image/jpeg" }));
      const res: SlipReadResult = await readSlip(fd);
      setPhoto((p) => (p ? { ...p, url: res.photoUrl } : p));
      if (res.draft) {
        const d = res.draft;
        setSource("ocr");
        if (d.supplierId) setSupplierId(d.supplierId);
        setOcrSupplierName(d.supplierId ? null : d.supplierName);
        if (d.purchaseDate) setPurchaseDate(d.purchaseDate);
        if (d.slipNo) setSlipNo(d.slipNo);
        if (d.total != null) setTotal(String(d.total));
        if (d.lines.length)
          setLines(
            d.lines.map((l) =>
              newLine({ itemId: l.itemId, name: l.name ?? "", quantity: l.quantity == null ? "" : String(l.quantity), unitCost: l.unitCost == null ? "" : String(l.unitCost) }),
            ),
          );
        setOcrRead(true);
        setShowPhoto(d.missingCount > 0);
        const unmatched = d.lines.filter((l) => !l.itemId).length;
        setNotice({
          tone: d.missingCount === 0 && !unmatched ? "ok" : "warn",
          text:
            `AI が ${d.lines.length} 行を読み取りました。内容を確認してから保存してください。` +
            (d.missingCount ? ` 読み取れなかった項目が ${d.missingCount} か所あります（黄色の欄）。写真を見ながら入力してください。` : "") +
            (unmatched ? ` 未登録の品目が ${unmatched} 行あります(「品目として登録」で在庫に反映できます)。` : ""),
        });
      } else {
        setNotice({ tone: "warn", text: res.ocrError ?? "読み取れませんでした。手入力してください" });
      }
      if (res.photoError) setError(res.photoError);
    } catch {
      setError("写真を送信できませんでした。通信状況を確認してください");
    } finally {
      setReading(false);
    }
  }

  function addScanned(code: string) {
    const item = items.find((i) => i.barcode === code);
    if (!item) {
      setScanning(false);
      setCreating({ lineKey: null, barcode: code });
      return;
    }
    setLines((ls) => {
      const hit = ls.find((l) => l.itemId === item.id);
      if (hit) return ls.map((l) => (l === hit ? { ...l, quantity: String(num(l.quantity) + 1) } : l));
      const blank = ls.find((l) => !l.itemId && !l.name.trim());
      const line = { itemId: item.id, name: item.name, quantity: "1", unitCost: String(item.cost || "") };
      return blank ? ls.map((l) => (l === blank ? { ...l, ...line } : l)) : [...ls, newLine(line)];
    });
  }

  function onCreated(item: CreatedItem) {
    setItems((is) => [...is, { ...item }].sort((a, b) => a.name.localeCompare(b.name, "ja")));
    if (creating?.lineKey != null) update(creating.lineKey, { itemId: item.id, unitCost: (lines.find((l) => l.key === creating.lineKey)?.unitCost || String(item.cost)) });
    else setLines((ls) => [...ls.filter((l) => l.itemId || l.name.trim()), newLine({ itemId: item.id, name: item.name, unitCost: String(item.cost || "") })]);
    setCreating(null);
  }

  function submit() {
    setError(null);
    // 空の必須欄(購入日・品名・数量・単価)があれば保存しない。0 円は「0」と入れれば保存できる
    const missing = slipMissing({ purchaseDate, lines });
    if (missing.date || missing.rows.length) {
      setTried(true);
      setError(
        [missing.date ? "購入日" : "", missing.rows.length ? `明細の ${missing.rows.join("・")} 行目（品名・数量・単価）` : ""].filter(Boolean).join("と") +
          "が空です。黄色の欄を入力してください（無料の品は単価に 0 を入力）",
      );
      return;
    }
    const filled = lines.filter((l) => l.name.trim() || l.itemId);
    startSave(async () => {
      const payload = {
        supplierId,
        purchaseDate,
        slipNo,
        note,
        photoUrl: photo?.url ?? null,
        source,
        total: total.trim() ? Math.round(num(total)) : null,
        updateCost,
        lines: filled.map((l) => ({
          itemId: l.itemId,
          name: l.name.trim() || items.find((i) => i.id === l.itemId)?.name || "",
          quantity: num(l.quantity),
          unitCost: Math.round(num(l.unitCost)),
        })),
      };
      const res = initial ? await updatePurchase(initial.slipId, payload) : await savePurchase(payload);
      if (res?.error) setError(res.error);
    });
  }

  return (
    <div className="space-y-4">
      {/* 写真 → AI 読み取り */}
      <div className="card space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-primary" disabled={reading} onClick={() => cameraRef.current?.click()}>
            <CameraIcon className="size-3.5" />
            伝票を撮影
          </button>
          <button type="button" className="btn-secondary" disabled={reading} onClick={() => libraryRef.current?.click()}>
            <UploadIcon className="size-3" />
            写真を選ぶ
          </button>
          <span className="text-[12px] text-subtle">
            {ocrEnabled ? "納品書・レシートを撮ると AI が購入日・仕入先・明細を読み取ります" : "AI 読み取りは未設定です(写真の保存と手入力のみ)"}
          </span>
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => onPhoto(e.target.files?.[0])} />
          <input ref={libraryRef} type="file" accept="image/*" className="sr-only" onChange={(e) => onPhoto(e.target.files?.[0])} />
        </div>
        {(photo || reading) && (
          <div className="flex items-start gap-3">
            {photo && (
              <div className="shrink-0 space-y-1.5">
                <button type="button" onClick={() => setShowPhoto(true)} className="block" aria-label="伝票の写真を大きく表示">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.preview} alt="伝票の写真" className="h-28 w-auto rounded-lg border border-border object-cover" />
                </button>
                <button type="button" className="btn-ghost h-7 px-2 text-[12px]" onClick={() => setShowPhoto((v) => !v)}>
                  {showPhoto ? "写真を閉じる" : "写真を見ながら入力"}
                </button>
              </div>
            )}
            {reading && (
              <p className="flex items-center gap-2 text-[13px] text-soft">
                <span className="size-3.5 animate-spin rounded-full border-2 border-line-strong border-t-primary" />
                {ocrEnabled ? "AI が読み取り中…(10〜30秒ほど)" : "写真を保存中…"}
              </p>
            )}
          </div>
        )}
        {notice && (
          <p
            className="rounded-lg border px-3 py-2 text-[13px] leading-snug"
            style={
              notice.tone === "ok"
                ? { color: "var(--tag-green-text)", background: "var(--tag-green-bg)", borderColor: "var(--tag-green-border)" }
                : { color: "var(--tag-amber-text)", background: "var(--tag-amber-bg)", borderColor: "var(--tag-amber-border)" }
            }
          >
            {notice.text}
          </p>
        )}
      </div>

      {/* 写真を見ながら入力: 画面上部に固定。ピンチ・スクロールで拡大して見られる */}
      {photo && showPhoto && (
        <div className="sticky top-0 z-20 -mx-1 rounded-xl border border-line-strong bg-background/95 p-2 shadow-overlay backdrop-blur">
          <div className="mb-1 flex items-center gap-2 text-[12px] text-soft">
            <span className="flex-1">伝票の写真（スクロール・拡大して見比べながら入力できます）</span>
            <a href={photo.preview} target="_blank" rel="noreferrer" className="btn-ghost h-7 px-2 text-[12px]">
              別の画面で開く
            </a>
            <button type="button" className="btn-ghost h-7 px-2 text-[12px]" onClick={() => setShowPhoto(false)}>
              閉じる
            </button>
          </div>
          <div className="max-h-[42dvh] overflow-auto overscroll-contain rounded-lg border border-border bg-white" style={{ touchAction: "pan-x pan-y pinch-zoom" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.preview} alt="伝票の写真（拡大）" className="w-full max-w-none" />
          </div>
        </div>
      )}

      {/* 伝票の見出し */}
      <div className="card space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="purchaseDate">
              購入日 *
            </label>
            <div className="flex gap-1.5">
              <input
                id="purchaseDate"
                type="date"
                className={`field ${mark && !purchaseDate ? MISSING : ""}`}
                value={purchaseDate}
                max={today}
                onChange={(e) => setPurchaseDate(e.target.value)}
                required
              />
              <button type="button" className="btn-ghost h-auto min-h-9" onClick={() => setPurchaseDate(today)}>
                今日
              </button>
            </div>
            {mark && !purchaseDate && <MissingHint ocr={ocrRead} />}
          </div>
          <div>
            <label className="label" htmlFor="supplier">
              仕入先
            </label>
            <select
              id="supplier"
              className={`field ${ocrRead && !supplierId ? MISSING : ""}`}
              value={supplierId ?? ""}
              onChange={(e) => setSupplierId(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">—</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {ocrSupplierName && !supplierId && (
              <button
                type="button"
                className="mt-1.5 text-[12px] text-accent hover:underline"
                onClick={async () => {
                  const res = await createSupplierQuick(ocrSupplierName);
                  if ("error" in res) return setError(res.error);
                  setSuppliers((s) => [...s, res]);
                  setSupplierId(res.id);
                  setOcrSupplierName(null);
                }}
              >
                ＋「{ocrSupplierName}」を仕入先に追加
              </button>
            )}
            {ocrRead && !supplierId && !ocrSupplierName && <span className="mt-0.5 block text-[11px] text-[var(--tag-amber-text)]">読み取れませんでした。選んでください（任意）</span>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="slipNo">
              伝票番号
            </label>
            <input id="slipNo" className="field" value={slipNo} onChange={(e) => setSlipNo(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="total">
              合計(税込)
            </label>
            <input
              id="total"
              className="field tabular-nums"
              inputMode="numeric"
              value={total}
              onChange={(e) => setTotal(e.target.value)}
              placeholder={`明細合計 ${yen(computed)}`}
            />
          </div>
        </div>
      </div>

      {/* 明細 */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <h3 className="section-title mb-0 flex-1">明細</h3>
          <button type="button" className="btn-secondary" onClick={() => setScanning(true)}>
            <ScanIcon />
            スキャンで追加
          </button>
          <button type="button" className="btn-secondary" onClick={() => setLines((ls) => [...ls, newLine()])}>
            <PlusIcon className="size-3" />
            行を追加
          </button>
        </div>
        <ul className="list">
          {lines.map((l, idx) => {
            const amount = Math.round(num(l.quantity) * num(l.unitCost));
            const item = items.find((i) => i.id === l.itemId);
            // 何か入っている行(AI 読み取りの行を含む)だけ、空の必須欄を黄色にする
            const used = Boolean(l.name.trim() || l.itemId || l.quantity.trim() || l.unitCost.trim()) && (ocrRead || tried);
            const missName = used && !l.name.trim() && !l.itemId;
            const missQty = used && !l.quantity.trim();
            const missCost = used && !l.unitCost.trim();
            return (
              <li key={l.key} className="space-y-2 p-3">
                <div className="flex gap-2">
                  <select
                    className="field"
                    aria-label="在庫品目"
                    value={l.itemId ?? ""}
                    onChange={(e) => {
                      const id = e.target.value ? Number(e.target.value) : null;
                      const it = items.find((i) => i.id === id);
                      update(l.key, {
                        itemId: id,
                        name: l.name.trim() ? l.name : (it?.name ?? ""),
                        unitCost: l.unitCost || (it?.cost ? String(it.cost) : ""),
                      });
                    }}
                  >
                    <option value="">未登録(在庫に反映しない)</option>
                    {items.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn-icon-ghost mt-0.5 hover:text-danger"
                    aria-label="行を削除"
                    onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== l.key) : [newLine()]))}
                  >
                    <TrashIcon />
                  </button>
                </div>
                <input
                  className={`field ${missName ? MISSING : ""}`}
                  aria-label={`伝票の品名（${idx + 1} 行目）`}
                  placeholder={missName ? "品名を入力" : "伝票の品名"}
                  value={l.name}
                  onChange={(e) => update(l.key, { name: e.target.value })}
                />
                <div className="grid grid-cols-[1fr_1.4fr_1.4fr] items-center gap-2">
                  <label className="flex items-center gap-1.5 text-[12px] text-soft">
                    <input
                      className={`field tabular-nums ${missQty ? MISSING : ""}`}
                      inputMode="decimal"
                      placeholder={missQty ? "要入力" : ""}
                      aria-label="数量"
                      value={l.quantity}
                      onChange={(e) => update(l.key, { quantity: e.target.value })}
                    />
                    <span className="w-6 shrink-0">{item?.unit ?? ""}</span>
                  </label>
                  <input
                    className={`field tabular-nums ${missCost ? MISSING : ""}`}
                    inputMode="numeric"
                    aria-label="単価"
                    placeholder={missCost ? "単価を入力" : "単価"}
                    value={l.unitCost}
                    onChange={(e) => update(l.key, { unitCost: e.target.value })}
                  />
                  <span className="text-right text-[14px] tabular-nums">{yen(amount)}</span>
                </div>
                {(missName || missQty || missCost) && <MissingHint ocr={ocrRead} />}
                {!l.itemId && l.name.trim() && (
                  <button
                    type="button"
                    className="text-[12px] text-accent hover:underline"
                    onClick={() => setCreating({ lineKey: l.key, name: l.name.trim(), cost: Math.round(num(l.unitCost)) })}
                  >
                    ＋ 品目として登録して在庫に反映
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <p className="flex justify-end gap-3 px-1 text-[14px]">
          <span className="text-subtle">明細合計</span>
          <span className="font-medium tabular-nums">{yen(computed)}</span>
        </p>
      </div>

      <div className="card space-y-3">
        <div>
          <label className="label" htmlFor="note">
            メモ
          </label>
          <input id="note" className="field" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" className="checkbox" checked={updateCost} onChange={(e) => setUpdateCost(e.target.checked)} />
          この伝票の単価で品目の仕入単価を更新する
        </label>
        <FormError message={error} />
        <button type="button" className="btn-primary w-full sm:ml-auto sm:flex sm:w-fit sm:px-5" disabled={saving || reading} onClick={submit}>
          {saving ? "保存中…" : initial ? "修正を保存（在庫も直します）" : "保存して在庫に反映"}
        </button>
      </div>

      {scanning && (
        <BarcodeScanner
          continuous
          onDetected={addScanned}
          onClose={() => setScanning(false)}
          hint={<p className="text-center text-[13px] text-white/80">登録済みの品目は数量 +1、未登録ならその場で作成します</p>}
        />
      )}
      {creating && (
        <QuickItemDialog
          defaults={{ name: creating.name, barcode: creating.barcode, cost: creating.cost, supplierId }}
          categories={categories}
          suppliers={suppliers}
          onCreated={onCreated}
          onClose={() => setCreating(null)}
        />
      )}
    </div>
  );
}
