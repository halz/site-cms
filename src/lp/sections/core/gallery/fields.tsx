"use client";

import { LP_LIST_MAX } from "@/lp/core/doc";
import { type FieldsProps } from "@/lp/editor/field-kit";
import { GalleryField, InstagramPicker, TextField } from "@/lp/editor/fields";

/** 編集画面の「内容」の欄 */
export function GalleryFields({ section, data, pageId, set }: FieldsProps<"gallery">) {
  const p = section.props;
  return (
    <div className="space-y-4">
      <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
      <TextField label="説明文（任意）" value={p.lead} multiline rows={2} maxLength={400} onChange={(v) => set("lead", v)} />
      <GalleryField pageId={pageId} images={p.images} max={LP_LIST_MAX.gallery} onCaption={(i, v) => set(`images.${i}.caption`, v)} onImages={(images) => set("images", images, false)} />
      <InstagramPicker
        posts={data.instagram?.posts ?? []}
        current={p.images.map((im) => im.src)}
        room={LP_LIST_MAX.gallery - p.images.length}
        onAdd={(items) => set("images", [...p.images, ...items], false)}
      />
    </div>
  );
}
