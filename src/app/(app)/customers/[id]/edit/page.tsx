import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { getCustomer } from "@/lib/data/customers";
import { CustomerForm } from "../../customer-form";

export const metadata: Metadata = { title: "顧客情報の編集" };

export default async function EditCustomerPage({ params }: PageProps<"/customers/[id]/edit">) {
  const { id } = await params;
  const customer = await getCustomer(Number(id));
  if (!customer) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="顧客情報の編集" back={`/customers/${customer.id}`} />
      <CustomerForm customer={customer} />
    </div>
  );
}
