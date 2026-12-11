"use client";

import { setVariant } from "@/lp/core/edit";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, ImageField, PhotoAltField, TextField } from "@/lp/editor/fields";

/** 編集画面の「内容」の欄 */
export function ConceptFields({ section, doc, ops, pageId, set }: FieldsProps<"concept">) {
  const p = section.props;
  return (
    <div className="space-y-4">
      {doc.theme.style !== undefined && <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />}
      <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
      <TextField label="本文" value={p.body} multiline rows={7} maxLength={2000} onChange={(v) => set("body", v)} />
      {section.variant === "photo" ? (
        <>
          <ImageField pageId={pageId} value={p.image} onChange={(url) => set("image", url, false)} hint="写真は文章の横（スマホでは上）に出ます。" />
          {p.image && <PhotoAltField sectionId={section.id} path="imageAlt" value={p.imageAlt} onChange={(v) => set("imageAlt", v)} />}
        </>
      ) : (
        <div className="rounded-lg border border-dashed border-border p-3 text-[12px] leading-relaxed text-soft">
          写真を載せるには、デザインを「写真付き」にしてください。
          <button type="button" className="btn-secondary mt-2" onClick={() => ops.apply((d) => setVariant(d, section.id, "photo"))}>
            「写真付き」にする
          </button>
        </div>
      )}
    </div>
  );
}
