"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft } from "@/components/icons";
import { yen } from "@/lib/domain/report";
import { includedTax, needsRevenueStamp, paymentLabel, receiptLines, type ReceiptData, type ShopInfo } from "@/lib/domain/receipt";

type Paper = "80" | "58" | "a4";
type Kind = "receipt" | "invoice";

const PAPER_LABELS: Record<Paper, string> = { "80": "レシート 80mm", "58": "レシート 58mm", a4: "A4" };
const PAPER_WIDTH: Record<Paper, string> = { "80": "80mm", "58": "58mm", a4: "210mm" };
const PX_TO_MM = 25.4 / 96;

const dateJa = (iso: string, withTime = true) =>
  new Date(iso).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });

/** 但し書きの初期値(施術だけ / 物販だけ / 両方) */
function defaultPurpose(items: ReceiptData["items"]): string {
  const service = items.some((i) => i.kind === "service");
  const product = items.some((i) => i.kind === "product");
  return service && product ? "施術代・商品代として" : product ? "商品代として" : "施術代として";
}

export function ReceiptPreview({ sale, shop, back }: { sale: ReceiptData; shop: ShopInfo; back: string }) {
  const [paper, setPaper] = useState<Paper>("80");
  const [kind, setKind] = useState<Kind>("receipt");
  const [addressee, setAddressee] = useState(sale.customerName ?? "");
  const [purpose, setPurpose] = useState(defaultPurpose(sale.items));
  const paperRef = useRef<HTMLDivElement>(null);
  const pageStyleRef = useRef<HTMLStyleElement>(null);

  // 印刷の用紙サイズ。レシート幅は内容の長さに合わせて高さを決める(感熱紙で余白が出ないように)
  useLayoutEffect(() => {
    if (!pageStyleRef.current) return;
    const h = Math.ceil((paperRef.current?.offsetHeight ?? 600) * PX_TO_MM) + 4;
    pageStyleRef.current.textContent = paper === "a4" ? "@page { size: A4; margin: 12mm; }" : `@page { size: ${PAPER_WIDTH[paper]} ${h}mm; margin: 0; }`;
  }, [paper, kind, addressee, purpose]);

  const { items, subtotal, discount } = receiptLines(sale.items);
  const tax = includedTax(sale.total);
  const name = addressee.trim() ? `${addressee.trim()} 様` : "上様";
  const narrow = paper !== "a4";
  const small = paper === "58";

  const shopBlock = (align: "center" | "right") => (
    <div className={`space-y-0.5 ${align === "center" ? "text-center" : "text-right"} ${small ? "text-[9px]" : "text-[10.5px]"}`}>
      <p className={`font-semibold ${small ? "text-[12px]" : "text-[14px]"}`}>{shop.shopName}</p>
      {shop.shopAddress && <p>{shop.shopAddress}</p>}
      {shop.shopPhone && <p>TEL {shop.shopPhone}</p>}
      {shop.invoiceNumber && <p>登録番号 {shop.invoiceNumber}</p>}
    </div>
  );

  const rule = <hr className="my-2 border-0 border-t border-dashed border-[#999]" />;

  const receipt = (
    <div className={`${small ? "text-[10px]" : "text-[11.5px]"} leading-[1.5]`}>
      {shopBlock("center")}
      {rule}
      <div className="flex justify-between gap-2 tabular-nums">
        <span>{dateJa(sale.at)}</span>
        <span>No.{String(sale.saleId).padStart(6, "0")}</span>
      </div>
      {(sale.customerName || sale.staffName) && (
        <div className="flex justify-between gap-2">
          {sale.customerName && <span>{sale.customerName} 様</span>}
          {sale.staffName && <span>担当 {sale.staffName}</span>}
        </div>
      )}
      {rule}
      <div className="space-y-0.5">
        {items.map((i, n) => (
          <Row key={n} label={i.name} value={yen(i.amount)} muted={i.kind === "discount"} />
        ))}
      </div>
      {rule}
      <Row label="小計" value={yen(subtotal)} />
      {discount !== 0 && <Row label="割引" value={yen(discount)} />}
      <div className={`mt-1 flex items-baseline justify-between font-bold ${small ? "text-[14px]" : "text-[17px]"}`}>
        <span>合計</span>
        <span className="tabular-nums">{yen(sale.total)}</span>
      </div>
      <Row label="10%対象（税込）" value={yen(sale.total)} muted />
      <Row label="　内消費税" value={yen(tax)} muted />
      <Row label={`お支払い（${paymentLabel(sale.paymentMethod)}）`} value={yen(sale.total)} />
      {shop.receiptFooter.trim() && (
        <>
          {rule}
          <p className="text-center whitespace-pre-wrap">{shop.receiptFooter.trim()}</p>
        </>
      )}
    </div>
  );

  const stamp = needsRevenueStamp(sale.total, sale.paymentMethod) && (
    <div className="flex size-[22mm] shrink-0 items-center justify-center border border-dashed border-[#999] text-[9px] text-[#777]">収入印紙</div>
  );

  const invoice = (
    <div className={`${small ? "text-[10px]" : narrow ? "text-[11.5px]" : "text-[13px]"} leading-[1.6]`}>
      <h1 className={`text-center font-bold tracking-[0.5em] ${narrow ? "text-[18px]" : "text-[26px]"}`}>領収書</h1>
      <div className="mt-2 flex justify-between gap-2 tabular-nums">
        <span>No.{String(sale.saleId).padStart(6, "0")}</span>
        <span>{dateJa(sale.at, false)}</span>
      </div>
      <p className={`mt-3 border-b border-[#111] pb-0.5 ${narrow ? "text-[14px]" : "text-[20px]"}`}>{name}</p>
      <div className={`mt-4 flex items-center justify-center border-y-2 border-[#111] py-2 font-bold tabular-nums ${narrow ? "text-[20px]" : "text-[30px]"}`}>{yen(sale.total)}-</div>
      <p className="mt-3">但し {purpose.trim() || "　"}</p>
      <p>上記正に領収いたしました</p>
      <div className={`mt-3 ${narrow ? "space-y-0.5" : "flex items-end justify-between gap-6"}`}>
        <div className={`${narrow ? "" : "w-[70mm]"} space-y-0.5 text-[#333]`}>
          <p className="font-medium text-[#111]">内訳</p>
          <Row label="10%対象（税込）" value={yen(sale.total)} />
          <Row label="内消費税" value={yen(tax)} />
          <Row label="お支払い" value={paymentLabel(sale.paymentMethod)} />
        </div>
        {!narrow && stamp}
      </div>
      {narrow && stamp && <div className="mt-3 flex justify-center">{stamp}</div>}
      <div className="mt-4">{shopBlock(narrow ? "center" : "right")}</div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-[#e9e9e7] text-[#111] print:min-h-0 print:bg-white">
      <style ref={pageStyleRef} />
      <style>{"@media print { html, body { background: #fff !important; } }"}</style>

      {/* 操作バー(印刷には出さない) */}
      <div className="sticky top-0 z-10 border-b border-border bg-background text-foreground print:hidden">
        <div className="mx-auto max-w-5xl space-y-2 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <Link href={back} className="btn-ghost h-9">
              <ChevronLeft className="size-3.5" />
              会計履歴に戻る
            </Link>
            <button type="button" className="btn-primary h-9 px-5" onClick={() => window.print()}>
              印刷する
            </button>
          </div>
          <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
            <Seg label="用紙" value={paper} options={(Object.keys(PAPER_LABELS) as Paper[]).map((p) => [p, PAPER_LABELS[p]])} onChange={setPaper} />
            <Seg
              label="種類"
              value={kind}
              options={[
                ["receipt", "レシート"],
                ["invoice", "領収書"],
              ]}
              onChange={setKind}
            />
            {kind === "invoice" && (
              <>
                <label className="text-[12px] text-soft">
                  宛名
                  <span className="mt-1 flex items-center gap-1">
                    <input className="field h-9 w-40 py-0" value={addressee} onChange={(e) => setAddressee(e.target.value)} placeholder="空欄で「上様」" aria-label="宛名" />
                    <span className="text-foreground">様</span>
                  </span>
                </label>
                <label className="text-[12px] text-soft">
                  但し書き
                  <input className="field mt-1 h-9 w-44 py-0" value={purpose} onChange={(e) => setPurpose(e.target.value)} aria-label="但し書き" />
                </label>
              </>
            )}
          </div>
        </div>
      </div>

      {/* プレビュー(紙) */}
      <div className="flex justify-center px-4 py-8 print:block print:p-0">
        <div
          ref={paperRef}
          data-testid="paper"
          className="bg-white shadow-[0_2px_12px_rgba(0,0,0,0.15)] print:shadow-none"
          style={{ width: PAPER_WIDTH[paper], maxWidth: "100%", padding: paper === "a4" ? "16mm 18mm" : small ? "3mm" : "4mm 5mm", minHeight: paper === "a4" ? "140mm" : undefined }}
        >
          {kind === "receipt" ? receipt : invoice}
        </div>
      </div>
      <p className="px-4 pb-8 text-center text-[12px] text-[#666] print:hidden">
        印刷の画面で、プリンターと用紙（{PAPER_LABELS[paper]}）を選んでください。{narrow && "レシートプリンターは「余白なし」がおすすめです。"}
      </p>
    </div>
  );
}

function Row({ label, value, strong, muted }: { label: React.ReactNode; value: React.ReactNode; strong?: boolean; muted?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${strong ? "font-semibold" : ""} ${muted ? "text-[#555]" : ""}`}>
      <span className="min-w-0">{label}</span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </div>
  );
}

function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="text-[12px] text-soft">
      {label}
      <div className="mt-1 flex rounded-lg border border-border bg-secondary p-0.5" role="group" aria-label={label}>
        {options.map(([v, l]) => (
          <button
            key={v}
            type="button"
            aria-pressed={value === v}
            onClick={() => onChange(v)}
            className={`h-8 rounded-md px-3 text-[13px] transition-colors ${value === v ? "bg-primary text-primary-foreground" : "text-soft hover:bg-hover"}`}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}
