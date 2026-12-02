import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { getAllMenus } from "@/lib/data/menus";
import { getPromotion } from "@/lib/data/promotions";
import { deletePromotion } from "../actions";
import { PromotionForm } from "../promotion-form";

export const metadata: Metadata = { title: "プロモーション編集" };

export default async function EditPromotionPage({ params }: PageProps<"/admin/promotions/[id]">) {
  const { id } = await params;
  const promotion = await getPromotion(Number(id));
  if (!promotion) notFound();
  const selected = new Set(promotion.items.map((i) => i.menuId));
  const menus = (await getAllMenus()).filter((m) => m.active || selected.has(m.id));
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="プロモーション編集" back="/admin/promotions" />
      <PromotionForm menus={menus} promotion={promotion} />
      <form action={deletePromotion.bind(null, promotion.id)}>
        <button className="btn-ghost w-full text-danger">削除（利用実績がある場合は停止）</button>
      </form>
    </div>
  );
}
