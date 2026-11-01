import { connection } from "next/server";
import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { getMenuMaterialMap, listItemOptions } from "@/lib/data/inventory";
import { getAllMenus } from "@/lib/data/menus";
import { getSettings } from "@/lib/settings";
import { CategoryColorsForm } from "./category-colors-form";
import { MenuForm } from "./menu-form";
import { MenuMaterials } from "./menu-materials";

export const metadata: Metadata = { title: "メニュー設定" };

export default async function MenusPage() {
  // DB の最新状態を毎回表示する(ビルド時に静的生成させない)
  await connection();
  const [list, materials, items, settings] = await Promise.all([getAllMenus(), getMenuMaterialMap(), listItemOptions(), getSettings()]);
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <PageHeader title="メニュー設定" back="/settings" />
      <p className="text-xs text-muted-foreground">
        所要時間は予約時の終了時刻に、再来店(日)は再来店フォローのタイミングに使われます。料金を変えても過去の売上は変わりません。材料を設定すると 1 回あたりの原価・粗利・原価率が出ます。
      </p>
      <CategoryColorsForm colors={settings.categoryColors} />
      <h2 className="section-title pt-2">メニュー</h2>
      {list.map((m) => (
        <MenuForm key={m.id} menu={m}>
          <MenuMaterials menuId={m.id} price={m.price} initial={materials.get(m.id) ?? []} options={items} />
        </MenuForm>
      ))}
      <h2 className="section-title pt-2">メニューを追加</h2>
      <MenuForm nextSortOrder={list.length} />
    </div>
  );
}
