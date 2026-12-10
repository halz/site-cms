"use client";

import { sectionList } from "@/lp/core/doc";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, ImageField, ListEditor, TextField } from "@/lp/editor/fields";
import { CLIENTS_LIMITS, newClientsItem } from "./def";

const L = CLIENTS_LIMITS;

/** 編集画面の「内容」の欄 */
export function ClientsFields({ section, set, pageId }: FieldsProps<"clients">) {
  const p = section.props;
  return (
    <div className="space-y-4">
      <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />
      <TextField label="見出し" value={p.heading} maxLength={L.heading} onChange={(v) => set("heading", v)} />
      <TextField label="1 行の要約" value={p.lead} maxLength={L.lead} onChange={(v) => set("lead", v)} hint="40 字以内がおすすめです（入力は 60 字まで）。" />
      {!p.lead.trim() && <p className="text-[12px] leading-relaxed text-warning">要約が空のため、公開ページには出ません。</p>}
      <p className="text-[12px] leading-relaxed text-warning">お取引先の名前・ロゴは、掲載の許可をいただいた範囲で載せてください（商標・ロゴの使用条件にもご注意ください）。</p>
      <ListEditor
        items={p.items}
        list={sectionList("clients", "items")}
        newItem={newClientsItem}
        itemLabel={(i) => `取引先 ${i + 1}`}
        addLabel="取引先を追加"
        fields={[
          { key: "name", label: "名前", maxLength: L.name, hint: "名前もロゴも空の項目は、公開ページには出ません。ロゴの代替文には、この名前が入ります。" },
          { key: "kind", label: "種別（任意）", maxLength: L.kind, placeholder: "例: 飲食店・自治体" },
        ]}
        onText={(i, k, v) => set(`items.${i}.${k}`, v)}
        onItems={(items) => set("items", items, false)}
        extra={(it, i) => (
          <>
            <ImageField pageId={pageId} value={it.logo} onChange={(url) => set(`items.${i}.logo`, url, false)} compact hint="ロゴは任意です（「ロゴ」のデザインで使います）。" />
            {it.logo && !it.name.trim() && <p className="text-[12px] leading-relaxed text-warning">ロゴだけの項目です。取引先の名前を入れてください（画像が出ないときや読み上げで、どの取引先か分かるようにするためです）。</p>}
          </>
        )}
      />
      {p.items.length === 0 && <p className="text-[12px] leading-relaxed text-soft">取引先を追加してください。</p>}
      <TextField label="注記（任意）" value={p.footnote} maxLength={L.footnote} onChange={(v) => set("footnote", v)} hint="一覧の下に小さく出ます。空なら表示しません。" />
      <p className="text-[12px] leading-relaxed text-soft">取引先の名前・種別は、AI では書き直しません（見出し・要約・注記だけが対象です）。</p>
    </div>
  );
}
