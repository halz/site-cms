import type { Metadata } from "next";
import Link from "next/link";
import { DateNav } from "@/components/date-nav";
import { ArrowRightIcon, ScissorsIcon, TagIcon, UsersIcon, YenIcon } from "@/components/icons";
import { Toolbar } from "@/components/page-header";
import { Panel, PanelSection, Section, SegmentBar, Stat, Tag } from "@/components/ui";
import type { PaymentMethod } from "@/db/schema";
import { computeDailySummary, getClosedReport, listCashEntries } from "@/lib/data/reports";
import { CashEntries } from "./cash-entries";
import { getReservationsForDate, visitLabel } from "@/lib/data/reservations";
import { PAYMENT_LABELS, yen } from "@/lib/domain/report";
import { isValidDate, jstDate, monthOf } from "@/lib/domain/time";
import { closeDayAction } from "./actions";

export const metadata: Metadata = { title: "売上" };

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const sp = await searchParams;
  const today = jstDate();
  const date = typeof sp.date === "string" && isValidDate(sp.date) ? sp.date : today;

  const [summary, closed, dayRes, entries] = await Promise.all([
    computeDailySummary(date),
    getClosedReport(date),
    getReservationsForDate(date),
    listCashEntries(date, date),
  ]);
  const paid = dayRes.filter((r) => r.sale);
  const changedSinceClose = closed && (closed.snapshot.total !== summary.total || (closed.snapshot.net ?? closed.snapshot.total) !== summary.net);

  const payments = (Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((p) => ({ p, amount: summary.byPayment[p] }));
  const maxPay = Math.max(1, ...payments.map((x) => x.amount));

  return (
    <div className="space-y-6">
      <Toolbar
        action={
          <>
            {date <= today && (
              <form action={closeDayAction.bind(null, date)}>
                <button className="btn-secondary">{closed ? "締め直す" : "日報を締める"}</button>
              </form>
            )}
            <a href={`/api/export/daily?from=${date}&to=${date}`} className="btn-ghost">
              この日を CSV
            </a>
            <Link href={`/admin/reports/monthly?month=${monthOf(date)}`} className="btn-ghost">
              月次・CSV
              <ArrowRightIcon className="size-3" />
            </Link>
          </>
        }
      >
        <DateNav date={date} today={today} basePath="/admin/reports" />
        {closed ? (
          <Tag tone={changedSinceClose ? "amber" : "green"}>{changedSinceClose ? "締め後に変更あり" : "締め済み"}</Tag>
        ) : (
          <Tag>未締め・翌朝に自動で締まります</Tag>
        )}
      </Toolbar>

      <Panel>
        <PanelSection>
          <p className="text-[12px] text-soft">売上合計</p>
          <p className="mt-2 text-[28px] leading-none font-semibold tracking-[-0.01em] tabular-nums">{yen(summary.total)}</p>
          {(summary.cancelled > 0 || summary.noShow > 0) && (
            <p className="mt-2 text-[12px] text-subtle">
              キャンセル {summary.cancelled}件（うち無断 {summary.noShow}件）
            </p>
          )}
        </PanelSection>
        <PanelSection>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <Stat label="客数" icon={<UsersIcon className="size-3" />} value={`${summary.salesCount}人`} />
            <Stat label="客単価" icon={<YenIcon className="size-3" />} value={yen(summary.averagePerCustomer)} />
            <Stat label="新規 / 再来" value={`${summary.newCustomers} / ${summary.repeatCustomers}`} />
            <Stat label="施術" icon={<ScissorsIcon className="size-3" />} value={yen(summary.serviceTotal)} />
            <Stat label="物販" value={yen(summary.productTotal)} />
            <Stat label="割引" icon={<TagIcon className="size-3" />} value={yen(summary.discountTotal)} />
          </div>
        </PanelSection>
        <PanelSection title="支払方法別">
          <ul className="space-y-2.5">
            {payments.map(({ p, amount }) => (
              <li key={p} className="flex items-center gap-3 text-[13px]">
                <span className="w-16 shrink-0 text-soft">{PAYMENT_LABELS[p]}</span>
                <SegmentBar value={amount / maxPay} segments={32} className="flex-1" />
                <span className="w-20 shrink-0 text-right tabular-nums">{yen(amount)}</span>
              </li>
            ))}
          </ul>
        </PanelSection>
      </Panel>

      <Section title="収入・支出の調整">
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="収入" value={yen(summary.incomeTotal)} />
          <Stat label="支出" value={yen(summary.expenseTotal)} />
          <Stat label="差し引き（売上＋収入−支出）" value={yen(summary.net)} />
          <Stat label="現金の差し引き" value={yen(summary.cashNet)} />
        </div>
        <CashEntries date={date} entries={entries} />
      </Section>

      <Section title="会計一覧">
        {paid.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-[13px] text-subtle">この日の会計はありません</p>
        ) : (
          <ul className="list">
            {paid.map((r) => (
              <li key={r.id}>
                <Link href={`/admin/reservations/${r.id}`} className="flex h-11 items-center gap-3 px-4 text-[14px] transition-colors hover:bg-hover">
                  <span className="min-w-0 flex-1 truncate">
                    {r.customer.name} 様 <span className="text-[12px] text-subtle">{visitLabel(r)}</span>
                  </span>
                  <Tag>{PAYMENT_LABELS[r.sale!.paymentMethod]}</Tag>
                  <span className="w-20 text-right font-medium tabular-nums">{yen(r.sale!.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
