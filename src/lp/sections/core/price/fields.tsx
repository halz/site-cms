"use client";

import { sectionList } from "@/lp/core/doc";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, ImageField, ListEditor, PhotoAltField, SelectField, TextField, Toggle } from "@/lp/editor/fields";
import { ChevronDown, ChevronUp, PlusIcon, TrashIcon } from "@/lp/host/ui";
import { PRICE_LIMITS, type PriceCategory } from "./def";

const L = PRICE_LIMITS;

/** 編集画面の「内容」の欄 */
export function PriceFields({ section, set, pageId }: FieldsProps<"price">) {
  const p = section.props;
  const categoryList = sectionList("price", "categories");
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= p.categories.length) return;
    const next = [...p.categories];
    [next[i], next[j]] = [next[j], next[i]];
    set("categories", next, false);
  };
  return (
    <div className="space-y-4">
      <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />
      <TextField label="見出し" value={p.heading} maxLength={L.heading} onChange={(v) => set("heading", v)} />
      <TextField label="1 行の要約" value={p.lead} maxLength={L.lead} onChange={(v) => set("lead", v)} hint="40 字以内がおすすめです（入力は 60 字まで）。数字や条件（「税込」「◯◯円から」など）を 1 つ入れると伝わります。" />
      {!p.lead.trim() && <p className="text-[12px] leading-relaxed text-warning">要約が空のため、公開ページには出ません。</p>}
      <SelectField
        label="税の表示"
        value={p.taxLabel}
        options={[
          { value: "none", label: "書かない" },
          { value: "incl", label: "すべて税込" },
          { value: "excl", label: "すべて税別" },
        ]}
        onChange={(v) => set("taxLabel", v, false)}
        hint="見出しの下に「表示価格はすべて税込です」などを出します。"
      />
      <div className="space-y-3">
        {p.categories.map((c: PriceCategory, ci) => (
          <fieldset key={ci} className="space-y-3 rounded-lg border-2 border-border p-3">
            <div className="flex items-center gap-1 max-sm:flex-wrap">
              <legend className="flex-1 text-[12px] font-semibold text-foreground max-sm:min-w-24">カテゴリ {ci + 1}</legend>
              <button type="button" className="btn-icon-ghost max-sm:size-11" aria-label={`カテゴリ ${ci + 1} を上へ`} disabled={ci === 0} onClick={() => move(ci, -1)}>
                <ChevronUp />
              </button>
              <button type="button" className="btn-icon-ghost max-sm:size-11" aria-label={`カテゴリ ${ci + 1} を下へ`} disabled={ci === p.categories.length - 1} onClick={() => move(ci, 1)}>
                <ChevronDown />
              </button>
              <button type="button" className="btn-icon-ghost text-danger hover:text-danger max-sm:size-11" aria-label={`カテゴリ ${ci + 1} を削除`} onClick={() => set("categories", p.categories.filter((_, j) => j !== ci), false)}>
                <TrashIcon />
              </button>
            </div>
            <TextField label="カテゴリ名" value={c.name} maxLength={L.categoryName} onChange={(v) => set(`categories.${ci}.name`, v)} placeholder="例: カット" />
            <TextField label="カテゴリの補足（任意）" value={c.note} maxLength={L.categoryNote} onChange={(v) => set(`categories.${ci}.note`, v)} />
            <ListEditor
              items={c.rows}
              list={sectionList("price", "categories.*.rows")}
              itemLabel={(i) => `${i + 1} 行目`}
              addLabel="行を追加"
              fields={[
                { key: "name", label: "品名", maxLength: L.name },
                { key: "price", label: "価格", maxLength: L.price, placeholder: "例: ¥5,500" },
                { key: "unit", label: "単位（任意）", maxLength: L.unit, placeholder: "例: 1㎡" },
                { key: "duration", label: "所要時間（任意）", maxLength: L.duration, placeholder: "例: 約 60 分" },
                { key: "desc", label: "説明（任意）", maxLength: L.desc },
                { key: "tag", label: "札（任意）", maxLength: L.tag, placeholder: "例: 人気" },
              ]}
              onText={(i, k, v) => set(`categories.${ci}.rows.${i}.${k}`, v)}
              onItems={(rows) => set(`categories.${ci}.rows`, rows, false)}
              extra={(r, i) => (
                <>
                  <Toggle label="価格のあとに「〜」を付ける" checked={r.from} onChange={(v) => set(`categories.${ci}.rows.${i}.from`, v, false)} hint="「◯円から」の表示になります。" />
                  {section.variant === "photo" && (
                    <>
                      <ImageField pageId={pageId} value={r.photo} onChange={(url) => set(`categories.${ci}.rows.${i}.photo`, url, false)} compact hint="写真は任意です。無い行は無地の面になります。" />
                      {r.photo && <PhotoAltField sectionId={section.id} path={`categories.${ci}.rows.${i}.photoAlt`} value={r.photoAlt} onChange={(v) => set(`categories.${ci}.rows.${i}.photoAlt`, v)} />}
                    </>
                  )}
                </>
              )}
            />
          </fieldset>
        ))}
        <button type="button" className="btn-secondary w-full" disabled={p.categories.length >= categoryList.max} onClick={() => set("categories", [...p.categories, categoryList.create?.()], false)}>
          <PlusIcon className="size-3" />
          {p.categories.length >= categoryList.max ? `${categoryList.max} 件までです` : "カテゴリを追加"}
        </button>
      </div>
      <TextField label="注記（任意）" value={p.footnote} multiline rows={2} maxLength={L.footnote} onChange={(v) => set("footnote", v)} hint="キャンセル料・追加料金など、価格にかかわる条件を書きます。" />
    </div>
  );
}
