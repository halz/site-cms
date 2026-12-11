"use client";

import { parallaxBackdrop } from "@/lp/core/doc";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { fieldDomId } from "@/lp/core/seo-alt";
import { ButtonField, ImageField, TextField } from "@/lp/editor/fields";
import { BackdropCropper } from "@/lp/editor/parallax-settings";

/** 編集画面の「内容」の欄 */
export function HeroFields({ section, doc, data, ops, pageId, set }: FieldsProps<"hero">) {
  const p = section.props;
  const imageHint = { center: "写真は文字の後ろに薄く敷かれます。", split: "写真は右側（スマホでは下）に出ます。", photo: "写真を画面いっぱいに出し、白い文字を重ねます。明るすぎない写真がおすすめです。" }[section.variant] ?? "";
  return (
    <div className="space-y-4">
      <TextField label="小見出し" value={p.eyebrow} maxLength={60} onChange={(v) => set("eyebrow", v)} placeholder="例: WELCOME" />
      <TextField label="キャッチコピー" value={p.title} multiline rows={2} maxLength={120} fieldId={fieldDomId(section.id, "title")} onChange={(v) => set("title", v)} />
      <TextField label="説明文" value={p.lead} multiline rows={4} maxLength={400} onChange={(v) => set("lead", v)} />
      {/* 小さなメインビジュアルは、写真もボタンも出さない */}
      {section.variant !== "compact" && <ButtonField value={p.button} data={data} onChange={(k, v) => set(`button.${k}`, v, k !== "kind")} />}
      {section.variant !== "compact" && <ImageField pageId={pageId} value={p.image} onChange={(url) => set("image", url, false)} hint={imageHint} />}
      {section.variant === "compact" && <p className="text-[12px] leading-relaxed text-soft">見出しだけの小さなメインビジュアルです。写真とボタンは出しません（ほかのデザイン案に切り替えると、また出せます）。</p>}
      {/* パララックスで、この写真がページの背景になっているとき: 背景としての位置・大きさ(ページ全体の「レイアウト」と同じ) */}
      {doc.theme.layout === "parallax" && p.image && parallaxBackdrop(doc.sections) === p.image && doc.sections.find((x) => !x.hidden)?.id === section.id && (
        <div className="space-y-2 rounded-lg border border-border p-3" data-hero-backdrop>
          <h4 className="text-[13px] font-medium">パララックスの背景としての位置と大きさ</h4>
          <BackdropCropper src={p.image} value={doc.theme.parallax} ops={ops} />
          <p className="text-[12px] leading-relaxed text-soft">カードの透過度は、ページ全体の「レイアウト」で変えられます。</p>
        </div>
      )}
    </div>
  );
}
