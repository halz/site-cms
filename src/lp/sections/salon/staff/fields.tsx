"use client";

import { upsertMember } from "@/lp/core/doc";
import { setSectionProp } from "@/lp/core/edit";
import { AdminLink, type FieldsProps, MycrmFixNote } from "@/lp/editor/field-kit";
import { EyebrowField, ImageField, TextField, Toggle } from "@/lp/editor/fields";

/** 編集画面の「内容」の欄 */
export function StaffFields({ section, doc, data, ops, pageId, set }: FieldsProps<"staff">) {
  const p = section.props;
  const member = (id: number) => p.members.find((m) => m.staffId === id);
  const patch = (id: number, x: Parameters<typeof upsertMember>[2], typing = false) =>
    ops.apply((d) => setSectionProp(d, section.id, "members", upsertMember(p, id, x)), typing ? `${section.id}:members.${id}` : null);
  return (
    <div className="space-y-4">
      {doc.theme.style !== undefined && <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />}
      <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
      <TextField label="説明文（任意）" value={p.lead} multiline rows={2} maxLength={400} onChange={(v) => set("lead", v)} />
      {data.staff.length === 0 && <p className="text-[12px] text-subtle">スタッフが登録されていません。</p>}
      {data.staff.map((st) => {
        const m = member(st.id);
        return (
          <fieldset key={st.id} className="space-y-2.5 rounded-lg border border-border p-3">
            <div className="flex items-center gap-2">
              <legend className="flex-1 text-[13px] font-medium">
                {st.name}
                {st.role && <span className="ml-2 text-[12px] font-normal text-subtle">{st.role}</span>}
              </legend>
              <Toggle label="表示する" checked={!m?.hidden} onChange={(v) => patch(st.id, { hidden: !v })} />
            </div>
            {!m?.hidden && (
              <>
                {st.instagram && <p className="text-[12px] text-soft">Instagram: @{st.instagram}</p>}
                <ImageField compact pageId={pageId} value={m?.photo ?? null} onChange={(url) => patch(st.id, { photo: url })} />
                <TextField label="紹介文（任意）" value={m?.bio ?? ""} multiline rows={3} maxLength={400} onChange={(v) => patch(st.id, { bio: v }, true)} />
              </>
            )}
          </fieldset>
        );
      })}
      <p className="text-[12px] leading-relaxed text-soft">
        名前・役職・並び順は{" "}
        <AdminLink to="staff" data={data} />{" "}
        の内容がそのまま出ます。
        {data.managedBy !== "mycrm" && (
          <>
            {" "}スタッフの Instagram は <AdminLink to="instagram" /> で入れられます。
          </>
        )}
      </p>
      <MycrmFixNote data={data} />
    </div>
  );
}
