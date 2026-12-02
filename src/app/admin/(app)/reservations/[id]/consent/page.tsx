import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { getConsent, listConsentsForReservation } from "@/lib/data/consents";
import { getReservation, menuLabel } from "@/lib/data/reservations";
import { requiredConsentTypes } from "@/lib/domain/consent";
import { formatDateJa, minToHm } from "@/lib/domain/time";
import { getConsentSettings, getSettings } from "@/lib/settings";
import { ConsentSignForm } from "./sign-form";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "同意書" };

const fmtSigned = (iso: string) =>
  new Date(iso).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

/**
 * 同意書。
 * - `?view=<記録ID>`: 署名済みの記録を表示(印刷可)
 * - `?type=<種類ID>`: その種類の文面を見せて署名してもらう
 * - どちらも無ければ、この予約に必要な種類と署名状況の一覧
 */
export default async function ConsentPage({ params, searchParams }: PageProps<"/admin/reservations/[id]/consent">) {
  const { id } = await params;
  const sp = await searchParams;
  const r = await getReservation(Number(id));
  if (!r) redirect(`/admin/reservations/${id}`); // 削除済みなら予約詳細(削除の記録)へ
  const [signed, c, shop] = await Promise.all([listConsentsForReservation(r.id), getConsentSettings(), getSettings()]);
  const head = (
    <p className="text-[13px] text-soft">
      {r.customer.name} 様 ・ {formatDateJa(r.date)} {minToHm(r.startMin)} ・ {menuLabel(r.menus)}
    </p>
  );

  // 署名済みの記録
  if (typeof sp.view === "string") {
    const consent = await getConsent(Number(sp.view));
    if (!consent || consent.reservationId !== r.id) notFound();
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="print:hidden">
          <PageHeader title="同意書" back={`/admin/reservations/${r.id}`} action={<PrintButton />} />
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

  // 署名してもらう
  if (typeof sp.type === "string") {
    const type = c.types.find((t) => t.id === sp.type);
    if (!type) notFound();
    const already = signed.find((s) => s.typeId === type.id);
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <PageHeader title="同意書" back={`/admin/reservations/${r.id}/consent`} />
        <article className="card space-y-4">
          <header className="space-y-1">
            <h1 className="text-[18px] font-semibold">{type.title}</h1>
            <p className="text-[12px] text-subtle">{shop.shopName}</p>
            {head}
          </header>
          <p className="text-[14px] leading-relaxed whitespace-pre-line">{type.body}</p>
        </article>
        {already ? (
          <p className="banner-success">
            この同意書は署名済みです（{fmtSigned(already.signedAt)}）。
            <Link href={`/admin/reservations/${r.id}/consent?view=${already.id}`} className="ml-1 underline">
              記録を見る
            </Link>
          </p>
        ) : (
          <ConsentSignForm reservationId={r.id} typeId={type.id} defaultName={r.customer.name} />
        )}
      </div>
    );
  }

  // 一覧: 必要な種類 + 署名済み + その他の種類
  const required = requiredConsentTypes(r.menus, c.types);
  const rows = c.types.map((t) => ({ type: t, required: required.some((x) => x.id === t.id), record: signed.find((s) => s.typeId === t.id) }));
  const orphan = signed.filter((s) => !c.types.some((t) => t.id === s.typeId)); // 設定から消えた種類の記録
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="同意書" back={`/admin/reservations/${r.id}`} />
      {head}
      {rows.length === 0 && orphan.length === 0 && (
        <p className="card text-[13px] text-subtle">
          同意書がありません。
          <Link href="/admin/settings/consent" className="ml-1 text-accent hover:underline">
            設定 → 同意書
          </Link>
          で作成してください。
        </p>
      )}
      <ul className="list">
        {rows.map(({ type, required, record }) => (
          <li key={type.id} className="flex flex-wrap items-center gap-2 px-4 py-3 text-[14px]">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{type.title}</span>
              <span className="block text-[12px] text-subtle">
                {record ? `署名済み ${fmtSigned(record.signedAt)} ・ ${record.signedName} 様` : required ? "この予約に必要（未署名）" : "この予約では不要"}
              </span>
            </span>
            {record ? (
              <Link href={`/admin/reservations/${r.id}/consent?view=${record.id}`} className="btn-secondary">
                表示・印刷
              </Link>
            ) : (
              <Link href={`/admin/reservations/${r.id}/consent?type=${type.id}`} className={required ? "btn-primary" : "btn-secondary"}>
                署名してもらう
              </Link>
            )}
          </li>
        ))}
        {orphan.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-2 px-4 py-3 text-[14px]">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{s.title}</span>
              <span className="block text-[12px] text-subtle">署名済み {fmtSigned(s.signedAt)} ・ {s.signedName} 様</span>
            </span>
            <Link href={`/admin/reservations/${r.id}/consent?view=${s.id}`} className="btn-secondary">
              表示・印刷
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-[12px] leading-relaxed text-subtle">
        文面と必要なメニューは{" "}
        <Link href="/admin/settings/consent" className="text-accent hover:underline">
          設定 → 同意書
        </Link>{" "}
        で変更できます。
      </p>
    </div>
  );
}
