"use client";

import { sectionList } from "@/lp/core/doc";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, ImageField, ListEditor, PhotoAltField, SelectField, TextField } from "@/lp/editor/fields";
import { NEWS_LIMITS, NEWS_SHOW, NEWS_STALE_CHOICES } from "./def";

const L = NEWS_LIMITS;

/** 編集画面の「内容」の欄 */
export function NewsFields({ section, set, pageId }: FieldsProps<"news">) {
  const p = section.props;
  const shows = Array.from({ length: NEWS_SHOW.max - NEWS_SHOW.min + 1 }, (_, k) => NEWS_SHOW.min + k);
  // 保存された日数が選択肢に無いとき(別の方法で入れた値)も、そのまま選べる
  const stale = NEWS_STALE_CHOICES.includes(p.staleDays as (typeof NEWS_STALE_CHOICES)[number]) ? [...NEWS_STALE_CHOICES] : [...NEWS_STALE_CHOICES, p.staleDays].sort((a, b) => a - b);
  return (
    <div className="space-y-4">
      <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />
      <TextField label="見出し" value={p.heading} maxLength={L.heading} onChange={(v) => set("heading", v)} />
      <TextField label="1 行の要約（任意）" value={p.lead} maxLength={L.lead} onChange={(v) => set("lead", v)} />
      <SelectField
        label="表示する件数"
        value={String(p.limit)}
        options={shows.map((n) => ({ value: String(n), label: `新しい順に ${n} 件${n === NEWS_SHOW.default ? "（おすすめ）" : ""}` }))}
        onChange={(v) => set("limit", Number(v), false)}
        hint={`登録が多くても、新しい順にこの件数だけ出します（カードのデザインは最大 4 件）。`}
      />
      <SelectField
        label="古いお知らせの扱い"
        value={String(p.staleDays)}
        options={stale.map((d) => ({ value: String(d), label: d === 0 ? "自動で隠さない" : `${d} 日より古いものは隠す${d === 180 ? "（おすすめ）" : ""}` }))}
        onChange={(v) => set("staleDays", Number(v), false)}
        hint="日付のあるお知らせが対象です。日付が空のお知らせは、古くなっても隠れません。公開ページは約 1 分ごとに今日の日付で判定します。"
      />
      <ListEditor
        items={p.items}
        list={sectionList("news", "items")}
        itemLabel={(i) => `お知らせ ${i + 1}`}
        addLabel="お知らせを追加"
        fields={[
          { key: "title", label: "見出し", maxLength: L.title, hint: "見出しが空のお知らせは、公開ページには出ません。" },
          { key: "body", label: "本文（任意）", multiline: true, rows: 3, maxLength: L.body, hint: "80 字以内がおすすめです（入力は 100 字まで）。" },
          { key: "tag", label: "札（任意）", maxLength: L.tag, placeholder: "例: 営業・新着・休業" },
        ]}
        onText={(i, k, v) => set(`items.${i}.${k}`, v)}
        onItems={(items) => set("items", items, false)}
        extra={(it, i) => (
          <>
            <div>
              <label className="label" htmlFor={`${section.id}-date-${i}`}>
                日付（任意）
              </label>
              <input id={`${section.id}-date-${i}`} type="date" className="field" value={it.date} onChange={(e) => set(`items.${i}.date`, e.target.value, false)} />
              <p className="mt-1.5 text-[12px] leading-relaxed text-soft">公開ページでは新しい日付の順に並びます（日付が空のものは最後）。</p>
            </div>
            <TextField label="詳しいページの URL（任意）" value={it.url} maxLength={500} placeholder="https:// または #menu" onChange={(v) => set(`items.${i}.url`, v)} hint="入れると、見出しがリンクになります。" />
            {section.variant === "latest" && (
              <>
                <ImageField pageId={pageId} value={it.image} onChange={(url) => set(`items.${i}.image`, url, false)} compact hint="写真は任意です（最新の 1 件に使います）。無いときは、日付を大きく出します。" />
                {it.image && <PhotoAltField sectionId={section.id} path={`items.${i}.imageAlt`} value={it.imageAlt} onChange={(v) => set(`items.${i}.imageAlt`, v)} />}
              </>
            )}
          </>
        )}
      />
      <p className="text-[12px] leading-relaxed text-soft">お知らせの日付・見出し・本文・リンクは、AI では書き直しません（セクションの見出しと要約だけが対象です）。</p>
    </div>
  );
}
