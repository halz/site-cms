"use client";

import { type FieldsProps } from "@/lp/editor/field-kit";
import { ButtonField, TextField } from "@/lp/editor/fields";

/** 編集画面の「内容」の欄 */
export function CtaFields({ section, data, set }: FieldsProps<"cta">) {
  const p = section.props;
  return (
    <div className="space-y-4">
      <TextField label="見出し" value={p.heading} multiline rows={2} maxLength={120} onChange={(v) => set("heading", v)} />
      <TextField label="説明文" value={p.body} multiline rows={3} maxLength={400} onChange={(v) => set("body", v)} />
      <ButtonField value={p.button} data={data} onChange={(k, v) => set(`button.${k}`, v, k !== "kind")} />
    </div>
  );
}
