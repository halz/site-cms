"use client";

import { sectionList } from "@/lp/core/doc";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, ImageField, ListEditor, PhotoAltField, SelectField, TextField } from "@/lp/editor/fields";
import { PEOPLE_FACTS, PEOPLE_LIMITS, PEOPLE_LINK_KINDS, PEOPLE_LINK_LABELS, type PeopleLinkKind } from "./def";

const L = PEOPLE_LIMITS;

/** 編集画面の「内容」の欄 */
export function PeopleFields({ section, set, pageId }: FieldsProps<"people">) {
  const p = section.props;
  return (
    <div className="space-y-4">
      <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />
      <TextField label="見出し" value={p.heading} maxLength={L.heading} onChange={(v) => set("heading", v)} />
      <TextField label="1 行の要約" value={p.lead} maxLength={L.lead} onChange={(v) => set("lead", v)} hint="40 字以内がおすすめです（入力は 60 字まで）。" />
      {!p.lead.trim() && <p className="text-[12px] leading-relaxed text-warning">要約が空のため、公開ページには出ません。</p>}
      <ListEditor
        items={p.items}
        list={sectionList("people", "items")}
        itemLabel={(i) => `${i + 1} 人目`}
        addLabel="人を追加"
        fields={[
          { key: "name", label: "名前", maxLength: L.name, hint: "名前が空の人は、公開ページには出ません。" },
          { key: "role", label: "肩書", maxLength: L.role, placeholder: "例: 店長・職人・看板制作" },
          { key: "bio", label: "紹介文（任意）", multiline: true, rows: 3, maxLength: L.bio, hint: "80 字以内がおすすめです（入力は 140 字まで。カードでは長いと省略されます）。" },
        ]}
        onText={(i, k, v) => set(`items.${i}.${k}`, v)}
        onItems={(items) => set("items", items, false)}
        extra={(it, i) => (
          <>
            <div className="space-y-2">
              <p className="label mb-0">札（任意・{PEOPLE_FACTS} つまで）</p>
              {it.facts.map((f, k) => (
                <TextField key={k} label={`札 ${k + 1}`} value={f} maxLength={L.fact} placeholder={k === 0 ? "例: 経験 14 年" : k === 1 ? "例: 国家資格" : "例: 得意: 絵本の看板"} onChange={(v) => set(`items.${i}.facts.${k}`, v)} />
              ))}
            </div>
            <div className="space-y-2">
              <p className="label mb-0">SNS などのリンク（任意）</p>
              {it.links.map((l, k) => (
                <div key={k} className="space-y-1.5 rounded-md bg-muted p-2">
                  <SelectField label={`リンク ${k + 1} の種類`} value={l.kind} options={PEOPLE_LINK_KINDS.map((id) => ({ value: id, label: PEOPLE_LINK_LABELS[id] }))} onChange={(v) => set(`items.${i}.links.${k}.kind`, v as PeopleLinkKind, false)} />
                  <TextField label="URL" value={l.url} maxLength={500} placeholder="https://" onChange={(v) => set(`items.${i}.links.${k}.url`, v)} hint={k === 0 ? "https:// で始まる URL だけ使えます。空ならリンクは出ません（別のタブで開きます）。" : undefined} />
                </div>
              ))}
            </div>
            {section.variant !== "list" && (
              <>
                <ImageField pageId={pageId} value={it.photo} onChange={(url) => set(`items.${i}.photo`, url, false)} compact hint="写真は任意です。無い人は、名前の 1 文字目の面になります。" />
                {it.photo && <PhotoAltField sectionId={section.id} path={`items.${i}.photoAlt`} value={it.photoAlt} onChange={(v) => set(`items.${i}.photoAlt`, v)} />}
              </>
            )}
          </>
        )}
      />
      {p.items.length === 0 && <p className="text-[12px] leading-relaxed text-soft">人を追加してください。1 人だけでも、大きく紹介できます。</p>}
      <p className="text-[12px] leading-relaxed text-soft">名前・肩書・札・SNS のリンクは、AI では書き直しません（紹介文だけが対象です）。</p>
    </div>
  );
}
