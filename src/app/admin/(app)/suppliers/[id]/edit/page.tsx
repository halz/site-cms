import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { PageHeader } from "@/components/page-header";
import { db } from "@/db/client";
import { suppliers } from "@/db/schema";
import { SupplierForm } from "../../supplier-form";

export const metadata: Metadata = { title: "仕入先を編集" };

export default async function EditSupplierPage({ params }: PageProps<"/admin/suppliers/[id]/edit">) {
  const { id } = await params;
  const supplier = await db.query.suppliers.findFirst({ where: eq(suppliers.id, Number(id)) });
  if (!supplier) notFound();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="仕入先を編集" back={`/admin/suppliers/${supplier.id}`} />
      <SupplierForm supplier={supplier} />
    </div>
  );
}
