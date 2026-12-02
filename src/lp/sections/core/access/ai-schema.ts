import { flag, text } from "@/lp/sections/ai-kit";

export const accessAi = {
  heading: text("見出し"),
  note: text("補足(空でもよい)"),
  showHours: flag("営業時間・定休日を表示するか"),
  showMap: flag("Google マップの地図を表示するか"),
};
