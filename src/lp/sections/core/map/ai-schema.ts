import { flag, text } from "@/lp/sections/ai-kit";

export const mapAi = {
  heading: text("見出し"),
  note: text("補足(空でもよい。例: 駅からの道順)"),
  directionsLabel: text("経路のボタンの文字"),
  showAddress: flag("住所を表示するか"),
};
