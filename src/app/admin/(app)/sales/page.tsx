import type { Metadata } from "next";
import Link from "next/link";
import { FilterMenu, type FilterOption } from "@/components/filter-menu";
import { SearchIcon, TableIcon } from "@/components/icons";
import { Toolbar } from "@/components/page-header";
import { PAYMENT_METHODS, type PaymentMethod } from "@/db/schema";
import { listSalesHistory } from "@/lib/data/sales-history";
import { PAYMENT_LABELS, yen } from "@/lib/domain/report";
import { filterRows, itemSummary, PERIOD_LABELS, periodRange, PERIODS, type Period, summarizeRows } from "@/lib/domain/sales-history";
import { formatDateJa, isValidDate, jstDate } from "@/lib/domain/time";
import { canEditSale, canVoidSale, isGodMode } from "@/lib/auth";
import { SaleModal, VoidedSaleModal } from "./sale-modal";

export const metadata: Metadata = { title: "会計履歴" };

const PAGE_SIZE = 100;
const time = (iso: string) => new Date(iso).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" });

export default async function SalesHistoryPage({ searchParams }: PageProps<"/admin/sales">) {
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const today = jstDate();

  // 期間: プリセット(既定は今日)か from〜to
  const custom = isValidDate(str("from")) && isValidDate(str("to")) && str("from")! <= str("to")!;
  const period: Period | null = custom ? null : PERIODS.includes(str("period") as Period) ? (str("period") as Period) : "today";
  const { from, to } = period ? periodRange(period, today) : { from: str("from")!, to: str("to")! };

  const q = str("q") ?? "";
  const pay = PAYMENT_METHODS.includes(str("pay") as PaymentMethod) ? (str("pay") as PaymentMethod) : undefined;
  const kind = str("kind") === "product" || str("kind") === "discount" ? str("kind") : undefined;
  const state = str("state") === "edited" || str("state") === "voided" ? str("state") : undefined;
  const page = Math.max(1, Number(str("page")) || 1);

  // 削除した会計・修正の回数・その絞り込みはオーナー(Godmode)だけ
  const [god, canEdit, canVoid] = await Promise.all([isGodMode(), canEditSale(), canVoidSale()]);
  const all = await listSalesHistory(from, to, { includeAudit: god });
  const rows = filterRows(all, { q, payment: pay ? [pay] : undefined, product: kind === "product", discount: kind === "discount", edited: god && state === "edited", voided: god && state === "voided" });
  const sum = summarizeRows(rows);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // 今の条件を保ったまま差し替えたリンク(モーダルとページは外す)
  const hrefWith = (patch: Record<string, string | undefined>, keep: string[] = []) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v && !(k in patch) && (!["sale", "void", "page"].includes(k) || keep.includes(k))) p.set(k, v);
    for (const [k, v] of Object.entries(patch)) if (v) p.set(k, v);
    const qs = p.toString();
    return qs ? `/admin/sales?${qs}` : "/admin/sales";
  };
  const options = (key: string, items: [string | undefined, string][], current: string | undefined): FilterOption[] =>
    items.map(([value, label]) => ({ label, href: hrefWith({ [key]: value }), active: current === value }));
  const listHref = hrefWith({}, ["page"]);
  const rowHref = (r: (typeof rows)[number]) => hrefWith(r.voided ? { void: String(r.voidLogId) } : { sale: String(r.saleId) }, ["page"]);

  const saleId = Number(str("sale")) || null;
  const voidId = god ? Number(str("void")) || null : null;
  const rangeLabel = from === to ? formatDateJa(from) : `${formatDateJa(from)} 〜 ${formatDateJa(to)}`;

  return (
    <div className="-mx-4 -my-5 flex min-h-full flex-col lg:-mx-6">
      <div className="space-y-3 px-4 pt-5 lg:px-6">
        <Toolbar
          action={
            <a href={`/api/export/sales?from=${from}&to=${to}`} className="btn-secondary">
              <TableIcon className="size-3" />
              CSV
            </a>
          }
        >
          <form className="relative w-full sm:w-auto">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-subtle" />
            <input
              name="q"
              defaultValue={q}
              placeholder="顧客名・伝票番号・品目"
              type="search"
              className="h-9 w-full rounded-full bg-secondary pr-3 pl-8 text-foreground shadow-raised outline-none placeholder:text-subtle sm:h-[30px] sm:w-[220px] sm:text-[12px]"
            />
            {Object.entries(sp).map(([k, v]) => (!["q", "sale", "void", "page"].includes(k) && typeof v === "string" ? <input key={k} type="hidden" name={k} value={v} /> : null))}
          </form>
          <FilterMenu label="支払方法" options={options("pay", [[undefined, "すべて"], ...PAYMENT_METHODS.map((p) => [p, PAYMENT_LABELS[p]] as [string, string])], pay)} />
          <FilterMenu
            label="内容"
            options={options(
              "kind",
              [
                [undefined, "すべて"],
                ["product", "物販あり"],
                ["discount", "割引あり"],
              ],
              kind,
            )}
          />
          {god && (
          <FilterMenu
            label="状態"
            options={options(
              "state",
              [
                [undefined, "すべて"],
                ["edited", "修正あり"],
                ["voided", "削除済み"],
              ],
              state,
            )}
          />
          )}
        </Toolbar>

        {/* 期間 */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full bg-secondary p-0.5 text-[13px] shadow-raised sm:text-[12px]" role="group" aria-label="期間">
            {PERIODS.map((p) => (
              <Link
                key={p}
                href={hrefWith({ period: p === "today" ? undefined : p, from: undefined, to: undefined })}
                aria-current={period === p ? "page" : undefined}
                className={`flex h-8 items-center rounded-full px-3 transition-colors sm:h-[26px] ${period === p ? "bg-primary text-primary-foreground" : "text-soft hover:text-foreground"}`}
              >
                {PERIOD_LABELS[p]}
              </Link>
            ))}
          </div>
          <form className="flex flex-wrap items-center gap-1.5 text-[12px]">
            {Object.entries(sp).map(([k, v]) => (!["from", "to", "period", "sale", "void", "page"].includes(k) && typeof v === "string" ? <input key={k} type="hidden" name={k} value={v} /> : null))}
            <input type="date" name="from" defaultValue={from} className="field h-8 w-[132px] py-0 text-[12px]" aria-label="開始日" required />
            <span className="text-subtle">〜</span>
            <input type="date" name="to" defaultValue={to} className="field h-8 w-[132px] py-0 text-[12px]" aria-label="終了日" required />
            <button className={`h-8 rounded-full px-3 ${custom ? "bg-primary text-primary-foreground" : "btn-ghost"}`}>期間で表示</button>
          </form>
          <span className="text-[12px] text-subtle tabular-nums">{rangeLabel}</span>
        </div>

        {/* 集計 */}
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4 lg:grid-cols-[repeat(4,1fr)_2fr]">
          <Kpi label="売上合計" value={yen(sum.total)} strong />
          <Kpi label="件数" value={`${sum.count}件`} sub={sum.voidedCount ? `削除 ${sum.voidedCount}件` : undefined} />
          <Kpi label="客単価" value={yen(sum.average)} />
          <Kpi label="割引" value={sum.discount ? yen(-sum.discount) : yen(0)} sub={sum.productTotal ? `物販 ${yen(sum.productTotal)}` : undefined} />
          <div className="col-span-2 bg-background px-4 py-3 sm:col-span-4 lg:col-span-1">
            <p className="text-[11px] text-subtle">支払方法別</p>
            <div className="mt-1.5 grid grid-cols-4 gap-2 text-[12px]">
              {PAYMENT_METHODS.map((p) => (
                <div key={p}>
                  <span className="block text-subtle">{PAYMENT_LABELS[p]}</span>
                  <span className="block font-medium tabular-nums">{yen(sum.byPayment[p])}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 一覧 */}
      <div className="mt-4 flex-1 border-t border-border">
        <div className="hidden h-[38px] grid-cols-[64px_92px_minmax(0,1.2fr)_minmax(0,1.6fr)_72px_80px_96px_84px] items-center gap-3 border-b border-border px-4 text-[12px] text-subtle md:grid lg:px-6">
          <span>伝票</span>
          <span>日時</span>
          <span>お客様・担当</span>
          <span>品目</span>
          <span>支払</span>
          <span className="text-right">割引</span>
          <span className="text-right">合計</span>
          <span>状態</span>
        </div>
        {shown.length === 0 ? (
          <p className="py-14 text-center text-[13px] text-subtle">{all.length ? "条件に合う会計はありません" : "この期間の会計はありません"}</p>
        ) : (
          <ul>
            {shown.map((r) => {
              const discount = r.items.filter((i) => i.kind === "discount").reduce((a, i) => a + i.amount, 0);
              const selected = (r.saleId != null && r.saleId === saleId) || (r.voidLogId != null && r.voidLogId === voidId);
              return (
                <li key={r.key} className="border-b border-border">
                  <Link
                    href={rowHref(r)}
                    scroll={false}
                    className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-4 py-2.5 text-[13px] transition-colors hover:bg-hover md:h-11 md:grid-cols-[64px_92px_minmax(0,1.2fr)_minmax(0,1.6fr)_72px_80px_96px_84px] md:py-0 lg:px-6 ${selected ? "bg-hover" : ""} ${r.voided ? "text-subtle" : ""}`}
                  >
                    <span className="hidden text-subtle tabular-nums md:block">{r.saleId ? `#${r.saleId}` : "—"}</span>
                    <span className="hidden tabular-nums md:block">
                      {from !== to && <span className="mr-1 text-subtle">{formatDateJa(r.date).replace(/\(.\)/, "")}</span>}
                      {time(r.at)}
                    </span>
                    <span className="min-w-0 truncate">
                      <span className={`font-medium ${r.voided ? "line-through" : ""}`}>{r.customer} 様</span>
                      {r.staff && <span className="ml-1.5 text-[12px] text-subtle">{r.staff}</span>}
                      <span className="ml-1.5 text-[12px] text-subtle tabular-nums md:hidden">
                        {r.saleId ? `#${r.saleId} ・ ` : ""}
                        {from !== to ? `${formatDateJa(r.date)} ` : ""}
                        {time(r.at)}
                      </span>
                    </span>
                    <span className={`text-right font-semibold tabular-nums md:order-last md:hidden ${r.voided ? "line-through" : ""}`}>{yen(r.total)}</span>
                    <span className="min-w-0 truncate text-[12px] text-soft md:text-[13px]">{itemSummary(r.items)}</span>
                    <span className="flex items-center justify-end gap-1.5 md:hidden">
                      <PayChip p={r.paymentMethod} />
                      <StateChip voided={r.voided} edits={r.edits} />
                    </span>
                    <span className="hidden md:block">
                      <PayChip p={r.paymentMethod} />
                    </span>
                    <span className="hidden text-right text-success tabular-nums md:block">{discount ? yen(discount) : ""}</span>
                    <span className={`hidden text-right font-semibold tabular-nums md:block ${r.voided ? "line-through" : ""}`}>{yen(r.total)}</span>
                    <span className="hidden md:block">
                      <StateChip voided={r.voided} edits={r.edits} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {pages > 1 && (
          <nav className="flex items-center justify-center gap-2 py-4 text-[13px]" aria-label="ページ">
            {page > 1 && (
              <Link href={hrefWith({ page: String(page - 1) })} className="btn-ghost">
                前へ
              </Link>
            )}
            <span className="text-subtle tabular-nums">
              {page} / {pages}（{rows.length}件）
            </span>
            {page < pages && (
              <Link href={hrefWith({ page: String(page + 1) })} className="btn-ghost">
                次へ
              </Link>
            )}
          </nav>
        )}
      </div>

      {saleId && <SaleModal saleId={saleId} closeHref={listHref} selfHref={hrefWith({ sale: String(saleId) }, ["page"])} god={god} canEdit={canEdit} canVoid={canVoid} />}
      {voidId && <VoidedSaleModal logId={voidId} closeHref={listHref} />}
    </div>
  );
}

function Kpi({ label, value, sub, strong }: { label: string; value: string; sub?: string; strong?: boolean }) {
  return (
    <div className="bg-background px-4 py-3">
      <p className="text-[11px] text-subtle">{label}</p>
      <p className={`mt-1 leading-none tabular-nums ${strong ? "text-[22px] font-semibold" : "text-[17px] font-medium"}`}>{value}</p>
      {sub && <p className="mt-1 text-[11px] text-subtle tabular-nums">{sub}</p>}
    </div>
  );
}

const PAY_COLORS: Record<PaymentMethod, string> = { cash: "green", card: "blue", qr: "purple", other: "neutral" };

function PayChip({ p }: { p: PaymentMethod }) {
  const c = PAY_COLORS[p];
  return (
    <span className="chip border" style={{ background: `var(--tag-${c}-bg)`, borderColor: `var(--tag-${c}-border)`, color: `var(--tag-${c}-text)` }}>
      {PAYMENT_LABELS[p]}
    </span>
  );
}

function StateChip({ voided, edits }: { voided: boolean; edits: number }) {
  if (voided) return <span className="chip border border-[var(--danger)] text-danger">削除済み</span>;
  if (edits) return <span className="chip border border-[var(--tag-orange-border)] bg-[var(--tag-orange-bg)] text-[var(--tag-orange-text)]">修正 {edits}回</span>;
  return null;
}
