import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { CustomerImporter } from "./importer";

export const metadata: Metadata = { title: "顧客 CSV 取り込み" };

export default function CustomerImportPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="顧客 CSV 取り込み" back="/customers" />
      <CustomerImporter />
    </div>
  );
}
