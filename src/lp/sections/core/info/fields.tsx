"use client";

import { LP_LIST_MAX } from "@/lp/core/doc";
import { AdminLink, type FieldsProps } from "@/lp/editor/field-kit";
import { ListEditor, SelectField, TextField, Toggle } from "@/lp/editor/fields";
import { INFO_LIMITS, type InfoKind, newInfoRow } from "./def";

const L = INFO_LIMITS;

const KIND_OPTIONS: { value: InfoKind; label: string }[] = [
  { value: "text", label: "ふつうの文章" },
  { value: "tel", label: "電話番号（押すと発信）" },
  { value: "mail", label: "メールアドレス（押すとメール）" },
  { value: "url", label: "ほかのページの URL（押すと開く）" },
];

/** 編集画面の「内容」の欄 */
export function InfoFields({ section, set }: FieldsProps<"info">) {
  const p = section.props;
  return (
    <div className="space-y-4">
      <TextField label="英字の小見出し" value={p.eyebrow} maxLength={L.eyebrow} onChange={(v) => set("eyebrow", v)} hint="空にすると、「INFO」を出します。" />
      <TextField label="見出し" value={p.heading} maxLength={L.heading} onChange={(v) => set("heading", v)} />
      <TextField label="1 行の要約" value={p.lead} maxLength={L.lead} onChange={(v) => set("lead", v)} hint="40 字以内がおすすめです（入力は 60 字まで）。" />
      {!p.lead.trim() && <p className="text-[12px] leading-relaxed text-warning">要約が空のため、公開ページには出ません。</p>}
      <Toggle label="店舗情報を自動で入れる" checked={p.shopRows} onChange={(v) => set("shopRows", v, false)} hint="住所・電話・営業時間・定休日を、表の先頭に入れます。" />
      {p.shopRows && (
        <p className="text-[12px] leading-relaxed text-soft">
          内容は <AdminLink to="shop" /> で直せます。
        </p>
      )}
      <ListEditor
        items={p.rows}
        max={LP_LIST_MAX.infoRows}
        itemLabel={(i) => `項目 ${i + 1}`}
        addLabel="項目を追加"
        fields={[
          { key: "label", label: "項目名", maxLength: L.label, placeholder: "例: 駐車場" },
          { key: "value", label: "内容", multiline: true, rows: 2, maxLength: L.value },
        ]}
        newItem={newInfoRow}
        onText={(i, k, v) => set(`rows.${i}.${k}`, v)}
        onItems={(rows) => set("rows", rows, false)}
        extra={(r, i) => <SelectField label="内容の種類" value={r.kind} options={KIND_OPTIONS} onChange={(v) => set(`rows.${i}.kind`, v, false)} />}
      />
      <TextField label="補足（任意）" value={p.note} multiline rows={2} maxLength={L.note} onChange={(v) => set("note", v)} />
    </div>
  );
}
