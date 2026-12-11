"use client";

import { sectionList } from "@/lp/core/doc";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, ImageField, ListEditor, PhotoAltField, TextField } from "@/lp/editor/fields";
import { newWorksItem, WORKS_LIMITS, WORKS_SPEC_ROWS } from "./def";

const L = WORKS_LIMITS;

/** 編集画面の「内容」の欄 */
export function WorksFields({ section, set, pageId }: FieldsProps<"works">) {
  const p = section.props;
  const photo = section.variant !== "table";
  const compare = section.variant === "compare";
  return (
    <div className="space-y-4">
      <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />
      <TextField label="見出し" value={p.heading} maxLength={L.heading} onChange={(v) => set("heading", v)} />
      <TextField label="1 行の要約" value={p.lead} maxLength={L.lead} onChange={(v) => set("lead", v)} hint="40 字以内がおすすめです（入力は 60 字まで）。" />
      {!p.lead.trim() && <p className="text-[12px] leading-relaxed text-warning">要約が空のため、公開ページには出ません。</p>}
      <div className="space-y-2">
        <p className="label mb-0">絞り込みの軸の名前（任意）</p>
        {p.axisLabels.map((v, i) => (
          <TextField key={i} label={`軸 ${i + 1}`} value={v} maxLength={L.axis} placeholder={i === 0 ? "例: 業種" : "例: 種類"} onChange={(x) => set(`axisLabels.${i}`, x)} hint={i === 0 ? "事例が 5 件以上で、札の値が 2 種類以上あるとき、公開ページに絞り込みの札が出ます（札の値は、事例ごとの「軸 1・軸 2 の値」から自動で作ります）。" : undefined} />
        ))}
      </div>
      <div className="space-y-2">
        <p className="label mb-0">仕様の表の項目名（{WORKS_SPEC_ROWS} つまで・任意）</p>
        {p.specLabels.map((v, i) => (
          <TextField key={i} label={`項目 ${i + 1}`} value={v} maxLength={L.specLabel} placeholder={["例: お客様", "例: エリア", "例: 内容", "例: 工期"][i]} onChange={(x) => set(`specLabels.${i}`, x)} hint={i === 0 ? "空にした項目は、どの事例でも出ません。" : undefined} />
        ))}
      </div>
      <ListEditor
        items={p.items}
        list={sectionList("works", "items")}
        newItem={newWorksItem}
        itemLabel={(i) => `事例 ${i + 1}`}
        addLabel="事例を追加"
        fields={[
          { key: "title", label: "題名", maxLength: L.title, hint: photo ? "題名も写真も空の事例は、公開ページには出ません。" : "題名が空の事例は、公開ページには出ません（一覧表は写真を使いません）。" },
          { key: "tagA", label: `軸 1 の値（${p.axisLabels[0].trim() || "業種"}）`, maxLength: L.tag, hint: "絞り込みの札になります。同じ言葉でそろえてください。" },
          { key: "tagB", label: `軸 2 の値（${p.axisLabels[1].trim() || "種類"}）`, maxLength: L.tag },
          { key: "no", label: "番号（任意）", maxLength: L.no, hint: "空なら、並び順の番号（1, 2, …）が付きます。" },
        ]}
        onText={(i, k, v) => set(`items.${i}.${k}`, v)}
        onItems={(items) => set("items", items, false)}
        extra={(it, i) => (
          <>
            <div className="space-y-2">
              <p className="label mb-0">仕様の表の値</p>
              {it.spec.map((v, k) => (
                <TextField key={k} label={p.specLabels[k].trim() || `項目 ${k + 1}（項目名が空のため出ません）`} value={v} maxLength={L.spec} onChange={(x) => set(`items.${i}.spec.${k}`, x)} />
              ))}
            </div>
            {photo && (
              <div className="space-y-1">
                <p className="label mb-0">{compare ? "AFTER の写真（任意）" : "写真（任意）"}</p>
                <ImageField pageId={pageId} value={it.image} onChange={(url) => set(`items.${i}.image`, url, false)} compact hint="写真が無い事例は、番号と種類名の面になります。" />
                {it.image && <PhotoAltField sectionId={section.id} path={`items.${i}.imageAlt`} value={it.imageAlt} onChange={(v) => set(`items.${i}.imageAlt`, v)} />}
              </div>
            )}
            {compare && (
              <div className="space-y-1">
                <p className="label mb-0">BEFORE の写真（任意）</p>
                <ImageField pageId={pageId} value={it.imageBefore} onChange={(url) => set(`items.${i}.imageBefore`, url, false)} compact hint="BEFORE が無い事例は、AFTER の写真だけを出します。" />
                {it.imageBefore && <PhotoAltField sectionId={section.id} path={`items.${i}.imageBeforeAlt`} value={it.imageBeforeAlt} onChange={(v) => set(`items.${i}.imageBeforeAlt`, v)} />}
              </div>
            )}
          </>
        )}
      />
      {p.items.length === 0 && <p className="text-[12px] leading-relaxed text-soft">事例を追加してください。</p>}
      <p className="text-[12px] leading-relaxed text-soft">お客様名・エリア・内容・工期・札・番号・写真は、AI では書き直しません（見出し・要約と、事例の題名だけが対象です）。</p>
    </div>
  );
}
