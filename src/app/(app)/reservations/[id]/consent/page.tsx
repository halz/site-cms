import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { getConsentForReservation } from "@/lib/data/consents";
import { getReservation, menuLabel } from "@/lib/data/reservations";
import { formatDateJa, minToHm } from "@/lib/domain/time";
import { getConsentSettings, getSettings } from "@/lib/settings";
import { ConsentSignForm } from "./sign-form";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "同意書" };

const fmtSigned = (iso: string) =>
  new Date(iso).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** 同意書: 未署名なら文面を見せて署名してもらう画面、署名済みなら記録の表示(印刷可) */
export default async function ConsentPage({ params, searchParams }: PageProps<"/reservations/[id]/consent">) {
  const { id } = await params;
  const sp = await searchParams;
  const r = await getReservation(Number(id));
  if (!r) notFound();
  const [consent, c, shop] = await Promise.all([getConsentForReservation(r.id), getConsentSettings(), getSettings()]);

  const head = (
    <p className="text-[13px] text-soft">
      {r.customer.name} 様 ・ {formatDateJa(r.date)} {minToHm(r.startMin)} ・ {menuLabel(r.menus)}
    </p>
  );

  if (consent) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="print:hidden">
          <PageHeader title="同意書" back={`/reservations/${r.id}`} action={<PrintButton />} />
          {sp.signed === "1" && <p className="banner-success mb-3">署名を保存し、カルテに添付しました。</p>}
        </div>
        <article className="card space-y-4 print:border-0 print:shadow-none">
          <header className="space-y-1">
            <h1 className="text-[18px] font-semibold">{consent.title}</h1>
            <p className="text-[12px] text-subtle">{shop.shopName}</p>
            {head}
          </header>
          <p className="text-[14px] leading-relaxed whitespace-pre-line">{consent.body}</p>
          <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-[1fr_auto]">
            <dl className="space-y-1 text-[14px]">
              <div className="flex gap-3">
                <dt className="w-20 text-subtle">署名日時</dt>
                <dd className="tabular-nums">{fmtSigned(consent.signedAt)}</dd>
              </div>
              <div className="flex gap-3">
                <dt className="w-20 text-subtle">お名前</dt>
                <dd>{consent.signedName}</dd>
              </div>
            </dl>
            {/* eslint-disable-next-line @next/next/no-img-element -- 署名画像(data URL) */}
            <img src={consent.signature} alt="署名" className="h-20 w-60 rounded-lg border border-border bg-white object-contain" />
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="同意書" back={`/reservations/${r.id}`} />
      <article className="card space-y-4">
        <header className="space-y-1">
          <h1 className="text-[18px] font-semibold">{c.title}</h1>
          <p className="text-[12px] text-subtle">{shop.shopName}</p>
          {head}
        </header>
        <p className="text-[14px] leading-relaxed whitespace-pre-line">{c.body}</p>
      </article>
      <ConsentSignForm reservationId={r.id} defaultName={r.customer.name} />
      <p className="text-[12px] leading-relaxed text-subtle">
        文面は{" "}
        <Link href="/settings/consent" className="text-accent hover:underline">
          設定 → 同意書
        </Link>{" "}
        で変更できます。署名した同意書は、この予約のカルテと顧客詳細に残ります。
      </p>
    </div>
  );
}
