import { bool, EYEBROW_MAX, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

/** showMap = Google マップの地図と「経路を見る」を出す(Instagram・Google 連携。住所が設定されているとき) */
export type AccessProps = { eyebrow: string; heading: string; note: string; showHours: boolean; showMap: boolean };

/** アクセス・営業時間: 店舗情報(住所・電話・営業時間)を自動で表示 */
export const access = defineSection<"access", AccessProps, "map">({
  type: "access",
  label: "アクセス・営業時間",
  description: "「設定 → 店舗情報」の住所・電話・営業時間を自動で表示",
  variants: [
    { id: "simple", label: "シンプル" },
    { id: "card", label: "カード" },
    { id: "map", label: "地図を大きく" },
  ],
  defaults: () => ({ eyebrow: "", heading: "アクセス・営業時間", note: "", showHours: true, showMap: true }),
  normalize: (o, d) => ({ eyebrow: str(o.eyebrow, EYEBROW_MAX, d.eyebrow), heading: str(o.heading, 80, d.heading), note: str(o.note, 400, d.note), showHours: bool(o.showHours, d.showHours), showMap: bool(o.showMap, d.showMap) }),
  needs: ["map"],
  rich: ["note"],
  headerLinkLabel: "アクセス",
  headerLinkDefault: true,
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "note", label: "補足" },
    ],
    current: (p) => ({ heading: p.heading, note: p.note, showHours: p.showHours, showMap: p.showMap }),
  },
});
