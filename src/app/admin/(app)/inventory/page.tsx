import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { FilterMenu, type FilterOption } from "@/components/filter-menu";
import { ClipboardIcon, PlusIcon, SearchIcon, UploadIcon } from "@/components/icons";
import { Toolbar } from "@/components/page-header";
import { Tag } from "@/components/ui";
import { ITEM_KINDS, type ItemKind } from "@/db/schema";
import { listCategories, listItems, listSuppliers } from "@/lib/data/inventory";
import { ITEM_KIND_LABELS, isLowStock, normalizeName, qty, stockValue } from "@/lib/domain/inventory";
import { yen } from "@/lib/domain/report";
import { KIND_TONES } from "@/lib/labels";

export const metadata: Metadata = { title: "在庫品目" };

export default async function InventoryPage({ searchParams }: PageProps<"/admin/inventory">) {
  await connection();
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const [items, categories, suppliers] = await Promise.all([
    listItems({ includeInactive: str("show") === "all" }),
    listCategories(),
    listSuppliers(),
  ]);

  const q = normalizeName(str("q") ?? "");
  const kind = ITEM_KINDS.includes(str("kind") as ItemKind) ? (str("kind") as ItemKind) : undefined;
  const cat = str("cat");
  const sup = str("sup");
  const low = str("low") === "1";
  const list = items.filter(
    (i) =>
      (!q || normalizeName(`${i.name} ${i.barcode ?? ""} ${i.sku ?? ""}`).includes(q)) &&
      (!kind || i.kind === kind) &&
      (!cat || (cat === "none" ? i.categoryId == null : String(i.categoryId) === cat)) &&
      (!sup || String(i.supplierId) === sup) &&
      (!low || isLowStock(i)),
  );

  const hrefWith = (key: string, value?: string) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v && k !== key) p.set(k, v);
    if (value) p.set(key, value);
    const qs = p.toString();
    return qs ? `/admin/inventory?${qs}` : "/admin/inventory";
  };
  const options = (key: string, entries: [string | undefined, string][], current: string | undefined): FilterOption[] =>
    entries.map(([value, label]) => ({ label, href: hrefWith(key, value), active: current === value }));

  const totalValue = list.reduce((a, i) => a + stockValue(i), 0);
  const lowCount = list.filter(isLowStock).length;

  return (
    <div className="-mx-4 -my-5 flex min-h-full flex-col lg:-mx-6">
      <div className="px-4 pt-5 lg:px-6">
        <Toolbar
          action={
            <>
              <Link href="/admin/inventory/import" className="btn-secondary">
                <UploadIcon className="size-3" />
                <span className="max-sm:hidden">CSV</span>インポート
              </Link>
              <Link href="/admin/stocktake" className="btn-secondary max-sm:hidden">
                <ClipboardIcon className="size-3" />
                棚卸し
              </Link>
              <Link href="/admin/inventory/new" className="btn-primary">
                <PlusIcon className="size-3" />
                品目を追加
              </Link>
            </>
          }
        >
          <form className="relative w-full sm:w-auto">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-subtle" />
            <input
              name="q"
              defaultValue={str("q") ?? ""}
              placeholder="品名・JAN・品番"
              type="search"
              className="h-9 w-full rounded-full bg-secondary pr-3 pl-8 text-foreground shadow-raised outline-none placeholder:text-subtle sm:h-[30px] sm:w-[220px] sm:text-[12px]"
            />
            {Object.entries(sp).map(([k, v]) =>
              k !== "q" && typeof v === "string" ? <input key={k} type="hidden" name={k} value={v} /> : null,
            )}
          </form>
          <FilterMenu
            label="種別"
            options={options("kind", [[undefined, "すべて"], ...ITEM_KINDS.map((k) => [k, ITEM_KIND_LABELS[k]] as [string, string])], kind)}
          />
          <FilterMenu
            label="カテゴリ"
            options={options(
              "cat",
              [[undefined, "すべて"], ...categories.map((c) => [String(c.id), c.name] as [string, string]), ["none", "未分類"]],
              cat,
            )}
          />
          {suppliers.length > 0 && (
            <FilterMenu
              label="仕入先"
              options={options("sup", [[undefined, "すべて"], ...suppliers.map((s) => [String(s.id), s.name] as [string, string])], sup)}
            />
          )}
          <FilterMenu label="在庫" options={options("low", [[undefined, "すべて"], ["1", "発注点以下"]], low ? "1" : undefined)} />
          <Link href="/admin/inventory/categories" className="btn-ghost">
            カテゴリを編集
          </Link>
        </Toolbar>
      </div>

      <div className="flex-1 overflow-x-auto border-t border-border">
        <table className="w-full min-w-[880px] border-collapse text-[14px] leading-none">
          <thead>
            <tr className="border-b border-border text-left text-[12px] text-subtle">
              <th className="sticky left-0 z-10 h-[38px] bg-background px-4 font-normal lg:px-6">品名</th>
              <th className="px-3 font-normal">種別</th>
              <th className="px-3 font-normal">カテゴリ</th>
              <th className="px-3 font-normal">仕入先</th>
              <th className="px-3 text-right font-normal">在庫</th>
              <th className="px-3 text-right font-normal">発注点</th>
              <th className="px-3 text-right font-normal">仕入単価</th>
              <th className="px-3 pr-4 text-right font-normal lg:pr-6">在庫金額</th>
            </tr>
          </thead>
          <tbody>
            {list.map((i) => (
              <tr key={i.id} className={`group border-b border-border transition-colors hover:bg-hover ${i.active ? "" : "opacity-50"}`}>
                <td className="sticky left-0 z-10 h-[46px] max-w-[320px] bg-background px-4 group-hover:[background:linear-gradient(var(--hover),var(--hover)),var(--background)] lg:px-6">
                  <Link href={`/admin/inventory/${i.id}`} className="block min-w-0">
                    <span className="block truncate font-medium hover:underline">{i.name}</span>
                    {(i.barcode || i.contentAmount) && (
                      <span className="mt-1 block truncate text-[11px] text-subtle tabular-nums">
                        {i.contentAmount ? `${qty(i.contentAmount)}${i.contentUnit ?? ""} / ${i.unit}` : ""}
                        {i.contentAmount && i.barcode ? " · " : ""}
                        {i.barcode ?? ""}
                      </span>
                    )}
                  </Link>
                </td>
                <td className="px-3 whitespace-nowrap">
                  <Tag tone={KIND_TONES[i.kind]}>{ITEM_KIND_LABELS[i.kind]}</Tag>
                </td>
                <td className="px-3 whitespace-nowrap text-soft">{i.categoryName ?? <span className="text-subtle">未分類</span>}</td>
                <td className="px-3 whitespace-nowrap text-soft">{i.supplierName ?? <span className="text-subtle">—</span>}</td>
                <td className="px-3 text-right whitespace-nowrap tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    {isLowStock(i) && <Tag tone="red">発注</Tag>}
                    <span className={i.stock < 0 ? "text-danger" : ""}>{qty(i.stock)}</span>
                    <span className="text-[12px] text-subtle">{i.unit}</span>
                  </span>
                </td>
                <td className="px-3 text-right whitespace-nowrap text-soft tabular-nums">{i.reorderPoint ? qty(i.reorderPoint) : "—"}</td>
                <td className="px-3 text-right whitespace-nowrap tabular-nums">{yen(i.cost)}</td>
                <td className="px-3 pr-4 text-right whitespace-nowrap tabular-nums lg:pr-6">{yen(stockValue(i))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {list.length === 0 && (
          <div className="py-14 text-center text-[13px] text-subtle">
            {items.length ? (
              "条件に合う品目がありません"
            ) : (
              <>
                <p>まだ品目が登録されていません</p>
                <p className="mt-3 flex justify-center gap-2">
                  <Link href="/admin/inventory/new" className="btn-primary">品目を追加</Link>
                  <Link href="/admin/inventory/import" className="btn-secondary">CSV で一括登録</Link>
                </p>
              </>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-px border-t border-border p-px text-[12px] sm:grid-cols-4">
        <p className="p-3 outline-1 outline-border">
          <span className="font-medium text-foreground tabular-nums">{list.length}</span>
          <span className="text-subtle"> 品目を表示</span>
        </p>
        <p className="p-3 text-subtle outline-1 outline-border">
          在庫金額 <span className="text-foreground tabular-nums">{yen(totalValue)}</span>
        </p>
        <p className="p-3 text-subtle outline-1 outline-border">
          発注点以下 <span className={`tabular-nums ${lowCount ? "text-danger" : "text-foreground"}`}>{lowCount}</span> 品目
        </p>
        <p className="p-3 text-subtle outline-1 outline-border">
          <Link href={hrefWith("show", str("show") === "all" ? undefined : "all")} className="hover:text-foreground hover:underline">
            {str("show") === "all" ? "使用中のみ表示" : "使わなくなった品目も表示"}
          </Link>
        </p>
      </div>
    </div>
  );
}
