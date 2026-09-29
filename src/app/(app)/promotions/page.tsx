import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon } from "@/components/icons";
import { Empty, PageHeader } from "@/components/page-header";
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
      <PageHeader
        title="プロモーション"
        action={
          <Link href="/promotions/new" className="btn-primary min-h-9 px-3">
            <PlusIcon className="size-4" />
            新規
          </Link>
        }
      />
      <p className="text-xs text-muted">
        メニューの組み合わせでセット価格にするプロモーションです。会計時に条件を満たすと自動で割引行が入ります（お客様ごとに外すこともできます）。
      </p>
      {list.length === 0 ? (
        <Empty>まだプロモーションはありません</Empty>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {list.map((p) => {
            const rule = toRule(p);
            const live = isPromoAvailable(rule, today);
            const priceOf = (menuId: number) => p.items.find((i) => i.menuId === menuId)?.menu.price ?? 0;
            const regularMax = rule.slots.reduce((a, s) => a + Math.max(...s.map(priceOf)), 0);
            const status = !p.active ? "停止中" : live ? "適用中" : p.startDate && today < p.startDate ? "開始前" : "期間終了";
            return (
              <li key={p.id} className={`card space-y-2 ${live ? "" : "opacity-70"}`}>
                <div className="flex items-start gap-2">
                  <Link href={`/promotions/${p.id}`} className="flex-1 font-bold">
                    {p.name}
                  </Link>
                  <span className={`chip ${live ? "bg-[var(--st-done-bg)] text-[var(--st-done)]" : "bg-surface-2 text-muted"}`}>{status}</span>
                </div>
                <p className="text-sm">
                  {rule.slots
                    .map((s) => s.map((id) => p.items.find((i) => i.menuId === id)?.menu.name).join(" / "))
                    .map((label, i) => (
                      <span key={i}>
                        {i > 0 && <span className="mx-1 text-muted">＋</span>}
                        <span className="rounded bg-surface-2 px-1.5 py-0.5">{label}</span>
                      </span>
                    ))}
                </p>
                <p className="text-sm">
                  <span className="text-lg font-bold text-accent">{yen(p.setPrice)}</span>
                  {regularMax > p.setPrice && <span className="ml-2 text-xs text-muted">通常 最大{yen(regularMax)}（{yen(regularMax - p.setPrice)} お得）</span>}
                </p>
                <div className="flex items-center gap-2 text-xs text-muted">
                  <span className="flex-1">
                    {p.startDate || p.endDate
                      ? `${p.startDate ? formatDateJa(p.startDate) : ""}〜${p.endDate ? formatDateJa(p.endDate) : ""}`
                      : "期間指定なし"}
                    ・利用 {p.uses}回（割引計 {yen(p.totalSaving)}）
                  </span>
                  <form action={setPromotionActive.bind(null, p.id, !p.active)}>
                    <button className="btn-secondary min-h-8 px-3 text-xs">{p.active ? "停止" : "再開"}</button>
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
