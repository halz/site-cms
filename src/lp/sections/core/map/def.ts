import { bool, EYEBROW_MAX, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

/** Google マップの地図と、経路・口コミのボタン(Instagram・Google 連携) */
export type MapProps = { eyebrow: string; heading: string; note: string; showAddress: boolean; directionsLabel: string };

/** Google マップ: お店の地図と、経路のボタン */
export const map = defineSection<"map", MapProps, "map">({
  type: "map",
  label: "Google マップ",
  description: "お店の地図と、経路のボタン",
  variants: [
    { id: "wide", label: "地図を大きく" },
    { id: "split", label: "地図と住所を並べる" },
    { id: "card", label: "カード" },
  ],
  defaults: () => ({ eyebrow: "", heading: "地図", note: "", showAddress: true, directionsLabel: "Google マップで経路を見る" }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, EYEBROW_MAX, d.eyebrow),
    heading: str(o.heading, 80, d.heading),
    note: str(o.note, 400, d.note),
    showAddress: bool(o.showAddress, d.showAddress),
    directionsLabel: str(o.directionsLabel, 40, d.directionsLabel),
  }),
  needs: ["map"],
  rich: ["note"],
  headerLinkLabel: "地図",
  headerLinkDefault: true,
  addGroup: "integration",
  status: ({ map: m }) => ({
    ok: Boolean(m.embedUrl || m.directionsUrl),
    text: m.embedUrl ? "お店の地図と経路のボタンを使えます" : m.directionsUrl ? "経路のボタンを使えます（地図の埋め込みは提供側の設定がまだです）" : "住所が未設定です（設定 → 店舗情報）",
  }),
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "note", label: "補足" },
      { path: "directionsLabel", label: "経路のボタンの文字" },
    ],
    current: (p) => ({ heading: p.heading, note: p.note, directionsLabel: p.directionsLabel, showAddress: p.showAddress }),
  },
});
