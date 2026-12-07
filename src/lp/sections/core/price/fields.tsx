"use client";

import { LP_LIST_MAX } from "@/lp/core/doc";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { ImageField, ListEditor, SelectField, TextField, Toggle } from "@/lp/editor/fields";
import { ChevronDown, ChevronUp, PlusIcon, TrashIcon } from "@/lp/host/ui";
import { newPriceRow, PRICE_LIMITS, type PriceCategory } from "./def";

const L = PRICE_LIMITS;

/** 編集画面の「内容」の欄 */
export function PriceFields({ section, set, pageId }: FieldsProps<"price">) {
  const p = section.props;
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= p.categories.length) return;
    const next = [...p.categories];
    [next[i], next[j]] = [next[j], next[i]];
    set("categories", next, false);
  };
  return (
    <div className="space-y-4">
      <TextField label="英字の小見出し" value={p.eyebrow} maxLength={L.eyebrow} onChange={(v) => set("eyebrow", v)} hint="空にすると、「PRICE」を出します。" />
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
            <div className="flex items-center gap-1">
              <legend className="flex-1 text-[12px] font-semibold text-foreground">カテゴリ {ci + 1}</legend>
              <button type="button" className="btn-icon-ghost" aria-label={`カテゴリ ${ci + 1} を上へ`} disabled={ci === 0} onClick={() => move(ci, -1)}>
                <ChevronUp />
              </button>
              <button type="button" className="btn-icon-ghost" aria-label={`カテゴリ ${ci + 1} を下へ`} disabled={ci === p.categories.length - 1} onClick={() => move(ci, 1)}>
                <ChevronDown />
              </button>
              <button type="button" className="btn-icon-ghost text-danger hover:text-danger" aria-label={`カテゴリ ${ci + 1} を削除`} onClick={() => set("categories", p.categories.filter((_, j) => j !== ci), false)}>
                <TrashIcon />
              </button>
            </div>
            <TextField label="カテゴリ名" value={c.name} maxLength={L.categoryName} onChange={(v) => set(`categories.${ci}.name`, v)} placeholder="例: カット" />
            <TextField label="カテゴリの補足（任意）" value={c.note} maxLength={L.categoryNote} onChange={(v) => set(`categories.${ci}.note`, v)} />
            <ListEditor
              items={c.rows}
              max={LP_LIST_MAX.priceRows}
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
              newItem={newPriceRow}
              onText={(i, k, v) => set(`categories.${ci}.rows.${i}.${k}`, v)}
              onItems={(rows) => set(`categories.${ci}.rows`, rows, false)}
              extra={(r, i) => (
                <>
                  <Toggle label="価格のあとに「〜」を付ける" checked={r.from} onChange={(v) => set(`categories.${ci}.rows.${i}.from`, v, false)} hint="「◯円から」の表示になります。" />
                  {section.variant === "photo" && <ImageField pageId={pageId} value={r.photo} onChange={(url) => set(`categories.${ci}.rows.${i}.photo`, url, false)} compact hint="写真は任意です。無い行は無地の面になります。" />}
                </>
              )}
            />
          </fieldset>
        ))}
        <button type="button" className="btn-secondary w-full" disabled={p.categories.length >= LP_LIST_MAX.priceCategories} onClick={() => set("categories", [...p.categories, { name: "", note: "", rows: [newPriceRow()] }], false)}>
          <PlusIcon className="size-3" />
          {p.categories.length >= LP_LIST_MAX.priceCategories ? `${LP_LIST_MAX.priceCategories} 件までです` : "カテゴリを追加"}
        </button>
      </div>
      <TextField label="注記（任意）" value={p.footnote} multiline rows={2} maxLength={L.footnote} onChange={(v) => set("footnote", v)} hint="キャンセル料・追加料金など、価格にかかわる条件を書きます。" />
    </div>
  );
}
