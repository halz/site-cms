"use client";

import { LP_LIST_MAX } from "@/lp/core/doc";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { ImageField, ListEditor, TextField } from "@/lp/editor/fields";
import { newStatItem, STATS_LIMITS } from "./def";

const L = STATS_LIMITS;

/** 編集画面の「内容」の欄 */
export function StatsFields({ section, set, pageId }: FieldsProps<"stats">) {
  const p = section.props;
  const noLabel = p.items.some((x) => x.value.trim() && !x.label.trim());
  return (
    <div className="space-y-4">
      <TextField label="英字の小見出し" value={p.eyebrow} maxLength={L.eyebrow} onChange={(v) => set("eyebrow", v)} hint="空にすると、「NUMBERS」を出します。" />
      <TextField label="見出し（任意）" value={p.heading} maxLength={L.heading} onChange={(v) => set("heading", v)} hint="空にすると、数字だけの帯になります。" />
      <TextField label="1 行の要約（任意）" value={p.lead} maxLength={L.lead} onChange={(v) => set("lead", v)} hint="40 字以内がおすすめです（入力は 60 字まで）。" />
      <ListEditor
        items={p.items}
        max={LP_LIST_MAX.stats}
        itemLabel={(i) => `数字 ${i + 1}`}
        addLabel="数字を追加"
        fields={[
          { key: "value", label: "数字", maxLength: L.value, placeholder: "例: 1,973" },
          { key: "unit", label: "単位（任意）", maxLength: L.unit, placeholder: "例: 年" },
          { key: "label", label: "ラベル", maxLength: L.label, placeholder: "例: 営業年数" },
          { key: "caption", label: "補足（任意）", maxLength: L.caption, placeholder: "例: 2025 年の集計" },
        ]}
        newItem={newStatItem}
        onText={(i, k, v) => set(`items.${i}.${k}`, v)}
        onItems={(items) => set("items", items, false)}
      />
      <p className="text-[12px] leading-relaxed text-soft">3〜4 個がおすすめです。数字が空の項目は、公開ページには出ません。</p>
      {noLabel && <p className="text-[12px] leading-relaxed text-warning">ラベルがあると、数字の意味が伝わります。</p>}
      {section.variant === "photo" && <ImageField pageId={pageId} value={p.image} onChange={(url) => set("image", url, false)} hint="写真の上に暗い幕をかけ、白い文字を重ねます。無いときは色の帯になります。" />}
    </div>
  );
}
