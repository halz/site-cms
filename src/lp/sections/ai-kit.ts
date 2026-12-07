// AI の答えの形(zod)を書くときの部品。種類ごとの形は <種類>/ai-schema.ts、まとめは ai-schemas.ts。
// zod を読むのでサーバー(AI への問い合わせ)とテストだけで使う。定義(def.ts)・表示(view.tsx)からは読まない
import { z } from "zod";
import { LP_BUTTON_KINDS } from "@/lp/core/kit";

export const text = (d: string) => z.string().describe(d);
export const flag = (d: string) => z.boolean().describe(d);
export const buttonKind = z.enum(LP_BUTTON_KINDS).describe("ボタンの行き先。booking = 予約・問い合わせ先(サイトの設定の予約ボタンの行き先。無ければ電話)、tel = 電話、url = 今の URL のまま、instagram = お店の Instagram、map = Google マップの経路");
/** 一覧(今の項目と同じ数・同じ順番で返してもらう) */
export const items = <T extends z.ZodRawShape>(shape: T, d: string) => z.array(z.object(shape)).describe(`${d}。今の項目と同じ数・同じ順番で返す`);
