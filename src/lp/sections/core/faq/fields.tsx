"use client";

import { sectionList } from "@/lp/core/doc";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, ListEditor, TextField } from "@/lp/editor/fields";

/** 編集画面の「内容」の欄 */
export function FaqFields({ section, doc, set }: FieldsProps<"faq">) {
  const p = section.props;
  return (
    <div className="space-y-4">
      {doc.theme.style !== undefined && <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />}
      <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
      <ListEditor
        items={p.items}
        list={sectionList("faq", "items")}
        itemLabel={(i) => `質問 ${i + 1}`}
        addLabel="質問を追加"
        fields={[
          { key: "q", label: "質問", maxLength: 200 },
          { key: "a", label: "答え", multiline: true, rows: 3, maxLength: 1000 },
        ]}
        onText={(i, k, v) => set(`items.${i}.${k}`, v)}
        onItems={(items) => set("items", items, false)}
      />
    </div>
  );
}
