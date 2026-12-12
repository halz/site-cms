"use client";

import { sectionList } from "@/lp/core/doc";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, GalleryField, InstagramPicker, TextField } from "@/lp/editor/fields";

/** 編集画面の「内容」の欄 */
export function GalleryFields({ section, doc, data, pageId, set }: FieldsProps<"gallery">) {
  const p = section.props;
  const max = sectionList("gallery", "images").max;
  return (
    <div className="space-y-4">
      {doc.theme.style !== undefined && <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />}
      <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
      <TextField label="説明文（任意）" value={p.lead} multiline rows={2} maxLength={400} onChange={(v) => set("lead", v)} />
      <GalleryField pageId={pageId} sectionId={section.id} images={p.images} max={max} onCaption={(i, v) => set(`images.${i}.caption`, v)} onAlt={(i, v) => set(`images.${i}.alt`, v)} onImages={(images) => set("images", images, false)} />
      {/* 画像なしの投稿(代わりのタイルの動画)は、取り込める写真が無いので出さない */}
      <InstagramPicker
        posts={(data.instagram?.posts ?? []).flatMap((q) => (q.src === null ? [] : [{ ...q, src: q.src }]))}
        current={p.images.map((im) => im.src)}
        room={max - p.images.length}
        onAdd={(items) => set("images", [...p.images, ...items], false)}
      />
    </div>
  );
}
