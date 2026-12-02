import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon, PlusIcon, ScanIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { Monogram, Tag } from "@/components/ui";
import { listReception } from "@/lib/data/checkins";
import { getActiveMenus } from "@/lib/data/menus";
import { menuLabel, visitLabel } from "@/lib/data/reservations";
import { CHECKIN_METHOD_LABELS, roundUpToStep, WAITING_REASON_LABELS } from "@/lib/domain/checkin";
import { formatDateJa, jstDate, jstMinutes, minToHm } from "@/lib/domain/time";
import { getCheckinSettings, getSettings } from "@/lib/settings";
import { setReservationStatus } from "../reservations/actions";
import { dismissWaiting } from "./actions";
import { QuickAdd } from "./quick-add";

export const metadata: Metadata = { title: "受付" };

const fmtTime = (iso: string) => new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** ライブ受付: 受付待ち → 来店済 → 施術中 → 会計済 を当日分だけ並べる(来店があると自動で更新される) */
export default async function ReceptionPage() {
  const [c, s] = await Promise.all([getCheckinSettings(), getSettings()]);
  if (!c.enabled) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title="受付" />
        <p className="card text-center text-[14px] leading-relaxed text-soft">
          チェックイン機能は無効です。
          <Link href="/admin/settings/checkin" className="ml-1 text-accent underline">
            設定で有効にする
          </Link>
        </p>
      </div>
    );
  }
  const today = jstDate();
  const [{ waiting, arrived, inService, done }, allMenus] = await Promise.all([listReception(today), getActiveMenus()]);
  const menuOptions = allMenus.map((m) => ({ id: m.id, name: m.name, category: m.category, price: m.price, durationMin: m.durationMin }));
  const startNow = minToHm(roundUpToStep(jstMinutes(), s.slotStepMin));
  const columns = [
    { key: "arrived", title: "来店済", list: arrived, next: "in_service" as const, nextLabel: "施術開始" },
    { key: "in_service", title: "施術中", list: inService, next: null, nextLabel: "" },
    { key: "done", title: "会計済", list: done, next: null, nextLabel: "" },
  ];

  return (
    <div>
      <PageHeader
        title={`受付 ・ ${formatDateJa(today)}`}
        action={
          <Link href={`/admin/reservations/new?date=${today}&start=${startNow}&channel=walk_in`} className="btn-primary">
            <PlusIcon className="size-3" />
            飛び込みを登録
          </Link>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
        {/* 受付待ち: 予約のないご来店。スタッフが当日の予定に入れる */}
        <section className="space-y-2">
          <h3 className="section-title flex items-center gap-2">
            受付待ち {waiting.length > 0 && <span className="count-badge">{waiting.length}</span>}
          </h3>
          {waiting.length === 0 && <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-[13px] text-subtle">受付待ちはいません</p>}
          {waiting.map((w) => (
            <article key={w.id} className="card space-y-2.5">
              <div className="flex items-start gap-2.5">
                <Monogram name={w.customer.name} src={w.customer.linePictureUrl} />
                <div className="min-w-0 flex-1">
                  <Link href={`/admin/customers/${w.customerId}`} className="block truncate text-[15px] leading-tight font-medium hover:underline">
                    {w.customer.name} 様
                  </Link>
                  <p className="mt-1 text-[12px] text-subtle tabular-nums">
                    {fmtTime(w.createdAt)} 来店 ・ {CHECKIN_METHOD_LABELS[w.method]}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-[3px]">
                {!w.last && <Tag tone="purple">新規</Tag>}
                <Tag tone={w.note === "none" ? "neutral" : "orange"}>{WAITING_REASON_LABELS[(w.note as keyof typeof WAITING_REASON_LABELS) ?? "none"] ?? "当日の予約なし"}</Tag>
              </div>
              {w.todays.length > 0 && (
                <ul className="space-y-1 text-[13px]">
                  {w.todays.map((r) => (
                    <li key={r.id}>
                      <Link href={`/admin/reservations/${r.id}`} className="text-accent hover:underline">
                        {minToHm(r.startMin)}〜 {menuLabel(r.menus)}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {w.last ? (
                <p className="text-[12px] leading-relaxed text-soft">
                  前回 {formatDateJa(w.last.date)} ・ {visitLabel(w.last)}
                  {w.last.karte?.treatment && <span className="block">施術: {w.last.karte.treatment}</span>}
                </p>
              ) : (
                <p className="text-[12px] text-accent">初めてのご来店です</p>
              )}
              {/* メニュー・開始時刻はここで決める(お客様側では選ばせない) */}
              <div className="rounded-lg border border-dashed border-border p-2.5">
                <QuickAdd checkinId={w.id} customerId={w.customerId} date={today} start={startNow} menus={menuOptions} slotStepMin={s.slotStepMin} />
              </div>
              <div className="flex gap-1.5">
                <Link href={`/admin/customers/${w.customerId}`} className="btn-secondary flex-1">
                  カルテを開く
                </Link>
                <form action={dismissWaiting.bind(null, w.id)}>
                  <button className="btn-ghost">取り下げ</button>
                </form>
              </div>
            </article>
          ))}
        </section>

        {columns.map((col) => (
          <section key={col.key} className="space-y-2">
            <h3 className="section-title flex items-center gap-2">
              {col.title} {col.list.length > 0 && <span className="count-badge">{col.list.length}</span>}
            </h3>
            {col.list.length === 0 && <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-[13px] text-subtle">—</p>}
            {col.list.map((r) => (
              <article key={r.id} className="card space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <Monogram name={r.customer.name} src={r.customer.linePictureUrl} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/reservations/${r.id}`} className="block truncate text-[15px] leading-tight font-medium hover:underline">
                      {r.customer.name} 様
                    </Link>
                    <p className="mt-1 text-[12px] text-subtle tabular-nums">
                      予約 {minToHm(r.startMin)}–{minToHm(r.endMin)}
                      {r.checkedInAt && ` ・ ${fmtTime(r.checkedInAt)} 来店`}
                    </p>
                  </div>
                </div>
                <p className="truncate text-[13px] text-soft">{menuLabel(r.menus)}</p>
                <div className="flex flex-wrap gap-1.5">
                  {col.next && (
                    <form action={setReservationStatus.bind(null, r.id, col.next)}>
                      <button className="btn-primary">{col.nextLabel}</button>
                    </form>
                  )}
                  {col.key !== "done" && (
                    <Link href={`/admin/checkout/${r.id}`} className="btn-secondary">
                      会計へ
                    </Link>
                  )}
                  {col.key !== "done" && (
                    <Link href={`/admin/reservations/${r.id}/menus`} className="btn-ghost">
                      メニュー変更
                    </Link>
                  )}
                  <Link href={`/admin/customers/${r.customerId}`} className="btn-ghost">
                    カルテ
                    <ArrowRightIcon className="size-3" />
                  </Link>
                </div>
              </article>
            ))}
          </section>
        ))}
      </div>
      <p className="mt-5 flex items-center gap-1.5 text-[12px] text-subtle">
        <ScanIcon className="size-3" />
        お客様が受付の NFC タグ / QR からチェックインすると、この画面と通知が自動で更新されます。
      </p>
    </div>
  );
}
