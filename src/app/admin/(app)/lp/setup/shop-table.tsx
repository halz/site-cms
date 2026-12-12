import Link from "next/link";
import { Tag } from "@/lp/host/ui";
import { hasShopHours, hoursText } from "@/lp/core/site";
import type { LpData } from "@/lp/core/doc";
import { shopFieldsShown } from "@/lp/core/setup";
import { lpSite } from "@/lp/host/site";

type Row = { id: string; name: string; value: string | null };

/** 店舗情報の表の行。showHours = その見本で、営業時間・定休日がページのどこかに出る(core/setup.ts の shopFieldsShown) */
export function shopRows(shop: LpData["shop"], shown: ReturnType<typeof shopFieldsShown>): Row[] {
  const rows: Row[] = [
    { id: "name", name: "店名", value: shop.name.trim() || null },
    { id: "address", name: "住所", value: shop.address.trim() || null },
    { id: "phone", name: "電話", value: shop.phone.trim() || null },
  ];
  if (shown.hours) rows.push({ id: "hours", name: "営業時間・定休日", value: hasShopHours(shop) ? hoursText(shop) : null });
  return rows;
}

/**
 * 「設定 → 店舗情報」の、いまの値(この見本で、ページに出る項目だけ)。まだ入っていない項目は、黄色の「未設定」と、設定へのリンク。
 * 「そのほかの文章」は、見本の文のまま(あとで編集画面で書き換える)。ここでは直せないので、値だけ見せる
 */
export function ShopInfoTable({ shop, shown }: { shop: LpData["shop"]; shown: ReturnType<typeof shopFieldsShown> }) {
  const link = lpSite.adminLinks.shop;
  return (
    <section aria-labelledby="setup-shop-h" className="card overflow-hidden" data-testid="shop-info">
      <h3 id="setup-shop-h" className="border-b border-border px-4 py-3 text-[14px] font-semibold">
        店舗情報(「設定」の内容が、そのまま入ります)
      </h3>
      <table className="w-full text-[14px]">
        <tbody>
          {shopRows(shop, shown).map((r) => (
            <tr key={r.id} data-row={r.id} data-missing={r.value ? undefined : "true"} className="border-b border-border last:border-b-0">
              <th scope="row" className="w-[8.5rem] px-4 py-3 text-left align-top text-[13px] font-medium text-soft">
                {r.name}
              </th>
              <td className="px-4 py-3">
                {r.value ? (
                  <span className="break-words">{r.value}</span>
                ) : (
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Tag tone="amber">
                      <span aria-hidden>! </span>未設定
                    </Tag>
                    <Link href={link.href} target="_blank" className="inline-flex min-h-11 items-center text-[13px] text-accent underline">
                      {link.label}
                    </Link>
                  </span>
                )}
              </td>
            </tr>
          ))}
          <tr data-row="text" className="border-b border-border last:border-b-0">
            <th scope="row" className="w-[8.5rem] px-4 py-3 text-left align-top text-[13px] font-medium text-soft">
              そのほかの文章
            </th>
            <td className="px-4 py-3">
              <span className="text-[13px] text-soft">見本の文のまま(あとで、編集画面で書き換えます)</span>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  );
}
