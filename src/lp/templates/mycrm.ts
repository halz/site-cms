// 連携先(MyCRM)のメニュー・プロモーションを取り込めているとき、標準の下書きの「見本の料金」を、取り込んだ内容を出すセクションに置き換える。
// 見本の料金(¥◯,◯◯◯)と本物の料金が両方並ばないよう、「料金」のセクションは「メニュー・料金」に置き換える(足すのではない)。純粋な関数
import type { LpData } from "@/lp/core/sources";
import type { LpSectionType } from "@/lp/core/doc";
import { templateSection, type LpTemplateSection } from "./types";

export type MycrmHint = { menus: boolean; promotions: boolean };

/** 連携中で、取り込んだメニュー(または出せるプロモーション)が 1 件以上あるときだけ。0 件・つながっていないときは null(いままで通り) */
export function mycrmHint(d: Pick<LpData, "menus" | "promotions"> & { managedBy?: "mycrm" }): MycrmHint | null {
  if (d.managedBy !== "mycrm") return null;
  const menus = d.menus.length > 0;
  const promotions = d.promotions.length > 0;
  return menus || promotions ? { menus, promotions } : null;
}

type Shell = { headerLinks?: LpSectionType[]; sections: LpTemplateSection[] };

/** 見本(または「メニュー・料金」の種類)の内容に、取り込んだ内容のセクションを入れた写しを返す(元は変えない) */
export function withMycrm<T extends Shell>(t: T, hint: MycrmHint | null): T {
  if (!hint) return t;
  const sections: LpTemplateSection[] = [];
  let swapped = false;
  for (const s of t.sections) {
    if (s.type !== "price") {
      sections.push(s);
      continue;
    }
    if (swapped) continue; // 料金のセクションは 1 つだけ置き換える(本物のメニューを 2 回出さない)
    swapped = true;
    if (hint.menus) sections.push(templateSection("menu", s.variant === "columns" ? "columns" : "list", {}));
    else sections.push(s); // メニューが 0 件なら、料金は今まで通り(プロモーションだけの連携)
    if (hint.promotions) sections.push(templateSection("campaign", "card", {}));
  }
  return { ...t, ...(t.headerLinks ? { headerLinks: t.headerLinks.map((h): LpSectionType => (h === "price" && hint.menus ? "menu" : h)) } : {}), sections };
}
