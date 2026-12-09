"use client";

import { sectionList } from "@/lp/core/doc";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, ListEditor, TextField } from "@/lp/editor/fields";

/** 編集画面の「内容」の欄 */
export function ReasonsFields({ section, doc, set }: FieldsProps<"reasons">) {
  const p = section.props;
  return (
    <div className="space-y-4">
      {doc.theme.style !== undefined && <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />}
      <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
      <TextField label="説明文（任意）" value={p.lead} multiline rows={2} maxLength={400} onChange={(v) => set("lead", v)} />
      <ListEditor
        items={p.items}
        list={sectionList("reasons", "items")}
        itemLabel={(i) => `理由 ${i + 1}`}
        addLabel="理由を追加"
        fields={[
          { key: "title", label: "見出し", maxLength: 60 },
          { key: "body", label: "説明", multiline: true, rows: 3, maxLength: 400 },
        ]}
        onText={(i, k, v) => set(`items.${i}.${k}`, v)}
        onItems={(items) => set("items", items, false)}
      />
    </div>
  );
}
