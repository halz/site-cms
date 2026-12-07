"use client";

import { LP_LIST_MAX } from "@/lp/core/doc";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { ImageField, ListEditor, TextField } from "@/lp/editor/fields";
import { FLOW_LIMITS, newFlowStep } from "./def";

const L = FLOW_LIMITS;

/** 編集画面の「内容」の欄 */
export function FlowFields({ section, set, pageId }: FieldsProps<"flow">) {
  const p = section.props;
  return (
    <div className="space-y-4">
      <TextField label="英字の小見出し" value={p.eyebrow} maxLength={L.eyebrow} onChange={(v) => set("eyebrow", v)} hint="空にすると、「FLOW」を出します。" />
      <TextField label="見出し" value={p.heading} maxLength={L.heading} onChange={(v) => set("heading", v)} />
      <TextField label="1 行の要約" value={p.lead} maxLength={L.lead} onChange={(v) => set("lead", v)} hint="40 字以内がおすすめです（入力は 60 字まで）。日数や条件を 1 つ入れると伝わります。" />
      {!p.lead.trim() && <p className="text-[12px] leading-relaxed text-warning">要約が空のため、公開ページには出ません。</p>}
      <ListEditor
        items={p.steps}
        max={LP_LIST_MAX.flowSteps}
        itemLabel={(i) => `ステップ ${i + 1}`}
        addLabel="ステップを追加"
        fields={[
          { key: "title", label: "見出し", maxLength: L.title },
          { key: "body", label: "説明", multiline: true, rows: 3, maxLength: L.body },
          { key: "duration", label: "所要時間（任意）", maxLength: L.duration, placeholder: "例: 約 10 分" },
        ]}
        newItem={newFlowStep}
        onText={(i, k, v) => set(`steps.${i}.${k}`, v)}
        onItems={(steps) => set("steps", steps, false)}
        extra={(st, i) => section.variant === "photo" && <ImageField pageId={pageId} value={st.image} onChange={(url) => set(`steps.${i}.image`, url, false)} compact hint="写真は任意です。無いステップは大きな番号の面になります。" />}
      />
      {p.steps.length < 3 && <p className="text-[12px] leading-relaxed text-soft">ステップは 3 つ以上がおすすめです（1 つだけだと、流れとして伝わりにくくなります）。</p>}
    </div>
  );
}
