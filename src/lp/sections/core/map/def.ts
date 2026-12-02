import { bool, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

/** Google マップの地図と、経路・口コミのボタン(Instagram・Google 連携) */
export type MapProps = { heading: string; note: string; showAddress: boolean; directionsLabel: string };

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
  defaults: () => ({ heading: "地図", note: "", showAddress: true, directionsLabel: "Google マップで経路を見る" }),
  normalize: (o, d) => ({
    heading: str(o.heading, 80, d.heading),
    note: str(o.note, 400, d.note),
    showAddress: bool(o.showAddress, d.showAddress),
    directionsLabel: str(o.directionsLabel, 40, d.directionsLabel),
  }),
  needs: ["map"],
  headerLinkLabel: "地図",
  headerLinkDefault: true,
  addGroup: "integration",
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "note", label: "補足" },
      { path: "directionsLabel", label: "経路のボタンの文字" },
    ],
    current: (p) => ({ heading: p.heading, note: p.note, directionsLabel: p.directionsLabel, showAddress: p.showAddress }),
  },
});
