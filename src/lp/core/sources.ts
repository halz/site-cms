// お店のデータ(載っているアプリから LP に自動で入る内容)の形。DB には触らない。
// セクションは、使うデータの名前(needs)を定義に書く。実際の中身は、差し込み口(src/lp/core/ports.ts の data.load)が用意する

import type { LpContactMethod } from "./contacts";
import type { LpSns } from "./sns";

export type LpReview = { id: string; stars: number; text: string; name: string | null; date: string };
/** Places API の口コミ 1 件。表示するときにだけブラウザへ渡す(保存しない。LpSources には入れない) */
export type LpPlaceReview = { stars: number; text: string; author: string; photo: string | null; profile: string | null; url: string | null; time: string; flag: string | null; translated: boolean };
export type LpPlaceReviews = { average: number | null; total: number | null; url: string | null; items: LpPlaceReview[] };
/** Places の道が使えないときに足りないもの(off = 提供側がオンにしていない) */
export type LpPlacesMissing = "off" | "place" | "key";

/** 「設定」から自動で反映する内容(公開ページを出すときに読む)。名前つきのデータの集まり */
export type LpSources = {
  shop: { name: string; phone: string; address: string; openMin: number; closeMin: number; closedWeekdays: number[] };
  menus: { id: number; name: string; category: string; price: number; durationMin: number; description: string | null }[];
  staff: { id: number; name: string; role: string | null; instagram: string | null }[];
  booking: { enabled: boolean; url: string };
  // Google マップ(地図の埋め込み URL・経路のリンク)。live = false は編集画面(地図の代わりに目印を出す)
  map: { embedUrl: string | null; directionsUrl: string | null; live: boolean };
  // お店の Instagram。connected = 接続して投稿を取り込んでいる / false = アカウント名だけ(リンク・ボタンだけに使う)。どちらも無ければ null
  // posts[].src = null は、画像の URL が返らなかった動画(画像なし)。セクションは代わりのタイルを出す。video = 動画(札「リール」を出す。画像なしの投稿にだけ付く)
  instagram: { username: string; profileUrl: string; connected: boolean; posts: { id: string; src: string | null; permalink: string; alt: string; video?: boolean }[] } | null;
  // Google の口コミ。ビジネスプロフィール接続: 取り込んだもの(新しい順に REVIEW_POOL 件まで、本文のあるものだけ)。
  // via = "places": 未接続で Places API を使う道。items は常に空(口コミは保存せず、公開ページのブラウザが表示のときに取る)。load = 公開ページだけ true。
  // paused = 月の上限が 0(zero)・今月の上限に達した(reached)。公開ページはリンクだけになる(編集画面の説明に使う)。
  // どちらも使えなければ null
  googleReviews: { average: number | null; total: number | null; url: string | null; items: LpReview[]; via?: "places"; load?: boolean; paused?: "zero" | "reached" } | null;
  googleReviewsMissing?: LpPlacesMissing[];
  // いま使える「プロモーション」(期間内・有効)。regularPrice = 通常価格の合計(対象メニューの最大)
  // サイトの設定の連絡手段(電話・LINE・メールなど。お店の電話・予約ボタンの行き先・Instagram は、ここには含めず設定済みなら自動で選べる)
  contacts: LpContactMethod[];
  // SNS・連絡先のアカウント(サイトの設定の「SNS・連絡先」。フッター・検索への情報・セクション「SNS・動画」が使う)。Instagram は instagram を使う
  sns: LpSns;
  // 今日の日付(日本時間 YYYY-MM-DD)。お知らせの「古くなったら隠す」の判定に使う(表示のたびに現在時刻を読まず、データと一緒に渡す)
  today: string;
  promotions: { id: number; name: string; setPrice: number; regularPrice: number; menuText: string; startDate: string | null; endDate: string | null }[];
};
/** 以前の名前(LpSources と同じ) */
export type LpData = LpSources & {
  /** メニュー・スタッフ・プロモーションを別のアプリ(MyCRM)から取り込んでいるとき。編集画面の「どこで直すか」の案内の言い方が変わる */
  managedBy?: "mycrm";
};

/** お店のデータを直す場所(載っているアプリの管理画面)の名前。行き先と名前は、差し込み口(site.adminLinks)が決める */
export type LpAdminLink = "shop" | "menus" | "staff" | "promotions" | "instagram" | "google" | "sns";

/** お店のデータの名前 */
export type LpSourceName = keyof LpSources;

/** ボタンの行き先を決めるのに使う内容(Instagram・地図は無くてもよい = そのボタンは出さない)。どのセクションにも渡す */
export type LpLinkData = Pick<LpSources, "shop" | "booking"> &
  Partial<Pick<LpSources, "map" | "instagram" | "contacts" | "today" | "sns">> & {
    /** MyCRM から取り込んでいるとき。メニューの並び(MyCRM から届いた順のまま出す)に使う */
    managedBy?: "mycrm";
  };
