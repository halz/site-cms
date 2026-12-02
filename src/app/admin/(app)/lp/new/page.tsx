import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/lp/host/ui";
import { requireLpView } from "@/lp/server/guards";
import { LpCreateForm } from "../lp-forms";

export const metadata: Metadata = { title: "LP を作成" };

export default async function LpNewPage() {
  const access = await requireLpView();
  if (!access.edit) redirect("/admin/lp");
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="LP を作成" back="/admin/lp" />
      <LpCreateForm />
    </div>
  );
}
