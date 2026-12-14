"use client";

import { AdminLink, type FieldsProps, MycrmFixNote } from "@/lp/editor/field-kit";
import { ButtonField, ImageField, PhotoAltField, TextField, Toggle } from "@/lp/editor/fields";
import { yen } from "@/lp/host/format";

/** 編集画面の「内容」の欄 */
export function CampaignFields({ section, data, pageId, set }: FieldsProps<"campaign">) {
  const p = section.props;
  const togglePromo = (id: number, show: boolean) => set("hiddenPromotionIds", show ? p.hiddenPromotionIds.filter((x) => x !== id) : [...p.hiddenPromotionIds, id], false);
  return (
    <div className="space-y-4">
      <TextField label="小見出し" value={p.eyebrow} maxLength={60} onChange={(v) => set("eyebrow", v)} placeholder="例: CAMPAIGN" />
      <TextField label="タイトル" value={p.title} multiline rows={2} maxLength={120} onChange={(v) => set("title", v)} />
      <TextField label="期間（任意）" value={p.period} maxLength={80} onChange={(v) => set("period", v)} placeholder="例: 3月31日（火）まで" />
      <TextField label="説明文（任意）" value={p.body} multiline rows={4} maxLength={600} onChange={(v) => set("body", v)} />
      <ButtonField value={p.button} data={data} onChange={(k, v) => set(`button.${k}`, v, k !== "kind")} />
      {section.variant === "image" ? (
        <>
          <ImageField pageId={pageId} value={p.image} onChange={(url) => set("image", url, false)} hint="写真は文章の横（スマホでは上）に出ます。" />
          {p.image && <PhotoAltField sectionId={section.id} path="imageAlt" value={p.imageAlt} onChange={(v) => set("imageAlt", v)} />}
        </>
      ) : (
        <p className="text-[12px] text-soft">写真を載せるには、デザインを「写真と並べる」にしてください。</p>
      )}
      <fieldset className="space-y-2 rounded-lg border border-border p-3">
        <legend className="px-1 text-[12px] text-soft">プロモーション（セット価格）</legend>
        <Toggle label="いま使えるプロモーションを自動で表示する" checked={p.showPromotions} onChange={(v) => set("showPromotions", v, false)} />
        {p.showPromotions &&
          data.promotions.map((x) => (
            <label key={x.id} className="flex items-center gap-2 text-[13px]">
              <input type="checkbox" checked={!p.hiddenPromotionIds.includes(x.id)} onChange={(e) => togglePromo(x.id, e.target.checked)} className="size-4 accent-[var(--accent)]" />
              <span className="min-w-0 flex-1 truncate">{x.name}</span>
              <span className="text-[12px] text-subtle tabular-nums">{yen(x.setPrice)}</span>
            </label>
          ))}
        {p.showPromotions && !data.promotions.length && <p className="text-[12px] text-subtle">いま使えるプロモーションはありません。</p>}
        <p className="pt-1 text-[12px] leading-relaxed text-soft">
          停止中・期間外のものは出ません。内容は{" "}
          <AdminLink to="promotions" data={data} />{" "}
          で変えられます。
        </p>
        <MycrmFixNote data={data} />
      </fieldset>
    </div>
  );
}
