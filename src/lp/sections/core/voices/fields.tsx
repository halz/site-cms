"use client";

import { sectionList } from "@/lp/core/doc";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, ListEditor, TextField } from "@/lp/editor/fields";

/** 編集画面の「内容」の欄 */
export function VoicesFields({ section, doc, set }: FieldsProps<"voices">) {
  const p = section.props;
  return (
    <div className="space-y-4">
      <p className="banner-warning text-[12px]">実際にいただいたご感想を、ご本人の了承を得て載せてください。作った声や、内容を変えた声は載せないでください。</p>
      {doc.theme.style !== undefined && <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />}
      <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
      <ListEditor
        items={p.items}
        list={sectionList("voices", "items")}
        itemLabel={(i) => `お客様の声 ${i + 1}`}
        addLabel="お客様の声を追加"
        fields={[
          { key: "text", label: "ご感想", multiline: true, rows: 4, maxLength: 600 },
          { key: "name", label: "お名前（例: K 様）", maxLength: 40 },
          { key: "attribute", label: "年代・ご利用内容（任意。例: 30代・ご来店）", maxLength: 40 },
        ]}
        onText={(i, k, v) => set(`items.${i}.${k}`, v)}
        onItems={(items) => set("items", items, false)}
      />
      <TextField label="注記" value={p.note} maxLength={200} onChange={(v) => set("note", v)} />
    </div>
  );
}
