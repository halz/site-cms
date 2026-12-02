import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { SupplierForm } from "../supplier-form";

export const metadata: Metadata = { title: "仕入先を追加" };

export default function NewSupplierPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="仕入先を追加" back="/admin/suppliers" />
      <SupplierForm />
    </div>
  );
}
