import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { db } from "@/db/client";
import type { ReservationStatus } from "@/db/schema";
import { isGodMode } from "@/lib/auth";
import { findDeletion } from "@/lib/data/audit";
import { actorLabel } from "@/lib/domain/audit";
import { formatDateJa } from "@/lib/domain/time";
import { STATUS_LABELS } from "@/lib/labels";

type DeletedDetails = { date?: string; start?: string; end?: string; status?: ReservationStatus; customerId?: number; customerName?: string | null; menus?: string[] };

const dateTimeJa = (iso: string) =>
  new Date(iso).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit" });

/**
 * 削除済みの予約を開いたとき(古いタブ・通知・監査ログのリンクなど)。監査ログの削除の記録から、何をいつ削除したかを出す。
 * 記録が無ければ共通の「見つかりません」
 */
export async function DeletedReservation({ id }: { id: number }) {
  const log = await findDeletion("reservation", id);
  if (!log) notFound();
  const god = await isGodMode();
  const d = (log.details ?? {}) as DeletedDetails;
  const customer = d.customerId ? await db.query.customers.findFirst({ where: (c, { eq }) => eq(c.id, d.customerId!), columns: { id: true, name: true } }) : null;
  const name = customer?.name ?? d.customerName ?? null;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="削除された予約" back={d.date ? `/admin/reservations?date=${d.date}` : "/admin/reservations"} />
      <section className="card space-y-4">
        <div className="rounded-lg border border-[var(--danger)] px-3 py-2.5 text-[14px] leading-relaxed text-danger">
          この予約は {dateTimeJa(log.createdAt)} に削除されました。元に戻すことはできません。
        </div>
        <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-2 text-[14px]">
          <dt className="text-soft">予約番号</dt>
          <dd className="tabular-nums">#{id}</dd>
          {d.date && (
            <>
              <dt className="text-soft">日時</dt>
              <dd className="tabular-nums">
                {formatDateJa(d.date)} {d.start}
                {d.end && `〜${d.end}`}
              </dd>
            </>
          )}
          <dt className="text-soft">お客様</dt>
          <dd>
            {customer ? (
              <Link href={`/admin/customers/${customer.id}`} className="text-accent hover:underline">
                {name} 様
              </Link>
            ) : name ? (
              `${name} 様`
            ) : (
              <span className="text-subtle">—</span>
            )}
          </dd>
          {d.menus && d.menus.length > 0 && (
            <>
              <dt className="text-soft">メニュー</dt>
              <dd>{d.menus.join("、")}</dd>
            </>
          )}
          {d.status && (
            <>
              <dt className="text-soft">削除前の状態</dt>
              <dd>{STATUS_LABELS[d.status] ?? d.status}</dd>
            </>
          )}
          {god && (
            <>
              <dt className="text-soft">削除した人</dt>
              <dd>{actorLabel(log.actor)}</dd>
            </>
          )}
        </dl>
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          <Link href={d.date ? `/admin/reservations?date=${d.date}` : "/admin/reservations"} className="btn-primary">
            その日の予約一覧へ
          </Link>
          {customer && (
            <Link href={`/admin/customers/${customer.id}`} className="btn-secondary">
              お客様のカルテへ
            </Link>
          )}
          {god && (
            <Link href={`/admin/audit?target=reservation:${id}`} className="btn-ghost">
              監査ログで見る
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
