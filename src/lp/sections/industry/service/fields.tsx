"use client";

import { sectionList } from "@/lp/core/doc";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, ImageField, ListEditor, PhotoAltField, TextField } from "@/lp/editor/fields";
import { newServiceItem, SERVICE_LIMITS, SERVICE_TAGS } from "./def";

const L = SERVICE_LIMITS;

/** 編集画面の「内容」の欄 */
export function ServiceFields({ section, set, pageId }: FieldsProps<"service">) {
  const p = section.props;
  return (
    <div className="space-y-4">
      <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />
      <TextField label="見出し" value={p.heading} maxLength={L.heading} onChange={(v) => set("heading", v)} />
      <TextField label="1 行の要約" value={p.lead} maxLength={L.lead} onChange={(v) => set("lead", v)} hint="40 字以内がおすすめです（入力は 60 字まで）。" />
      {!p.lead.trim() && <p className="text-[12px] leading-relaxed text-warning">要約が空のため、公開ページには出ません。</p>}
      <ListEditor
        items={p.items}
        list={sectionList("service", "items")}
        newItem={newServiceItem}
        itemLabel={(i) => `サービス ${i + 1}`}
        addLabel="サービスを追加"
        fields={[
          { key: "name", label: "サービス名", maxLength: L.name, hint: "名前も説明も空の項目は、公開ページには出ません。" },
          { key: "desc", label: "説明", multiline: true, rows: 3, maxLength: L.desc, hint: "どんなサービスかを、1〜2 文で。" },
        ]}
        onText={(i, k, v) => set(`items.${i}.${k}`, v)}
        onItems={(items) => set("items", items, false)}
        extra={(it, i) => (
          <>
            <div className="space-y-2">
              <p className="label mb-0">札（任意・{SERVICE_TAGS} つまで）</p>
              {it.tags.map((t, k) => (
                <TextField key={k} label={`札 ${k + 1}`} value={t} maxLength={L.tag} placeholder={k === 0 ? "例: 出張可" : k === 1 ? "例: 要予約" : "例: 法人向け"} onChange={(v) => set(`items.${i}.tags.${k}`, v)} />
              ))}
            </div>
            {section.variant === "photo" && (
              <>
                <ImageField pageId={pageId} value={it.image} onChange={(url) => set(`items.${i}.image`, url, false)} compact hint="写真は任意です。無い項目は、名前の 1 文字目の面になります。" />
                {it.image && <PhotoAltField sectionId={section.id} path={`items.${i}.imageAlt`} value={it.imageAlt} onChange={(v) => set(`items.${i}.imageAlt`, v)} />}
              </>
            )}
          </>
        )}
      />
      {p.items.length === 0 && <p className="text-[12px] leading-relaxed text-soft">サービスを追加してください。</p>}
      <TextField label="注記（任意）" value={p.footnote} maxLength={L.footnote} onChange={(v) => set("footnote", v)} hint="一覧の下に小さく出ます。空なら表示しません。" />
      <p className="text-[12px] leading-relaxed text-soft">サービス名・札・料金や日数などの数字は、AI では書き直しません（説明文と見出し・要約だけが対象です）。</p>
    </div>
  );
}
