import { ACTION_LABELS, type SaleSnapshot } from "@/lib/data/audit";
import { PAYMENT_LABELS, yen } from "@/lib/domain/report";
import { VOID_NEXT_DONE, type VoidNextStatus } from "@/lib/domain/sales-history";

export type SaleHistoryEntry = { id: number; action: string; createdAt: string; before: SaleSnapshot | null; after: SaleSnapshot | null; reason: string | null; nextStatus?: string | null; actor?: string };

const payLabel = (p: string) => PAYMENT_LABELS[p as keyof typeof PAYMENT_LABELS] ?? p;

/** 会計の履歴(作成・修正・削除)。予約詳細と会計履歴のモーダルで共通 */
export function SaleHistoryList({ entries, withDate = false }: { entries: SaleHistoryEntry[]; withDate?: boolean }) {
  return (
    <ul className="space-y-2.5 text-[13px]">
      {entries.map((h) => (
        <li key={h.id} className="rounded-lg border border-border px-3 py-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className={`font-medium ${h.action === "sale.void" ? "text-danger" : h.action === "sale.update" ? "text-warning" : ""}`}>{ACTION_LABELS[h.action] ?? h.action}</span>
            {h.actor === "staff" && <span className="chip border text-[11px] text-soft">スタッフ</span>}
            {h.action === "sale.void" && (
              <span className="text-[12px] text-soft">→ 予約は{VOID_NEXT_DONE[(h.nextStatus ?? "in_service") as VoidNextStatus] ?? h.nextStatus}</span>
            )}
            <span className="text-[12px] text-subtle tabular-nums">
              {new Date(h.createdAt).toLocaleString("ja-JP", {
                timeZone: "Asia/Tokyo",
                ...(withDate ? { year: "numeric" } : {}),
                month: "numeric",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
            <span className="ml-auto tabular-nums">
              {h.before && h.after ? (
                <>
                  {yen(h.before.total)} → <b>{yen(h.after.total)}</b>
                </>
              ) : h.after ? (
                <b>{yen(h.after.total)}</b>
              ) : h.before ? (
                <s className="text-subtle">{yen(h.before.total)}</s>
              ) : null}
            </span>
          </div>
          {h.reason && <p className="mt-1 text-[12px] text-soft">理由: {h.reason}</p>}
          {(h.after ?? h.before) && (
            <p className="mt-1 text-[12px] text-subtle">
              {(h.after ?? h.before)!.items.map((i) => `${i.name} ${yen(i.amount)}`).join("、")}
              {h.before && h.after && h.before.paymentMethod !== h.after.paymentMethod && (
                <>
                  {" "}・ 支払方法 {payLabel(h.before.paymentMethod)} → {payLabel(h.after.paymentMethod)}
                </>
              )}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
