import { connection } from "next/server";
import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { getMenuMaterialMap, listItemOptions } from "@/lib/data/inventory";
import { getAllMenus } from "@/lib/data/menus";
import { margin, menuCost } from "@/lib/domain/inventory";
import { MENU_CATEGORIES } from "@/lib/labels";
import { getSettings } from "@/lib/settings";
import { CategoryColorsForm } from "./category-colors-form";
import { MenuList, type MenuListItem } from "./menu-list";

export const metadata: Metadata = { title: "メニュー設定" };

export default async function MenusPage() {
  // DB の最新状態を毎回表示する(ビルド時に静的生成させない)
  await connection();
  const [list, materials, items, settings] = await Promise.all([getAllMenus(), getMenuMaterialMap(), listItemOptions(), getSettings()]);
  const itemById = new Map(items.map((i) => [i.id, i]));
  // 一覧に出す材料原価・原価率(材料が未設定なら null)
  const rows: MenuListItem[] = list.map((m) => {
    const lines = (materials.get(m.id) ?? []).flatMap((l) => {
      const item = itemById.get(l.itemId);
      return item ? [{ item, amount: l.amount }] : [];
    });
    if (!lines.length) return { ...m, cost: null, costRate: null };
    const cost = menuCost(lines);
    return { ...m, cost, costRate: margin(m.price, cost).costRate };
  });
  return (
    <div className="mx-auto max-w-5xl space-y-3">
      <PageHeader title="メニュー設定" back="/admin/settings" />
      <p className="text-xs text-muted-foreground">
        行を押すと編集できます。表示順は Web 予約のメニューの並びにも使われます。所要時間は予約時の終了時刻に、再来店(日)は再来店フォローのタイミングに使われます。料金を変えても過去の売上は変わりません。
      </p>
      <details className="group card p-0">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-2.5 text-[12px] text-subtle">
          カテゴリの色
          <span className="flex gap-1.5">
            {MENU_CATEGORIES.map((c) => (
              <span key={c} className="inline-block size-3.5 rounded-[4px] border border-black/10" style={{ background: settings.categoryColors[c] }} />
            ))}
          </span>
          <span className="ml-auto group-open:hidden">開いて変更 ⌄</span>
          <span className="ml-auto hidden group-open:inline">閉じる ⌃</span>
        </summary>
        <div className="border-t border-border">
          <CategoryColorsForm colors={settings.categoryColors} />
        </div>
      </details>
      <MenuList
        menus={rows}
        materials={Object.fromEntries(materials)}
        options={items}
        colors={settings.categoryColors}
      />
    </div>
  );
}
