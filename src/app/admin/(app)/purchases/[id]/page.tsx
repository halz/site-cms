import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarIcon, ReceiptIcon, TruckIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { InfoRow, Panel, PanelSection, Section, Tag } from "@/components/ui";
import { getSlip } from "@/lib/data/inventory";
import { qty } from "@/lib/domain/inventory";
import { yen } from "@/lib/domain/report";
import { formatDateJa } from "@/lib/domain/time";
import { DeleteSlipButton } from "./delete-button";

export const metadata: Metadata = { title: "仕入伝票" };

export default async function PurchasePage({ params }: PageProps<"/admin/purchases/[id]">) {
  const { id } = await params;
  const slip = await getSlip(Number(id));
  if (!slip) notFound();
  const linesTotal = slip.lines.reduce((a, l) => a + l.amount, 0);

  return (
    <div>
      <PageHeader
        title="仕入伝票"
        back="/admin/purchases"
        action={
          <>
            <Link href={`/admin/purchases/${slip.id}/edit`} className="btn-secondary">
              修正
            </Link>
            <DeleteSlipButton id={slip.id} />
          </>
        }
      />
      <div className="grid items-start gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        <Panel>
          <PanelSection>
            <p className="text-[12px] text-subtle">合計</p>
            <p className="mt-1 text-[24px] leading-none font-semibold tabular-nums">{yen(slip.total)}</p>
            {slip.total !== linesTotal && <p className="mt-1.5 text-[12px] text-subtle">明細合計 {yen(linesTotal)}(送料・税・値引きの差)</p>}
            {slip.source === "ocr" && (
              <Tag tone="teal" className="mt-2">
                AI で読み取り
              </Tag>
            )}
          </PanelSection>
          <PanelSection>
            <InfoRow icon={<CalendarIcon className="size-3" />} label="購入日">
              {formatDateJa(slip.purchaseDate)}
            </InfoRow>
            <InfoRow icon={<TruckIcon className="size-3" />} label="仕入先">
              {slip.supplier ? (
                <Link href={`/admin/suppliers/${slip.supplier.id}`} className="text-accent hover:underline">
                  {slip.supplier.name}
                </Link>
              ) : (
                <span className="text-subtle">—</span>
              )}
            </InfoRow>
            <InfoRow icon={<ReceiptIcon className="size-3" />} label="伝票番号">
              {slip.slipNo ?? <span className="text-subtle">—</span>}
            </InfoRow>
            {slip.note && <InfoRow label="メモ">{slip.note}</InfoRow>}
          </PanelSection>
          {slip.photoUrl && (
            <PanelSection title="伝票の写真">
              <a href={`/api/purchases/${slip.id}/photo`} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/purchases/${slip.id}/photo`} alt="伝票の写真" className="w-full rounded-lg border border-border" />
              </a>
            </PanelSection>
          )}
        </Panel>

        <Section title={`明細(${slip.lines.length})`}>
          <ul className="list">
            {slip.lines.map((l) => (
              <li key={l.id} className="flex items-center gap-3 px-4 py-3 text-[14px]">
                <div className="min-w-0 flex-1">
                  {l.item ? (
                    <Link href={`/admin/inventory/${l.item.id}`} className="block truncate font-medium hover:underline">
                      {l.item.name}
                    </Link>
                  ) : (
                    <span className="block truncate">{l.name}</span>
                  )}
                  {l.item && l.item.name !== l.name && <span className="mt-0.5 block truncate text-[12px] text-subtle">伝票: {l.name}</span>}
                  {!l.item && <span className="mt-0.5 block text-[12px] text-subtle">在庫に反映していません</span>}
                </div>
                <span className="text-soft tabular-nums">
                  {qty(l.quantity)}
                  {l.item?.unit ?? ""} × {yen(l.unitCost)}
                </span>
                <span className="w-20 text-right tabular-nums">{yen(l.amount)}</span>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </div>
  );
}
