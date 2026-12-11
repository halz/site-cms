"use client";

import { sectionList } from "@/lp/core/doc";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, ImageField, ListEditor, PhotoAltField, SelectField, TextField } from "@/lp/editor/fields";
import { newTimelineItem, TIMELINE_LIMITS } from "./def";

const L = TIMELINE_LIMITS;

/** 編集画面の「内容」の欄 */
export function TimelineFields({ section, set, pageId }: FieldsProps<"timeline">) {
  const p = section.props;
  return (
    <div className="space-y-4">
      <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />
      <TextField label="見出し" value={p.heading} maxLength={L.heading} onChange={(v) => set("heading", v)} />
      <TextField label="1 行の要約" value={p.lead} maxLength={L.lead} onChange={(v) => set("lead", v)} hint="40 字以内がおすすめです（入力は 60 字まで）。" />
      {!p.lead.trim() && <p className="text-[12px] leading-relaxed text-warning">要約が空のため、公開ページには出ません。</p>}
      <SelectField
        label="並び"
        value={p.order}
        options={[
          { value: "asc", label: "古い順（入力した順）" },
          { value: "desc", label: "新しい順（入力と逆の順）" },
        ]}
        onChange={(v) => set("order", v, false)}
        hint="年で自動には並べ替えません。入力した順のまま、表示だけ逆にします。"
      />
      <ListEditor
        items={p.items}
        list={sectionList("timeline", "items")}
        newItem={newTimelineItem}
        itemLabel={(i) => `出来事 ${i + 1}`}
        addLabel="出来事を追加"
        fields={[
          { key: "year", label: "年", maxLength: L.year, placeholder: "例: 1998 / 2003 年", hint: "書き方は自由です（「昭和 50 年」など）。空なら年なしで出ます。" },
          { key: "title", label: "題名（出来事）", maxLength: L.title, hint: "題名も本文も空の項目は、公開ページには出ません（年だけの項目も出ません）。" },
          { key: "body", label: "本文（任意）", multiline: true, rows: 3, maxLength: L.body },
        ]}
        onText={(i, k, v) => set(`items.${i}.${k}`, v)}
        onItems={(items) => set("items", items, false)}
        extra={(it, i) =>
          section.variant === "photo" && (
            <>
              <ImageField pageId={pageId} value={it.image} onChange={(url) => set(`items.${i}.image`, url, false)} compact hint="写真は任意です。無い項目は、年の面になります。" />
              {it.image && <PhotoAltField sectionId={section.id} path={`items.${i}.imageAlt`} value={it.imageAlt} onChange={(v) => set(`items.${i}.imageAlt`, v)} />}
            </>
          )
        }
      />
      {p.items.length === 0 && <p className="text-[12px] leading-relaxed text-soft">出来事を追加してください。</p>}
      <p className="text-[12px] leading-relaxed text-soft">年・題名（出来事）・写真は、AI では書き直しません（見出し・要約と、本文の言い回しだけが対象です）。</p>
    </div>
  );
}
