import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { Tag } from "@/components/ui";
import { minToHm } from "@/lib/domain/time";
import { menuCategoryLabel } from "@/lib/labels";
import { groupMenus, MYCRM_EDIT_PATHS } from "@/lib/mycrm/format";
import { getConn, getImportRow } from "@/lib/mycrm/store";
import { RefreshButton } from "./refresh-button";

export const metadata: Metadata = { title: "MyCRM の情報" };

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];
const yen = (n: number) => `${n.toLocaleString("ja-JP")}円`;
const dt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");

function Section({ title, href, children }: { title: string; href: string | null; children: React.ReactNode }) {
  return (
    <section className="card space-y-3" aria-label={title}>
      <div className="flex items-center gap-2">
        <h3 className="text-[15px] font-semibold">{title}</h3>
        {href && (
          <a href={href} target="_blank" rel="noopener" className="ml-auto inline-flex min-h-11 items-center text-[13px] underline sm:min-h-0">
            MyCRM で変える
          </a>
        )}
      </div>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-[13px] text-soft">{children}</p>;

/** 設定 → MyCRM の情報。MyCRM から取り込んだ内容を、読むだけで確かめる画面。ふつうのスタッフも見られる(キーは出さない) */
export default async function MycrmInfoPage() {
  await connection();
  const [conn, imp] = await Promise.all([getConn(), getImportRow()]);
  const data = conn?.enabled && imp?.origin === conn.url ? imp.data : null;
  const link = (k: keyof typeof MYCRM_EDIT_PATHS) => (conn ? `${conn.url}${MYCRM_EDIT_PATHS[k]}` : null);
  if (!conn?.enabled) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <PageHeader title="MyCRM の情報" back="/admin/settings" />
        <Empty>MyCRM とつながっていません。オーナーが「設定 → MyCRM 連携」でつなぐと、MyCRM の店舗情報・メニューなどがここに出ます。</Empty>
      </div>
    );
  }
  const shop = data?.shop;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="MyCRM の情報" back="/admin/settings" />
      <p className="text-[13px] leading-relaxed text-soft">MyCRM に登録してある内容です。ここでは読むだけで、直すときは MyCRM で変えます。変えたあとは「今すぐ取り込む」を押すと、すぐ反映されます(押さなくても、公開ページが開かれたときに自動で取り込み直します)。</p>
      <section className="card space-y-3" aria-label="取り込みの状態">
        <dl className="grid gap-2 text-[13px] sm:grid-cols-[max-content_1fr] sm:gap-x-6">
          <dt className="text-soft">最後に取り込めた時刻</dt>
          <dd data-mycrm-last-ok>{dt(imp?.fetchedAt ?? null)}</dd>
        </dl>
        {!data && <Empty>まだ MyCRM から取り込めていません。「今すぐ取り込む」を押してください。</Empty>}
        <RefreshButton />
      </section>

      {data && (
        <>
          <Section title="店舗情報" href={link("shop")}>
            {shop ? (
              <dl className="grid gap-2 text-[13px] sm:grid-cols-[max-content_1fr] sm:gap-x-6" data-info="shop">
                <dt className="text-soft">店舗名</dt>
                <dd className="min-w-0 break-words">{shop.name || "(MyCRM に登録がありません)"}</dd>
                <dt className="text-soft">電話番号</dt>
                <dd className="min-w-0 break-words">{shop.phone || "(MyCRM に登録がありません)"}</dd>
                <dt className="text-soft">住所</dt>
                <dd className="min-w-0 break-words">{shop.address || "(MyCRM に登録がありません)"}</dd>
                <dt className="text-soft">営業時間</dt>
                <dd className="tabular-nums">
                  {minToHm(shop.openMin)}〜{minToHm(shop.closeMin)}
                </dd>
                <dt className="text-soft">定休日</dt>
                <dd>{shop.closedWeekdays.length ? shop.closedWeekdays.map((d) => WEEKDAYS[d]).join("・") : "なし"}</dd>
              </dl>
            ) : (
              <Empty>MyCRM から店舗情報が届いていません(MyCRM が古いか、内容を読めませんでした)。この画面の「店舗情報」に入れた値を使います。</Empty>
            )}
            {shop && (!shop.name || !shop.phone || !shop.address) && <Empty>MyCRM に登録がない項目は、「設定 → 店舗情報」で入れた値を使います。</Empty>}
          </Section>

          <Section title={`メニュー(${data.menus.length} 件)`} href={link("menus")}>
            {data.menus.length === 0 ? (
              <Empty>Web 予約で出せるメニューが、MyCRM に登録されていません。</Empty>
            ) : (
              <div className="space-y-3" data-info="menus">
                {groupMenus(data.menus).map((g) => (
                  <div key={g.category}>
                    <h4 className="mb-1 text-[13px] font-medium text-soft">{menuCategoryLabel(g.category) || "その他"}</h4>
                    <ul className="list">
                      {g.items.map((m) => (
                        <li key={m.id} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2 text-[13px]">
                          <span className="min-w-0 flex-1 break-words">{m.name}</span>
                          <span className="tabular-nums text-soft">{m.durationMin} 分</span>
                          <span className="tabular-nums">{yen(m.price)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section title={`スタッフ(${data.staff.length} 人)`} href={link("staff")}>
            {data.staff.length === 0 ? (
              <Empty>スタッフは MyCRM に登録がありません。</Empty>
            ) : (
              <ul className="list" data-info="staff">
                {data.staff.map((s) => (
                  <li key={s.id} className="flex min-h-11 items-center gap-3 px-3 py-2 text-[13px]">
                    <span className="min-w-0 flex-1 break-words">{s.name}</span>
                    {s.role && <span className="text-soft">{s.role}</span>}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title={`プロモーション(${data.promotions.length} 件)`} href={link("promotions")}>
            {data.promotions.length === 0 ? (
              <Empty>プロモーションは MyCRM に登録がありません。</Empty>
            ) : (
              <ul className="list" data-info="promotions">
                {data.promotions.map((p) => (
                  <li key={p.id} className="space-y-0.5 px-3 py-2 text-[13px]">
                    <div className="flex flex-wrap items-center gap-x-3">
                      <span className="min-w-0 flex-1 break-words font-medium">{p.name}</span>
                      <span className="tabular-nums">{yen(p.setPrice)}</span>
                      <span className="tabular-nums text-soft line-through">{yen(p.regularPrice)}</span>
                    </div>
                    {(p.startDate || p.endDate) && (
                      <p className="text-soft">
                        {p.startDate ?? ""}〜{p.endDate ?? ""}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Web 予約の行き先" href={link("booking")}>
            {data.booking ? (
              <p className="min-w-0 break-all text-[13px]" data-info="booking">
                <Tag tone="green">受け付け中</Tag> <a href={data.booking.url} target="_blank" rel="noopener" className="underline">{data.booking.url}</a>
              </p>
            ) : (
              <Empty>MyCRM で Web 予約がオフです。LP の予約ボタンは、電話のボタンになります。</Empty>
            )}
          </Section>
        </>
      )}
      <p className="text-[12px] leading-relaxed text-soft" data-mycrm-info-howto>
        前に作ったページに出すには、編集で「メニュー・料金」「キャンペーン」のセクションを足します。新しく作るページには、はじめから入ります。
      </p>
      <p className="text-[12px] text-soft">
        MyCRM とのつなぎ方は、オーナーが <Link href="/admin/settings/mycrm" className="underline">設定 → MyCRM 連携</Link> で変えます。
      </p>
    </div>
  );
}
