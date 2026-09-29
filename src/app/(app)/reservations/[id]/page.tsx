import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { getLastVisit } from "@/lib/data/customers";
import { getReservation, menuLabel } from "@/lib/data/reservations";
import { PAYMENT_LABELS, yen } from "@/lib/domain/report";
import { formatDateJa, minToHm } from "@/lib/domain/time";
import { CHANNEL_LABELS, STATUS_LABELS, statusStyle } from "@/lib/labels";
import { voidCheckout } from "../../checkout/actions";
import { deleteReservation, setReservationStatus } from "../actions";
import { KarteForm } from "./karte-form";

export const metadata: Metadata = { title: "予約詳細" };

export default async function ReservationPage({ params }: PageProps<"/reservations/[id]">) {
  const { id } = await params;
  const r = await getReservation(Number(id));
  if (!r) notFound();
  const last = await getLastVisit(r.customerId, r.date);
  const menuTotal = r.menus.reduce((a, m) => a + m.price, 0);
  const status = (s: Parameters<typeof setReservationStatus>[1]) => setReservationStatus.bind(null, r.id, s);

  return (
    <div className="space-y-4">
      <PageHeader
        title="予約詳細"
        back={`/reservations?date=${r.date}`}
        action={
          r.status !== "done" && (
            <Link href={`/reservations/${r.id}/edit`} className="btn-secondary min-h-9 px-3">
              変更
            </Link>
          )
        }
      />

      <section className="card">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-sm tabular-nums text-muted">
              {formatDateJa(r.date)} {minToHm(r.startMin)}–{minToHm(r.endMin)}
            </p>
            <Link href={`/customers/${r.customerId}`} className="text-xl font-bold underline-offset-4 hover:underline">
              {r.customer.name} 様
            </Link>
            {r.customer.phone && (
              <p className="text-sm">
                <a href={`tel:${r.customer.phone}`} className="text-accent">
                  {r.customer.phone}
                </a>
              </p>
            )}
          </div>
          <span className="chip border" style={statusStyle(r.status)}>
            {STATUS_LABELS[r.status]}
          </span>
        </div>
        <dl className="mt-3 grid grid-cols-[5rem_1fr] gap-y-1 text-sm">
          <dt className="text-muted">メニュー</dt>
          <dd>{menuLabel(r.menus)}（{yen(menuTotal)}）</dd>
          <dt className="text-muted">受付</dt>
          <dd>{CHANNEL_LABELS[r.channel]}</dd>
          {r.note && (
            <>
              <dt className="text-muted">メモ</dt>
              <dd className="whitespace-pre-wrap">{r.note}</dd>
            </>
          )}
          {r.customer.notes && (
            <>
              <dt className="text-muted">顧客メモ</dt>
              <dd className="whitespace-pre-wrap">{r.customer.notes}</dd>
            </>
          )}
        </dl>

        {/* 状態に応じた操作 */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          {r.status === "booked" && (
            <>
              <form action={status("in_service")}>
                <button className="btn-primary w-full">来店・施術開始</button>
              </form>
              <Link href={`/checkout/${r.id}`} className="btn-secondary">
                会計へ
              </Link>
              <form action={status("cancelled")}>
                <button className="btn-secondary w-full">キャンセル</button>
              </form>
              <form action={status("no_show")}>
                <button className="btn-danger w-full">無断キャンセル</button>
              </form>
            </>
          )}
          {r.status === "in_service" && (
            <>
              <Link href={`/checkout/${r.id}`} className="btn-primary">
                会計する
              </Link>
              <form action={status("booked")}>
                <button className="btn-secondary w-full">予約状態に戻す</button>
              </form>
            </>
          )}
          {(r.status === "cancelled" || r.status === "no_show") && (
            <>
              <form action={status("booked")}>
                <button className="btn-secondary w-full">予約に戻す</button>
              </form>
              <form action={deleteReservation.bind(null, r.id)}>
                <button className="btn-danger w-full">予約を削除</button>
              </form>
            </>
          )}
        </div>

        {r.sale && (
          <div className="mt-4 rounded-xl bg-surface-2 p-3 text-sm">
            <p className="font-semibold">
              会計 {yen(r.sale.total)}（{PAYMENT_LABELS[r.sale.paymentMethod]}）
            </p>
            <ul className="mt-1 text-xs text-muted">
              {r.sale.items.map((i) => (
                <li key={i.id}>
                  {i.name} {yen(i.amount)}
                </li>
              ))}
            </ul>
            <form action={voidCheckout.bind(null, r.id)} className="mt-2 text-right">
              <button className="text-xs text-muted underline">会計を取り消す</button>
            </form>
          </div>
        )}
      </section>

      <section className="card">
        <h2 className="section-title">カルテ（今回）</h2>
        <KarteForm reservationId={r.id} karte={r.karte ?? null} />
      </section>

      <section className="card">
        <h2 className="section-title">前回の記録</h2>
        {last ? (
          <div className="text-sm">
            <p className="mb-1 text-xs font-semibold text-muted">
              {formatDateJa(last.date)}：{menuLabel(last.menus)}
            </p>
            {last.karte ? (
              <>
                {last.karte.treatment && <p>施術：{last.karte.treatment}</p>}
                {last.karte.recipe && <p>薬剤：{last.karte.recipe}</p>}
                {last.karte.memo && <p>メモ：{last.karte.memo}</p>}
              </>
            ) : (
              <p className="text-muted">カルテの記録はありません</p>
            )}
          </div>
        ) : (
          <p className="text-sm font-semibold text-accent">初めてのご来店です</p>
        )}
      </section>
    </div>
  );
}
