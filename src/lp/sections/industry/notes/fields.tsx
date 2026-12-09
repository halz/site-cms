"use client";

import { sectionList } from "@/lp/core/doc";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, ListEditor, TextField, Toggle } from "@/lp/editor/fields";
import { newNotesItem, NOTES_LIMITS } from "./def";

const L = NOTES_LIMITS;

/** 編集画面の「内容」の欄 */
export function NotesFields({ section, set }: FieldsProps<"notes">) {
  const p = section.props;
  return (
    <div className="space-y-4">
      <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />
      <TextField label="見出し" value={p.heading} maxLength={L.heading} onChange={(v) => set("heading", v)} />
      <TextField label="1 行の要約" value={p.lead} maxLength={L.lead} onChange={(v) => set("lead", v)} hint="40 字以内がおすすめです（入力は 60 字まで）。" />
      {!p.lead.trim() && <p className="text-[12px] leading-relaxed text-warning">要約が空のため、公開ページには出ません。</p>}
      <ListEditor
        items={p.items}
        list={sectionList("notes", "items")}
        newItem={newNotesItem}
        itemLabel={(i) => `注意事項 ${i + 1}`}
        addLabel="注意事項を追加"
        fields={[
          { key: "title", label: "見出し", maxLength: L.title, placeholder: "例: キャンセルについて" },
          { key: "body", label: "本文", multiline: true, rows: 4, maxLength: L.body, hint: "期限・料金・条件などの事実は、正確に書いてください。" },
        ]}
        onText={(i, k, v) => set(`items.${i}.${k}`, v)}
        onItems={(items) => set("items", items, false)}
        extra={(it, i) => <Toggle label="重要（「重要」の札をつけます）" checked={it.important} onChange={(v) => set(`items.${i}.important`, v, false)} hint="色だけでなく、「重要」の文字でも伝わります。" />}
      />
      {p.items.length === 0 && <p className="text-[12px] leading-relaxed text-soft">注意事項を追加してください。</p>}
      <p className="text-[12px] leading-relaxed text-soft">期限・料金・割合などの事実は、AI では書き直しません（本文の言い回しと見出し・要約だけが対象です）。</p>
    </div>
  );
}
