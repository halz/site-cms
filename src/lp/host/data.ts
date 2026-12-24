import "server-only";
import { after } from "next/server";
import { getActiveMenus } from "@/lib/data/menus";
import { getPromotions, toRule } from "@/lib/data/promotions";
import { listStaff } from "@/lib/data/staff";
import { isPromoAvailable } from "@/lib/domain/promotions";
import { withBookingSource } from "@/lib/domain/social";
import { jstDate } from "@/lib/domain/time";
import { getBookingSettings, getSettings } from "@/lib/settings";
import { mergeShop } from "@/lib/shop-info";
import { INSTAGRAM_FETCH_LIMIT, syncInstagram } from "@/lib/social/instagram";
import { loadSocialLpData } from "@/lib/social/lp-data";
import { getConnection, getInstagramImage, listInstagramPosts } from "@/lib/social/store";
import type { LpHost } from "@/lp/core/ports";
import { inPeriod } from "@/lp/core/today";
import type { LpSourceName } from "@/lp/core/sources";
import { getLpSettings } from "@/lp/server/settings";
import { mapMenu, mapPromotion, mapShop, mapStaff } from "./data-map";
import { getMycrmActive } from "@/lib/mycrm/store";
import { importMycrm } from "@/lib/mycrm/sync";
import { lpFeatures } from "./features";

// お店のデータの差し込み口(管理画面の「設定」から LP に自動で反映する内容)

export const data: LpHost["data"] = {
  /** 店舗情報・メニュー・スタッフ・Web 予約・プロモーション・Instagram / Google 連携 */
  async load({ live }) {
    // このアプリに無いデータ(メニュー・スタッフ・プロモーション。サロン時代のもの)は読まず、空にする。Web 予約のページも無い
    // MyCRM と連携して取り込めているときだけ、メニュー・スタッフ・プロモーション・Web 予約の行き先を、取り込んだ内容から出す(オフ・未接続なら null = 今まで通り)
    const my = await getMycrmActive();
    const has = (n: LpSourceName) => lpFeatures().sources.includes(n);
    const { webBooking } = lpFeatures();
    const [rawShop, booking, menus, staff, lp, promos] = await Promise.all([
      getSettings(),
      webBooking ? getBookingSettings() : null,
      has("menus") ? getActiveMenus() : [],
      has("staff") ? listStaff() : [],
      getLpSettings(),
      has("promotions") ? getPromotions() : [],
    ]);
    // 店舗情報は MyCRM の値を重ねる(shop-info.ts と同じ決まり。メニューなどと同じ取り込みから取るので、食い違わない)
    const shop = mergeShop(rawShop, my?.snapshot.shop).effective;
    const today = jstDate();
    const social = await loadSocialLpData({ name: shop.shopName, address: shop.shopAddress });
    return {
      shop: mapShop(shop),
      menus: my ? my.snapshot.menus : menus.map(mapMenu),
      // MyCRM のスタッフの Instagram は取り込まない(null)
      staff: my ? my.snapshot.staff.map((s) => ({ ...s, instagram: null })) : staff.map((s) => mapStaff(s, social.staffInstagram[String(s.id)] ?? null)),
      // 予約ボタンの行き先: ① 外部の予約サイト(LP の設定)があればそこ ② MyCRM の Web 予約(連携中で、予約がオン) ③ 無ければ使えない(電話のボタンになる)。
      // Web 予約のページはこのアプリには無い(webBooking は常にオフ。下の booking 分岐は、サロン時代の API のため残している)
      booking: lp.bookingUrl
        ? { enabled: true, url: lp.bookingUrl }
        : my?.snapshot.booking
          ? my.snapshot.booking
          : booking
          ? { enabled: booking.enabled, url: withBookingSource(`${lp.adminOrigin ?? ""}/book`, "lp") }
          : { enabled: false, url: "" },
      // サイトの設定の連絡手段(電話・LINE・メールなど)と、今日の日付(編集画面・プレビュー用。公開ページは、キャッシュの外で表示のたびに今日を重ねる = server/store.ts の getPublicLp)
      contacts: lp.contacts,
      sns: lp.sns,
      today,
      map: { ...social.map, live },
      instagram: social.instagram,
      googleReviews: social.googleReviews,
      googleReviewsMissing: social.googleReviewsMissing,
      // いま使えるプロモーションだけ(停止中・期間外は出さない)
      promotions: my ? my.snapshot.promotions.filter((p) => inPeriod(p, today)) : promos.filter((p) => isPromoAvailable(toRule(p), today)).map((p) => mapPromotion(p, toRule(p).slots)),
      ...(my ? { managedBy: "mycrm" as const } : {}),
    };
  },

  /** Instagram のセクションがあるページなら、1 時間以上たった投稿を表示のあとで取り込み直す(お客様の表示は待たせない) */
  afterPublicView(needed) {
    if (needed.includes("instagram")) after(() => syncInstagram({ staleMinutes: 60 }));
    // MyCRM: 最後に取り込んでから 10 分以上たっていれば、表示のあとで取り込み直す(同時に来た分は 1 回。失敗しても公開ページには出ない)
    if (needed.some((n) => n === "shop" || n === "menus" || n === "staff" || n === "promotions" || n === "booking")) {
      after(() =>
        importMycrm({ force: false }).then(
          async (r) => {
            // 取り込んだ内容が変わったときだけ、公開ページのキャッシュを消す(消さないと、最長 1 分は古いメニュー・スタッフのまま)。失敗しても何もしない
            // (キャッシュ側のファイルは必要になったときだけ読み込む。先頭で読むと、データ層の読み込みの輪が増える)
            if (r.status === "ok" && r.changed) {
              try {
                (await import("@/lp/server/cache")).invalidateLpAfterRender();
              } catch {
                /* キャッシュは 1 分で入れ替わる */
              }
            }
          },
          () => {},
        ),
      );
    }
  },

  /** Instagram から取り込んだ投稿の写真 */
  async image(_source, id) {
    const img = await getInstagramImage(id);
    return img ? { contentType: img.contentType, data: new Uint8Array(img.data) } : null;
  },

  /** かんたん開設の AI の材料: 選ばれた投稿の文章。取り込んでいる投稿の中の ID だけ(重なりは 1 件)・ids の順・1 件 maxChars 文字まで */
  async instagramCaptions(ids, maxChars) {
    const wanted = [...new Set(ids)];
    if (wanted.length === 0 || !(await getConnection("instagram"))) return [];
    const byId = new Map((await listInstagramPosts(INSTAGRAM_FETCH_LIMIT)).map((p) => [p.id, p]));
    return wanted.flatMap((id) => {
      const p = byId.get(id);
      return p ? [{ id, text: Array.from((p.caption ?? "").trim()).slice(0, maxChars).join("") }] : [];
    });
  },
};
