import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BoxIcon, ScanIcon, TagIcon, TruckIcon } from "@/components/icons";
import { Empty, PageHeader } from "@/components/page-header";
import { InfoRow, Panel, PanelSection, Section, Stat, Tag } from "@/components/ui";
import { getItem } from "@/lib/data/inventory";
import { ITEM_KIND_LABELS, isLowStock, materialCost, MOVEMENT_KIND_LABELS, qty, stockValue } from "@/lib/domain/inventory";
import { yen } from "@/lib/domain/report";
import { formatDateJa } from "@/lib/domain/time";
import { KIND_TONES } from "@/lib/labels";
import { AdjustForm } from "./adjust-form";

export const metadata: Metadata = { title: "在庫品目" };

export default async function ItemPage({ params }: PageProps<"/admin/inventory/[id]">) {
  const { id } = await params;
  const item = await getItem(Number(id));
  if (!item) notFound();
  const perContent = item.contentAmount ? materialCost(item, 1) : null;

  return (
    <div>
      <PageHeader
        title="在庫品目"
        back="/admin/inventory"
        action={
          <Link href={`/admin/inventory/${item.id}/edit`} className="btn-secondary">
            編集
          </Link>
        }
      />
      <div className="grid items-start gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        <Panel>
          <PanelSection>
            <h2 className="text-[17px] leading-snug font-semibold">{item.name}</h2>
            <div className="mt-2 flex flex-wrap gap-[3px]">
              <Tag tone={KIND_TONES[item.kind]}>{ITEM_KIND_LABELS[item.kind]}</Tag>
              {isLowStock(item) && <Tag tone="red">発注点以下</Tag>}
              {!item.active && <Tag>使用停止</Tag>}
            </div>
          </PanelSection>
          <PanelSection>
            <div className="grid grid-cols-2 gap-2">
              <Stat label="在庫" value={`${qty(item.stock)} ${item.unit}`} accent={isLowStock(item)} />
              <Stat label="在庫金額" value={yen(stockValue(item))} />
              <Stat label="仕入単価" value={yen(item.cost)} />
              <Stat label="発注点" value={item.reorderPoint ? `${qty(item.reorderPoint)} ${item.unit}` : "—"} />
            </div>
          </PanelSection>
          <PanelSection title="在庫を調整">
            <AdjustForm itemId={item.id} unit={item.unit} active={item.active} />
          </PanelSection>
          <PanelSection title="基本情報">
            <InfoRow icon={<TagIcon className="size-3" />} label="カテゴリ">
              {item.category?.name ?? <span className="text-subtle">未分類</span>}
            </InfoRow>
            <InfoRow icon={<TruckIcon className="size-3" />} label="仕入先">
              {item.supplier ? (
                <Link href={`/admin/suppliers/${item.supplier.id}`} className="text-accent hover:underline">
                  {item.supplier.name}
                </Link>
              ) : (
                <span className="text-subtle">—</span>
              )}
            </InfoRow>
            <InfoRow icon={<ScanIcon className="size-3" />} label="バーコード">
              <span className="tabular-nums">{item.barcode ?? <span className="text-subtle">未登録</span>}</span>
            </InfoRow>
            <InfoRow icon={<BoxIcon className="size-3" />} label="内容量">
              {item.contentAmount ? (
                <>
                  {qty(item.contentAmount)}
                  {item.contentUnit} / {item.unit}
                  <span className="ml-2 text-[12px] text-subtle">
                    1{item.contentUnit}あたり ¥{perContent!.toFixed(perContent! < 10 ? 2 : 1)}
                  </span>
                </>
              ) : (
                <span className="text-subtle">—</span>
              )}
            </InfoRow>
            {item.sku && <InfoRow label="品番">{item.sku}</InfoRow>}
            {item.price != null && <InfoRow label="販売価格">{yen(item.price)}</InfoRow>}
            {item.notes && (
              <p className="mt-3 rounded-lg border border-border bg-hover px-3 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap">
                {item.notes}
              </p>
            )}
          </PanelSection>
        </Panel>

        <Section title="入出庫の履歴">
          {item.movements.length === 0 ? (
            <Empty>まだ履歴はありません</Empty>
          ) : (
            <ul className="list">
              {item.movements.map((m) => {
                const href =
                  m.kind === "purchase" && m.refId ? `/admin/purchases/${m.refId}` : m.kind === "stocktake" && m.refId ? `/admin/stocktake/${m.refId}` : null;
                const body = (
                  <div className="flex items-center gap-3 px-4 py-3 text-[14px]">
                    <span className="w-24 shrink-0 tabular-nums">{formatDateJa(m.date)}</span>
                    <span className="w-20 shrink-0 text-soft">{MOVEMENT_KIND_LABELS[m.kind]}</span>
                    <span className="min-w-0 flex-1 truncate text-[13px] text-subtle">{m.note ?? ""}</span>
                    <span className={`tabular-nums ${m.quantity > 0 ? "text-success" : "text-danger"}`}>
                      {m.quantity > 0 ? "+" : ""}
                      {qty(m.quantity)}
                    </span>
                  </div>
                );
                return <li key={m.id}>{href ? <Link href={href} className="block transition-colors hover:bg-hover">{body}</Link> : body}</li>;
              })}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
