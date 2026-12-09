"use client";

import { SectionStatus, type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, TextField, Toggle } from "@/lp/editor/fields";

/** 編集画面の「内容」の欄 */
export function MapFields({ section, doc, data, set }: FieldsProps<"map">) {
  const p = section.props;
  return (
    <div className="space-y-4">
      <SectionStatus type="map" data={data} />
      {doc.theme.style !== undefined && <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />}
      <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
      <TextField label="補足（任意）" value={p.note} multiline rows={3} maxLength={400} onChange={(v) => set("note", v)} placeholder="例: 渋谷駅から徒歩 5 分。1 階にカフェがあるビルの 2 階です。" />
      <Toggle label="住所を表示する" checked={p.showAddress} onChange={(v) => set("showAddress", v, false)} />
      <TextField label="経路のボタンの文字" value={p.directionsLabel} maxLength={40} onChange={(v) => set("directionsLabel", v)} hint="空にすると経路のボタンを出しません。" />
    </div>
  );
}
