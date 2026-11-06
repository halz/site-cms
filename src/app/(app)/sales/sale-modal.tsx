import Link from "next/link";
import { ModalShell, PrintButton } from "@/components/modal-shell";
import { SaleHistoryList } from "@/components/sale-history-list";
import type { SaleItemKind } from "@/db/schema";
import { listSaleHistory } from "@/lib/data/audit";
import { getSaleDetail, getVoidedSale } from "@/lib/data/sales-history";
import { PAYMENT_LABELS, yen } from "@/lib/domain/report";
import { formatDateJa } from "@/lib/domain/time";
import { VoidSaleButton } from "../reservations/[id]/sale-history";

const KIND_LABELS: Record<SaleItemKind, string> = { service: "施術", product: "物販", discount: "割引" };
const time = (iso: string) => new Date(iso).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" });

/** レシート風の明細 */
function Receipt({ items, total, paymentMethod }: { items: { kind: SaleItemKind; name: string; amount: number }[]; total: number; paymentMethod: string }) {
  const subtotal = items.filter((i) => i.kind !== "discount").reduce((a, i) => a + i.amount, 0);
  const discount = items.filter((i) => i.kind === "discount").reduce((a, i) => a + i.amount, 0);
  const order: SaleItemKind[] = ["service", "product", "discount"];
  return (
    <div className="rounded-xl border border-border">
      <ul className="divide-y divide-border">
        {order.flatMap((k) =>
          items
            .filter((i) => i.kind === k)
            .map((i, n) => (
              <li key={`${k}${n}`} className="flex items-center gap-3 px-3 py-2.5 text-[14px]">
                <span className="w-9 shrink-0 text-[11px] text-subtle">{KIND_LABELS[k]}</span>
                <span className={`min-w-0 flex-1 ${k === "discount" ? "text-soft" : ""}`}>{i.name}</span>
                <span className={`tabular-nums ${i.amount < 0 ? "text-success" : ""}`}>{yen(i.amount)}</span>
              </li>
            )),
        )}
      </ul>
      <dl className="space-y-1 border-t border-dashed border-line-strong bg-hover px-3 py-2.5 text-[13px]">
        <div className="flex justify-between">
          <dt className="text-soft">小計</dt>
          <dd className="tabular-nums">{yen(subtotal)}</dd>
        </div>
        {discount !== 0 && (
          <div className="flex justify-between">
            <dt className="text-soft">割引</dt>
            <dd className="text-success tabular-nums">{yen(discount)}</dd>
          </div>
        )}
        <div className="flex items-baseline justify-between pt-1">
          <dt className="font-medium">合計（{PAYMENT_LABELS[paymentMethod as keyof typeof PAYMENT_LABELS] ?? paymentMethod}）</dt>
          <dd className="text-[20px] font-semibold tabular-nums">{yen(total)}</dd>
        </div>
      </dl>
    </div>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 text-[13px]">
      <dt className="w-14 shrink-0 text-subtle">{label}</dt>
      <dd className="min-w-0 flex-1 truncate">{children}</dd>
    </div>
  );
}

/** 今ある会計の詳細 */
export async function SaleModal({ saleId, closeHref, selfHref }: { saleId: number; closeHref: string; selfHref: string }) {
  const s = await getSaleDetail(saleId);
  if (!s) return null;
  const history = s.reservationId ? await listSaleHistory(s.reservationId) : [];
  return (
    <ModalShell
      closeHref={closeHref}
      title={<>伝票 #{s.id}</>}
      meta={
        <span className="tabular-nums">
          {formatDateJa(s.date)} {time(s.createdAt)} に会計
        </span>
      }
      footer={
        s.reservationId ? (
          <>
            <VoidSaleButton reservationId={s.reservationId} redirectTo={closeHref} />
            <span className="ml-auto flex items-center gap-2">
              <PrintButton />
              <Link href={`/checkout/${s.reservationId}?edit=1&back=${encodeURIComponent(selfHref)}`} className="btn-primary h-8">
                会計を修正
              </Link>
            </span>
          </>
        ) : (
          <span className="ml-auto">
            <PrintButton />
          </span>
        )
      }
    >
      <dl className="space-y-1.5">
        <Info label="お客様">{s.customer ? <Link href={`/customers/${s.customer.id}`} className="hover:underline">{s.customer.name} 様</Link> : "—"}</Info>
        {s.reservation?.staff && <Info label="担当">{s.reservation.staff.name}</Info>}
        {s.reservationId && (
          <Info label="予約">
            <Link href={`/reservations/${s.reservationId}`} className="text-accent hover:underline">
              予約詳細を開く
            </Link>
          </Info>
        )}
      </dl>
      <Receipt items={s.items} total={s.total} paymentMethod={s.paymentMethod} />
      {history.length > 0 && (
        <section>
          <h3 className="mb-2 text-[12px] font-medium text-subtle">この会計の履歴</h3>
          <SaleHistoryList entries={history} withDate />
        </section>
      )}
    </ModalShell>
  );
}

/** 削除した会計の詳細(履歴の記録から) */
export async function VoidedSaleModal({ logId, closeHref }: { logId: number; closeHref: string }) {
  const v = await getVoidedSale(logId);
  if (!v) return null;
  const history = await listSaleHistory(v.reservation.id);
  const items = v.before.items.map((i) => ({ ...i, kind: (i.kind === "product" || i.kind === "discount" ? i.kind : "service") as SaleItemKind }));
  return (
    <ModalShell
      closeHref={closeHref}
      title={
        <span className="flex items-center gap-2">
          削除した会計
          <span className="chip border border-[var(--danger)] text-danger">削除済み</span>
        </span>
      }
      meta={
        <span className="tabular-nums">
          {formatDateJa(v.reservation.date)} の会計 ・ {new Date(v.log.createdAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })} に削除
        </span>
      }
      footer={
        <span className="ml-auto">
          <PrintButton />
        </span>
      }
    >
      <dl className="space-y-1.5">
        <Info label="お客様">
          <Link href={`/customers/${v.reservation.customer.id}`} className="hover:underline">
            {v.reservation.customer.name} 様
          </Link>
        </Info>
        {v.reason && <Info label="理由">{v.reason}</Info>}
        <Info label="予約">
          <Link href={`/reservations/${v.reservation.id}`} className="text-accent hover:underline">
            予約詳細を開く
          </Link>
        </Info>
      </dl>
      <div className="opacity-70">
        <Receipt items={items} total={v.before.total} paymentMethod={v.before.paymentMethod} />
      </div>
      {history.length > 0 && (
        <section>
          <h3 className="mb-2 text-[12px] font-medium text-subtle">この予約の会計の履歴</h3>
          <SaleHistoryList entries={history} withDate />
        </section>
      )}
    </ModalShell>
  );
}
