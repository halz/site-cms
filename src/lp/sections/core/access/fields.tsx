"use client";

import { AdminLink, type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, TextField, Toggle } from "@/lp/editor/fields";
import { minToHm } from "@/lp/host/format";

/** 編集画面の「内容」の欄 */
export function AccessFields({ section, doc, data, set }: FieldsProps<"access">) {
  const p = section.props;
  const { shop } = data;
  const rows = [
    ["住所", shop.address.trim() || "（未設定）"],
    ["電話", shop.phone.trim() || "（未設定）"],
    ["営業時間", `${minToHm(shop.openMin)}〜${minToHm(shop.closeMin)}`],
  ];
  return (
    <div className="space-y-4">
      {doc.theme.style !== undefined && <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />}
      <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
      <TextField label="補足（任意）" value={p.note} multiline rows={3} maxLength={400} onChange={(v) => set("note", v)} placeholder="例: 駅から徒歩 3 分。駐車場はありません。" />
      <Toggle label="営業時間・定休日を表示する" checked={p.showHours} onChange={(v) => set("showHours", v, false)} />
      <Toggle
        label="Google マップの地図を表示する"
        checked={p.showMap}
        onChange={(v) => set("showMap", v, false)}
        hint={
          !data.map.embedUrl && !data.map.directionsUrl
            ? "住所を設定すると、地図と「経路を見る」が出ます。"
            : !data.map.embedUrl
              ? "地図の埋め込みは提供側の設定がまだのため、「経路を見る」のリンクだけが出ます。"
              : "編集画面では地図の代わりに目印を出します。プレビュー・公開ページで本物の地図が出ます。"
        }
      />
      <div className="space-y-1.5 rounded-lg border border-border p-3 text-[12px]">
        {rows.map(([k, v]) => (
          <p key={k} className="flex gap-3">
            <span className="w-14 shrink-0 text-subtle">{k}</span>
            <span className="min-w-0 break-words">{v}</span>
          </p>
        ))}
        <p className="pt-1 leading-relaxed text-soft">
          <AdminLink to="shop" />{" "}
          の内容がそのまま出ます。地図の場所は{" "}
          <AdminLink to="google" />{" "}
          で選べます。
        </p>
      </div>
    </div>
  );
}
