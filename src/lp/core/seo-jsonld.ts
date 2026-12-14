// 構造化データ(JSON-LD。P9a)。お店の情報とパンくずを、検索サービスに伝える形にする(純関数)。
// 決まり(spec/p9a-brief.md): 持っていない事実は書かない(geo・priceRange・servesCuisine は出さない)。店名か住所が空なら店舗情報は出さない。
// FAQPage・料金・メニューの品・人・評価・Article・ProfessionalService は出さない。
import { phoneForData } from "./phone";
import type { SchemaType } from "./seo-settings";

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

/** JSON-LD を <script> の中に書ける文字列にする。< > & と行区切りを \u に変え、</script> で閉じられたり、タグが始まったりしないようにする */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/**
 * 営業時間。曜日と時刻が構造のまま入っているとき(開店・閉店の時刻と定休日)だけ。
 * 「設定 → 店舗情報」を一度も保存していないサイトは、アプリの初期値(10:00〜19:00・定休日なし)のままなので、持っている事実ではなく出さない
 */
export function openingHoursSpec(shop: { openMin: number; closeMin: number; closedWeekdays: number[] }): Json | null {
  const { openMin, closeMin } = shop;
  if (!Number.isInteger(openMin) || !Number.isInteger(closeMin) || openMin < 0 || closeMin > 24 * 60 || openMin >= closeMin) return null;
  const closed = new Set(shop.closedWeekdays);
  if (openMin === 10 * 60 && closeMin === 19 * 60 && closed.size === 0) return null;
  const days = DAY_NAMES.filter((_, d) => !closed.has(d));
  if (!days.length) return null;
  return { "@type": "OpeningHoursSpecification", dayOfWeek: [...days], opens: hm(openMin), closes: hm(closeMin) };
}

export type ShopLdInput = {
  type: SchemaType;
  name: string;
  address: string;
  phone: string;
  url: string; // お店のサイトの入口(ホーム)の URL
  shop: { openMin: number; closeMin: number; closedWeekdays: number[] };
  sameAs: string[];
  logo: string | null; // 112×112 以上のロゴの絶対 URL(無ければ null)
  menuUrl: string | null; // 飲食店・カフェ: メニューのページの URL(分かるときだけ)
};

const isHttpUrl = (v: string) => /^https?:\/\/[^\s]+$/i.test(v);

/** 店舗情報。店名か住所が空なら null(出さない) */
export function buildShopJsonLd(i: ShopLdInput): Json | null {
  const name = i.name.trim();
  const address = i.address.trim();
  if (!name || !address) return null;
  const out: { [k: string]: Json } = {
    "@context": "https://schema.org",
    "@type": i.type,
    name,
    address: { "@type": "PostalAddress", streetAddress: address, addressCountry: "JP" },
    url: i.url,
  };
  const tel = i.phone.trim();
  if (tel) out.telephone = phoneForData(tel); // 番号が読めるときは番号の部分だけを半角で(読めないときは入力のまま)
  const hours = openingHoursSpec(i.shop);
  if (hours) out.openingHoursSpecification = hours;
  const sameAs = [...new Set(i.sameAs.filter(isHttpUrl))];
  if (sameAs.length) out.sameAs = sameAs;
  if (i.logo && isHttpUrl(i.logo)) out.logo = i.logo;
  if ((i.type === "Restaurant" || i.type === "CafeOrCoffeeShop") && i.menuUrl && isHttpUrl(i.menuUrl)) out.menu = i.menuUrl;
  return out;
}

/** パンくず。2 つ以上の要素があるときだけ(ホームのページ・1 ページだけのサイトでは出さない) */
export function buildBreadcrumbJsonLd(items: { name: string; url: string }[]): Json | null {
  const rows = items.filter((x) => x.name.trim() && x.url);
  if (rows.length < 2) return null;
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: rows.map((x, idx) => ({ "@type": "ListItem", position: idx + 1, name: x.name.trim(), item: x.url })),
  };
}

/**
 * そのページに出す JSON-LD の一覧。店舗情報はどのページにも 1 つ。パンくずは「複数ページのサイト」の、ホーム以外のページだけ
 * (ホーム → このページの 2 要素)
 */
export function pageJsonLd(i: { shop: ShopLdInput; isHome: boolean; multiPage: boolean; homeName: string; homeUrl: string; pageName: string; pageUrl: string }): Json[] {
  const out: Json[] = [];
  const shop = buildShopJsonLd(i.shop);
  if (shop) out.push(shop);
  if (i.multiPage && !i.isHome) {
    const crumbs = buildBreadcrumbJsonLd([
      { name: i.homeName, url: i.homeUrl },
      { name: i.pageName, url: i.pageUrl },
    ]);
    if (crumbs) out.push(crumbs);
  }
  return out;
}
