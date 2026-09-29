import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { getActiveMenus } from "@/lib/data/menus";
import { PromotionForm } from "../promotion-form";

export const metadata: Metadata = { title: "プロモーション作成" };

export default async function NewPromotionPage() {
  const menus = await getActiveMenus();
  return (
    <>
      <PageHeader title="プロモーション作成" back="/promotions" />
      <PromotionForm menus={menus} />
    </>
  );
}
