import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { CustomerForm } from "../customer-form";

export const metadata: Metadata = { title: "顧客登録" };

export default function NewCustomerPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="顧客登録" back="/admin/customers" />
      <CustomerForm />
    </div>
  );
}
