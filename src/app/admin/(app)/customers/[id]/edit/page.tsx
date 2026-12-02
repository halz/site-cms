import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { findMergeTarget } from "@/lib/data/audit";
import { PageHeader } from "@/components/page-header";
import { getCustomer } from "@/lib/data/customers";
import { CustomerForm } from "../../customer-form";

export const metadata: Metadata = { title: "顧客情報の編集" };

export default async function EditCustomerPage({ params }: PageProps<"/admin/customers/[id]/edit">) {
  const { id } = await params;
  const customer = await getCustomer(Number(id));
  if (!customer) {
    // 顧客をまとめた後の古いリンクは、まとめた先のカルテへ
    const into = await findMergeTarget(Number(id));
    if (into) redirect(`/admin/customers/${into}/edit`);
    notFound();
  }
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="顧客情報の編集" back={`/admin/customers/${customer.id}`} />
      <CustomerForm customer={customer} />
    </div>
  );
}
