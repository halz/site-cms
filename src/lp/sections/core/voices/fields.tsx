"use client";

import { type LpSection, REVIEW_COUNTS, sectionList, type VoicesProps } from "@/lp/core/doc";
import { PLACES_REVIEW_COUNT } from "../../social/reviews/def";
import { SectionStatus, type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, ListEditor, TextField } from "@/lp/editor/fields";

/** 2 択のボタン(「Google の口コミ」の「並べる数」と同じ作り。スマホは押す所を 44px にする) */
const choiceClass = (on: boolean) => `min-h-9 max-sm:min-h-11 flex-1 rounded-lg border px-2 py-1 text-[13px] leading-snug ${on ? "border-primary bg-primary/10 font-medium" : "border-border"}`;

/** 編集画面の「内容」の欄 */
export function VoicesFields({ section, doc, data, ops, set }: FieldsProps<"voices">) {
  const p = section.props;
  const google = p.source === "google";
  // source・googleCount は、初めの値のときは内容に無い(def.ts)ので、set(ある項目の書き換えだけ)ではなく、内容に足して書く。初めの値は undefined(保存されない)
  const choose = (x: Pick<VoicesProps, "source"> | Pick<VoicesProps, "googleCount">) =>
    ops.apply((d) => ({ ...d, sections: d.sections.map((s) => (s.id === section.id ? ({ ...s, props: { ...s.props, ...x } } as LpSection) : s)) }), null, [{ k: "leaf", sectionId: section.id }]);
  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="mb-1 text-[12px] text-soft">載せる声</legend>
        <div className="flex gap-1.5">
          {(
            [
              [undefined, "自分で入力する"],
              ["google", "Google マップの口コミを引用する"],
            ] as const
          ).map(([v, label]) => (
            <button key={label} type="button" aria-pressed={p.source === v} onClick={() => p.source !== v && choose({ source: v })} className={choiceClass(p.source === v)}>
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      {google ? <SectionStatus type="reviews" data={data} /> : <p className="banner-warning text-[12px]">実際にいただいたご感想を、ご本人の了承を得て載せてください。作った声や、内容を変えた声は載せないでください。</p>}
      {doc.theme.style !== undefined && <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />}
      <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
      {google ? (
        <>
          {p.items.some((x) => x.text.trim()) && <p className="text-[12px] text-soft">入力した声は残っています。「自分で入力する」に戻すと出ます。</p>}
          <fieldset className="space-y-1.5">
            <legend className="mb-1 text-[12px] text-soft">並べる数</legend>
            <div className="flex gap-1.5">
              {REVIEW_COUNTS.map((n) => {
                const on = (p.googleCount ?? 3) === n;
                return (
                  <button key={n} type="button" aria-pressed={on} onClick={() => !on && choose({ googleCount: n === 6 ? 6 : undefined })} className={choiceClass(on)}>
                    {n} 件
                  </button>
                );
              })}
            </div>
            {data.googleReviews?.via === "places" && <p className="text-[12px] text-soft">この方式は最大 {PLACES_REVIEW_COUNT} 件です。</p>}
          </fieldset>
          {section.variant === "bubbles" && <p className="text-[12px] text-soft">「吹き出し」を選んでいても、Google の口コミはカードで出ます。</p>}
          <p className="text-[12px] leading-relaxed text-soft">
            口コミの本文はそのまま出します（AI でも書き換えません）。
            {data.googleReviews?.via === "places" && "投稿者の画像・名前・リンクと、Google マップの表示は、Google の決まりでいつも出ます。"}
            並べ方や名前の出し方を選びたいときは、セクション「Google の口コミ」を使ってください。
          </p>
        </>
      ) : (
        <>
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
        </>
      )}
    </div>
  );
}
