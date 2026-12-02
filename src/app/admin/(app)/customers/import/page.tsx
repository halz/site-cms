import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { CustomerImporter } from "./importer";
import { RefreshLineProfiles } from "./refresh-line";

export const metadata: Metadata = { title: "顧客 CSV 取り込み" };

export default function CustomerImportPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="顧客 CSV 取り込み" back="/admin/customers" />
      <div className="space-y-4">
        <CustomerImporter />
        <RefreshLineProfiles />
      </div>
    </div>
  );
}
