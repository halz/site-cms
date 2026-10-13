import type { Metadata } from "next";
import Link from "next/link";
import { FilterMenu, type FilterOption } from "@/components/filter-menu";
import { PlusIcon, SearchIcon, UploadIcon } from "@/components/icons";
import { Toolbar } from "@/components/page-header";
import { Tag } from "@/components/ui";
import { searchCustomers } from "@/lib/data/customers";
import { isLineMessagingReady } from "@/lib/data/line-messages";
import { BulkLineForm } from "./bulk-line";
import { filterCustomers, parseCustomerFilter } from "@/lib/domain/customer-filter";
import { yen } from "@/lib/domain/report";
import { diffDays, formatDateJa, isBirthdayMonthOf, jstDate } from "@/lib/domain/time";

export const metadata: Metadata = { title: "顧客" };
// まとめて LINE を送るときは人数分の API 呼び出しがある
export const maxDuration = 120;

export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  const sp = await searchParams;
  const query = typeof sp.q === "string" ? sp.q : "";
  const today = jstDate();
  const filter = parseCustomerFilter(sp);
  const [all, lineReady] = await Promise.all([searchCustomers(query, today), isLineMessagingReady()]);
  const list = filterCustomers(all, filter, today);
  const lineCount = list.filter((c) => c.lineUserId).length;

  // 現在のクエリを保ったまま1項目だけ差し替えたリンク
  const hrefWith = (key: string, value?: string) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v && k !== key) p.set(k, v);
    if (value) p.set(key, value);
    const qs = p.toString();
    return qs ? `/customers?${qs}` : "/customers";
  };
  const options = (key: string, items: [string | undefined, string][], current: string | undefined): FilterOption[] =>
    items.map(([value, label]) => ({ label, href: hrefWith(key, value), active: current === value }));

  const total = list.reduce((a, c) => a + c.totalSpent, 0);
  const visits = list.reduce((a, c) => a + c.visitCount, 0);

  return (
    <div className="-mx-4 -my-5 flex min-h-full flex-col lg:-mx-6">
      <div className="px-4 pt-5 lg:px-6">
        <Toolbar
          action={
            <>
              <Link href="/customers/import" className="btn-secondary">
                <UploadIcon className="size-3" />
                CSV 取り込み
              </Link>
              <Link href="/customers/new" className="btn-primary">
                <PlusIcon className="size-3" />
                顧客を追加
              </Link>
            </>
          }
        >
          <form className="relative w-full sm:w-auto">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-subtle" />
            <input
              name="q"
              defaultValue={query}
              placeholder="名前・ふりがな・電話"
              type="search"
              className="h-9 w-full rounded-full sm:w-[220px] bg-secondary pr-3 pl-8 text-foreground shadow-raised outline-none placeholder:text-subtle sm:h-[30px] sm:text-[12px]"
            />
            {Object.entries(sp).map(([k, v]) =>
              k !== "q" && typeof v === "string" ? <input key={k} type="hidden" name={k} value={v} /> : null,
            )}
          </form>
          <FilterMenu
            label="最終来店"
            options={options(
              "last",
              [
                [undefined, "すべて"],
                ["recent", "30日以内"],
                ["lapsed", "60日以上前"],
                ["none", "来店前"],
              ],
              filter.last,
            )}
          />
          <FilterMenu
            label="次回予約"
            options={options(
              "next",
              [
                [undefined, "すべて"],
                ["yes", "あり"],
                ["no", "なし"],
              ],
              filter.next,
            )}
          />
          <FilterMenu
            label="LINE"
            options={options(
              "line",
              [
                [undefined, "すべて"],
                ["1", "連携あり"],
              ],
              filter.line ? "1" : undefined,
            )}
          />
          <FilterMenu
            label="誕生月"
            options={options(
              "birthday",
              [
                [undefined, "すべて"],
                ["1", "今月"],
              ],
              filter.birthday ? "1" : undefined,
            )}
          />
        </Toolbar>
      </div>

      <BulkLineForm lineCount={lineCount} ready={lineReady}>
      <div className="flex-1 overflow-x-auto border-t border-border">
        <table className="w-full min-w-[860px] border-collapse text-[14px] leading-none">
          <thead>
            <tr className="border-b border-border text-left text-[12px] text-subtle">
              {lineReady && lineCount > 0 && <th className="w-8 pl-4 font-normal lg:pl-6" aria-label="LINE 送信の選択" />}
              <th className="sticky left-0 z-10 h-[38px] bg-background px-4 font-normal lg:px-6">名前</th>
              <th className="px-3 font-normal">電話</th>
              <th className="px-3 text-right font-normal">来店</th>
              <th className="px-3 font-normal">最終来店</th>
              <th className="px-3 text-right font-normal">累計</th>
              <th className="px-3 text-right font-normal">平均単価</th>
              <th className="px-3 font-normal">次回予約</th>
              <th className="px-3 pr-4 font-normal lg:pr-6">タグ</th>
            </tr>
          </thead>
          <tbody>
            {list.map((c) => {
              const days = c.lastVisitDate ? diffDays(c.lastVisitDate, today) : null;
              return (
                <tr key={c.id} className="group border-b border-border transition-colors hover:bg-hover">
                  {lineReady && lineCount > 0 && (
                    <td className="pl-4 lg:pl-6">
                      {c.lineUserId && <input type="checkbox" name="ids" value={c.id} className="size-4 accent-[var(--accent)]" aria-label={`${c.name} を選択`} />}
                    </td>
                  )}
                  <td className="sticky left-0 z-10 h-[42px] bg-background px-4 whitespace-nowrap group-hover:[background:linear-gradient(var(--hover),var(--hover)),var(--background)] lg:px-6">
                    <Link href={`/customers/${c.id}`} className="flex items-center gap-2.5">
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-[11px] text-soft shadow-raised">
                        {c.name.slice(0, 1)}
                      </span>
                      <span className="font-medium hover:underline">{c.name}</span>
                      {c.kana && <span className="text-[12px] text-subtle">{c.kana}</span>}
                    </Link>
                  </td>
                  <td className="px-3 whitespace-nowrap text-soft tabular-nums">{c.phone ?? "—"}</td>
                  <td className="px-3 text-right tabular-nums">{c.visitCount}</td>
                  <td className="px-3 whitespace-nowrap">
                    {c.lastVisitDate ? (
                      <span className="flex items-center gap-2 tabular-nums">
                        {formatDateJa(c.lastVisitDate)}
                        <span className="h-2 w-px bg-line-strong" />
                        <span className={days! >= 60 ? "text-warning" : "text-subtle"}>{days}日前</span>
                      </span>
                    ) : (
                      <span className="text-subtle">来店前</span>
                    )}
                  </td>
                  <td className="px-3 text-right whitespace-nowrap tabular-nums">{yen(c.totalSpent)}</td>
                  <td className="px-3 text-right whitespace-nowrap text-soft tabular-nums">{c.visitCount ? yen(c.averageSpent) : "—"}</td>
                  <td className="px-3 whitespace-nowrap tabular-nums">
                    {c.nextDate ? formatDateJa(c.nextDate) : <span className="text-subtle">—</span>}
                  </td>
                  <td className="px-3 pr-4 whitespace-nowrap lg:pr-6">
                    <span className="flex gap-[3px]">
                      {c.visitCount === 0 && <Tag tone="purple">新規</Tag>}
                      {c.visitCount >= 5 && <Tag tone="green">常連</Tag>}
                      {isBirthdayMonthOf(c.birthday, today) && <Tag tone="orange">誕生月</Tag>}
                      {!c.allowContact && <Tag tone="red">連絡不可</Tag>}
                      {c.lineUserId && <Tag tone="green">LINE</Tag>}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {list.length === 0 && (
          <p className="py-14 text-center text-[13px] text-subtle">
            {all.length ? "条件に合うお客様がいません" : "まだ顧客が登録されていません"}
          </p>
        )}
      </div>
      </BulkLineForm>

      <div className="grid grid-cols-2 gap-px border-t border-border p-px text-[12px] sm:grid-cols-4">
        <p className="p-3 outline-1 outline-border">
          <span className="font-medium text-foreground tabular-nums">{list.length}</span>
          <span className="text-subtle"> 名を表示</span>
        </p>
        <p className="p-3 text-subtle outline-1 outline-border">
          来店計 <span className="text-foreground tabular-nums">{visits}</span> 回
        </p>
        <p className="p-3 text-subtle outline-1 outline-border">
          累計 <span className="text-foreground tabular-nums">{yen(total)}</span>
        </p>
        <p className="p-3 text-subtle outline-1 outline-border">
          平均単価 <span className="text-foreground tabular-nums">{visits ? yen(Math.round(total / visits)) : "—"}</span>
        </p>
      </div>
    </div>
  );
}
