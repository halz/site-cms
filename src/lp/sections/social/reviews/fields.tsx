"use client";

import { REVIEW_COUNTS, REVIEW_POOL } from "@/lp/core/doc";
import { PLACES_REVIEW_COUNT } from "./def";
import { SectionStatus, type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, TextField, Toggle } from "@/lp/editor/fields";

/** 編集画面の「内容」の欄 */
export function ReviewsFields({ section, doc, data, set }: FieldsProps<"reviews">) {
  const p = section.props;
  // Places API の道(ビジネスプロフィール未接続): 並びと名前は選べない
  const places = data.googleReviews?.via === "places";
  return (
    <div className="space-y-4">
      <SectionStatus type="reviews" data={data} />
      {doc.theme.style !== undefined && <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />}
      <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
      <TextField label="説明文（任意）" value={p.lead} multiline rows={2} maxLength={400} onChange={(v) => set("lead", v)} />
      <fieldset className="space-y-1.5">
        <legend className="mb-1 text-[12px] text-soft">並べる数</legend>
        <div className="flex gap-1.5">
          {REVIEW_COUNTS.map((n) => (
            <button key={n} type="button" aria-pressed={p.count === n} onClick={() => set("count", n, false)} className={`h-9 flex-1 rounded-lg border text-[13px] ${p.count === n ? "border-primary bg-primary/10 font-medium" : "border-border"}`}>
              {n} 件
            </button>
          ))}
        </div>
        {places && <p className="text-[12px] text-soft">この方式は最大 {PLACES_REVIEW_COUNT} 件です。</p>}
      </fieldset>
      <fieldset className="space-y-1.5" disabled={places}>
        <legend className="mb-1 text-[12px] text-soft">並べ方</legend>
        {places && <p className="text-[12px] text-soft">いまは選べません。Google の関連度順に固定です（Google から受け取れる並びがこれだけのため）。</p>}
        {(
          [
            ["rating", "評価の高い順", `新しい口コミ ${REVIEW_POOL} 件の中から、星の多い順に並べます。`],
            ["recent", "新しい順", "届いた順に並べます。"],
          ] as const
        ).map(([v, label, hint]) => (
          <label key={v} className={`flex items-start gap-2 text-[13px] ${places ? "opacity-50" : ""}`}>
            <input type="radio" name={`sort-${section.id}`} checked={!places && p.sort === v} onChange={() => set("sort", v, false)} className="mt-0.5 size-4 accent-[var(--accent)]" />
            <span>
              {label}
              <span className="block text-[12px] text-soft">{hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <Toggle label="平均の評価と件数を出す" checked={p.showSummary} onChange={(v) => set("showSummary", v, false)} hint={places ? "Google 全体の平均の評価と件数を、口コミの上に出します。" : "評価の高い順に並べるときは、全体の評価も一緒に出すと、見る人に公平です。"} />
      {places ? (
        // 薄くするのはチェック欄だけ(わけの文は読める濃さのまま)
        <fieldset disabled className="[&_input]:opacity-50">
          <Toggle label="投稿者の名前を出す" checked onChange={() => {}} hint="いまは選べません。Google の決まりで、投稿者の画像・名前・リンクはいつも出します。" />
        </fieldset>
      ) : (
        <Toggle label="投稿者の名前を出す" checked={p.showNames} onChange={(v) => set("showNames", v, false)} hint="出さないときは「Google のユーザー」と表示します。" />
      )}
      <TextField label="Google へのリンクの文字" value={p.linkLabel} maxLength={40} onChange={(v) => set("linkLabel", v)} hint={places ? "空にすると「Google で口コミを見る」と出します。" : "空にするとリンクを出しません。"} />
      <p className="text-[12px] leading-relaxed text-soft">口コミの本文はそのまま出します（AI でも書き換えません）。{places ? "口コミは、公開ページが表示されるときに Google から読み込みます（保存しません）。" : "新しい口コミは毎朝取り込まれます。"}</p>
    </div>
  );
}
