"use client";

import { sectionList } from "@/lp/core/doc";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { AREA_PLACE_MAX, splitPlaces } from "@/lp/core/industry";
import { EyebrowField, ListEditor, TextField } from "@/lp/editor/fields";
import { AREA_LIMITS, newAreaGroup } from "./def";

const L = AREA_LIMITS;

/** 編集画面の「内容」の欄 */
export function AreaFields({ section, set }: FieldsProps<"area">) {
  const p = section.props;
  return (
    <div className="space-y-4">
      <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />
      <TextField label="見出し" value={p.heading} maxLength={L.heading} onChange={(v) => set("heading", v)} />
      <TextField label="1 行の要約" value={p.lead} maxLength={L.lead} onChange={(v) => set("lead", v)} hint="40 字以内がおすすめです（入力は 60 字まで）。" />
      {!p.lead.trim() && <p className="text-[12px] leading-relaxed text-warning">要約が空のため、公開ページには出ません。</p>}
      <ListEditor
        items={p.groups}
        list={sectionList("area", "groups")}
        newItem={newAreaGroup}
        itemLabel={(i) => `エリアのまとまり ${i + 1}`}
        addLabel="まとまりを追加"
        fields={[
          { key: "label", label: "まとまりの名前", maxLength: L.label, placeholder: "例: 主な対応エリア", hint: "同じ名前を 2 つ作ると、公開ページでは 1 つにまとめます。" },
          { key: "note", label: "ひとこと（任意）", maxLength: L.note, placeholder: "例: 出張費なし" },
          { key: "places", label: "地名", multiline: true, rows: 3, maxLength: L.places, hint: "「、」「,」や改行で区切ります（「、」にそろえます）。地名が空のまとまりは、公開ページには出ません。" },
        ]}
        onText={(i, k, v) => set(`groups.${i}.${k}`, v)}
        onItems={(items) => set("groups", items, false)}
        extra={(g) => {
          const long = splitPlaces(g.places).length < g.places.split(/[、,，\r\n]+/).filter((x) => x.trim()).length;
          return long ? <p className="text-[12px] leading-relaxed text-warning">{AREA_PLACE_MAX} 字を超える地名、または重複した地名は、公開ページには出ません。</p> : null;
        }}
      />
      {p.groups.length === 0 && <p className="text-[12px] leading-relaxed text-soft">まとまりを追加してください。</p>}
      <TextField label="注記（任意）" value={p.footnote} maxLength={L.footnote} onChange={(v) => set("footnote", v)} hint="一覧の下に小さく出ます。空なら表示しません。" />
      <p className="text-[12px] leading-relaxed text-soft">地名・まとまりの名前は、AI では書き直しません（見出し・要約・注記だけが対象です）。</p>
    </div>
  );
}
