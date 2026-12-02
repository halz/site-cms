import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChatIcon, ChevronRight, HomeIcon, PhoneIcon, ReceiptIcon, UsersIcon } from "@/components/icons";
import { Empty, PageHeader } from "@/components/page-header";
import { InfoRow, Monogram, Panel, PanelSection, Section, Tag } from "@/components/ui";
import { getSupplier } from "@/lib/data/inventory";
import { isLowStock, qty } from "@/lib/domain/inventory";
import { yen } from "@/lib/domain/report";
import { formatDateJa } from "@/lib/domain/time";
import { SupplierToggle } from "./supplier-toggle";

export const metadata: Metadata = { title: "仕入先" };

export default async function SupplierPage({ params }: PageProps<"/admin/suppliers/[id]">) {
  const { id } = await params;
  const s = await getSupplier(Number(id));
  if (!s) notFound();
  const low = s.items.filter((i) => i.active && isLowStock(i));

  return (
    <div>
      <PageHeader
        title="仕入先"
        back="/admin/suppliers"
        action={
          <>
            <Link href={`/admin/purchases/new?supplier=${s.id}`} className="btn-primary">
              <ReceiptIcon className="size-3" />
              伝票を登録
            </Link>
            <Link href={`/admin/suppliers/${s.id}/edit`} className="btn-secondary">
              編集
            </Link>
          </>
        }
      />
      <div className="grid items-start gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        <Panel>
          <PanelSection>
            <div className="flex items-center gap-3.5">
              <Monogram name={s.name} size="lg" />
              <div className="min-w-0">
                <h2 className="truncate text-[17px] font-semibold">{s.name}</h2>
                {!s.active && <Tag className="mt-1.5">取引停止</Tag>}
              </div>
            </div>
          </PanelSection>
          <PanelSection title="連絡先">
            <InfoRow icon={<UsersIcon className="size-3" />} label="担当者">
              {s.contactName ?? <span className="text-subtle">—</span>}
            </InfoRow>
            <InfoRow icon={<PhoneIcon className="size-3" />} label="電話">
              {s.phone ? (
                <a href={`tel:${s.phone}`} className="text-accent tabular-nums hover:underline">
                  {s.phone}
                </a>
              ) : (
                <span className="text-subtle">—</span>
              )}
            </InfoRow>
            <InfoRow icon={<ChatIcon className="size-3" />} label="メール">
              {s.email ? (
                <a href={`mailto:${s.email}`} className="text-accent hover:underline">
                  {s.email}
                </a>
              ) : (
                <span className="text-subtle">—</span>
              )}
            </InfoRow>
            <InfoRow icon={<HomeIcon className="size-3" />} label="URL">
              {s.website ? (
                <a href={s.website} target="_blank" rel="noreferrer" className="break-all text-accent hover:underline">
                  {s.website}
                </a>
              ) : (
                <span className="text-subtle">—</span>
              )}
            </InfoRow>
            {s.address && <InfoRow label="住所">{s.address}</InfoRow>}
            {s.terms && <InfoRow label="取引条件">{s.terms}</InfoRow>}
            {s.notes && (
              <p className="mt-3 rounded-lg border border-border bg-hover px-3 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap">{s.notes}</p>
            )}
            <div className="mt-3">
              <SupplierToggle id={s.id} active={s.active} />
            </div>
          </PanelSection>
        </Panel>

        <div className="space-y-6">
          {low.length > 0 && (
            <Section title={`発注が必要(${low.length})`}>
              <ul className="list">
                {low.map((i) => (
                  <li key={i.id}>
                    <Link href={`/admin/inventory/${i.id}`} className="flex h-11 items-center gap-3 px-4 text-[14px] hover:bg-hover">
                      <span className="min-w-0 flex-1 truncate">{i.name}</span>
                      <span className="text-danger tabular-nums">
                        {qty(i.stock)} / {qty(i.reorderPoint)} {i.unit}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <Section title="最近の仕入伝票">
            {s.slips.length === 0 ? (
              <Empty>まだ伝票はありません</Empty>
            ) : (
              <ul className="list">
                {s.slips.map((sl) => (
                  <li key={sl.id}>
                    <Link href={`/admin/purchases/${sl.id}`} className="flex h-11 items-center gap-3 px-4 text-[14px] hover:bg-hover">
                      <span className="w-24 tabular-nums">{formatDateJa(sl.purchaseDate)}</span>
                      <span className="min-w-0 flex-1 truncate text-soft">{sl.slipNo ?? ""}</span>
                      <span className="tabular-nums">{yen(sl.total)}</span>
                      <ChevronRight className="size-3 text-subtle" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title={`取扱品目(${s.items.length})`}>
            {s.items.length === 0 ? (
              <Empty>この仕入先の品目はまだありません</Empty>
            ) : (
              <ul className="list">
                {s.items.map((i) => (
                  <li key={i.id} className={i.active ? "" : "opacity-50"}>
                    <Link href={`/admin/inventory/${i.id}`} className="flex h-11 items-center gap-3 px-4 text-[14px] hover:bg-hover">
                      <span className="min-w-0 flex-1 truncate">{i.name}</span>
                      <span className="text-soft tabular-nums">
                        {qty(i.stock)} {i.unit}
                      </span>
                      <span className="w-20 text-right tabular-nums">{yen(i.cost)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
