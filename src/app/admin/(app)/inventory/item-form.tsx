"use client";

import { useActionState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { saveItem, type FormState } from "./actions";
import { ItemFields, type ItemDefaults, type Option } from "./item-fields";

export function ItemForm({
  item,
  categories,
  suppliers,
}: {
  item?: ItemDefaults & { id: number };
  categories: Option[];
  suppliers: Option[];
}) {
  const [state, action] = useActionState<FormState, FormData>(saveItem.bind(null, item?.id ?? null), null);
  return (
    <KeepForm action={action} className="card space-y-3.5">
      <ItemFields item={item} categories={categories} suppliers={suppliers} showStock={!item} />
      <FormError message={state?.error} />
      <SubmitButton className="btn-primary w-full sm:ml-auto sm:flex sm:w-fit sm:px-5">{item ? "保存" : "登録"}</SubmitButton>
    </KeepForm>
  );
}
