import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon } from "@/components/icons";
import { Toolbar } from "@/components/page-header";
import { Tag } from "@/components/ui";
import { getPromotions, toRule } from "@/lib/data/promotions";
import { isPromoAvailable } from "@/lib/domain/promotions";
import { yen } from "@/lib/domain/report";
import { formatDateJa, jstDate } from "@/lib/domain/time";
import { setPromotionActive } from "./actions";

export const metadata: Metadata = { title: "プロモーション" };

export default async function PromotionsPage() {
  const [list, today] = [await getPromotions(), jstDate()];

  return (
    <div className="space-y-4">
      <Toolbar
        action={
          <Link href="/admin/promotions/new" className="btn-primary">
            <PlusIcon className="size-3" />
            プロモーションを作成
          </Link>
        }
      >
        <p className="text-[13px] text-soft">
          メニューの組み合わせでセット価格に。会計時に条件を満たすと自動で割引されます（お客様ごとに外せます）。
        </p>
      </Toolbar>
      {list.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-[13px] text-subtle">まだプロモーションはありません</p>
      ) : (
        <ul className="list">
          {list.map((p) => {
            const rule = toRule(p);
            const live = isPromoAvailable(rule, today);
            const priceOf = (menuId: number) => p.items.find((i) => i.menuId === menuId)?.menu.price ?? 0;
            const regularMax = rule.slots.reduce((a, s) => a + Math.max(...s.map(priceOf)), 0);
            const status = !p.active ? "停止中" : live ? "適用中" : p.startDate && today < p.startDate ? "開始前" : "期間終了";
            return (
              <li key={p.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-center gap-2">
                    <Link href={`/admin/promotions/${p.id}`} className="truncate text-[14px] font-medium hover:underline">
                      {p.name}
                    </Link>
                    <Tag tone={live ? "green" : "neutral"}>{status}</Tag>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {rule.slots.map((s, i) => (
                      <span key={i} className="flex items-center gap-1">
                        {i > 0 && <PlusIcon className="size-3 text-subtle" />}
                        <Tag tone="blue">{s.map((id) => p.items.find((x) => x.menuId === id)?.menu.name).join(" / ")}</Tag>
                      </span>
                    ))}
                  </div>
                  <p className="text-[12px] text-subtle">
                    {p.startDate || p.endDate
                      ? `${p.startDate ? formatDateJa(p.startDate) : ""}〜${p.endDate ? formatDateJa(p.endDate) : ""}`
                      : "期間指定なし"}
                    ・利用 {p.uses}回・割引計 {yen(p.totalSaving)}
                  </p>
                </div>
                <div className="flex items-center gap-4 sm:text-right">
                  <div>
                    <p className="text-[18px] leading-none font-medium tabular-nums">{yen(p.setPrice)}</p>
                    {regularMax > p.setPrice && (
                      <p className="mt-1.5 text-[12px] text-success tabular-nums">最大 {yen(regularMax - p.setPrice)} お得</p>
                    )}
                  </div>
                  <form action={setPromotionActive.bind(null, p.id, !p.active)} className="ml-auto">
                    <button className="btn-secondary">{p.active ? "停止" : "再開"}</button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
