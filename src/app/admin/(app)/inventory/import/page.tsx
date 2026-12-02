import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Importer } from "./importer";

export const metadata: Metadata = { title: "CSV インポート" };

export default async function ImportPage({ searchParams }: PageProps<"/admin/inventory/import">) {
  const { type } = await searchParams;
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="CSV インポート" back={type === "suppliers" ? "/admin/suppliers" : "/admin/inventory"} />
      <Importer initialType={type === "suppliers" ? "suppliers" : "items"} />
    </div>
  );
}
