"use client";

import { contactChoices, sectionList } from "@/lp/core/doc";
import { AdminLink, type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, ImageField, ListEditor, PhotoAltField, SelectField, TextField, Toggle } from "@/lp/editor/fields";
import { CONTACT_SECTION_LIMITS, newContactMethod } from "./def";

const L = CONTACT_SECTION_LIMITS;

/** 編集画面の「内容」の欄 */
export function ContactFields({ section, set, data, pageId }: FieldsProps<"contact">) {
  const p = section.props;
  const choices = contactChoices(data);
  // まだ並べていない手段の先頭を、新しい手段の初期値にする(無ければ空 = 選んでもらう)
  const next = () => newContactMethod(choices.find((c) => c.ok && !p.methods.some((m) => m.ref === c.id))?.id ?? "");
  return (
    <div className="space-y-4">
      <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />
      <TextField label="見出し" value={p.heading} maxLength={L.heading} onChange={(v) => set("heading", v)} />
      <TextField label="1 行の要約" value={p.lead} maxLength={L.lead} onChange={(v) => set("lead", v)} hint="40 字以内がおすすめです（入力は 60 字まで）。" />
      {!p.lead.trim() && <p className="text-[12px] leading-relaxed text-warning">要約が空のため、公開ページには出ません。</p>}
      <p className="text-[12px] leading-relaxed text-soft">
        連絡手段（電話・LINE・予約サイト・メール・Instagram）は、サイトの設定の 1 か所で登録します（<AdminLink to="shop" />）。ここでは、並べる手段を選びます。
      </p>
      <ListEditor
        items={p.methods}
        list={sectionList("contact", "methods")}
        itemLabel={(i) => `手段 ${i + 1}`}
        addLabel="連絡手段を追加"
        fields={[
          { key: "label", label: "名前（任意）", maxLength: L.label, placeholder: "空なら「電話」「LINE」などになります" },
          { key: "note", label: "一言（任意）", maxLength: L.note, placeholder: "例: 受付 10:00〜19:00" },
        ]}
        newItem={next}
        onText={(i, k, v) => set(`methods.${i}.${k}`, v)}
        onItems={(methods) => set("methods", methods, false)}
        extra={(m, i) => {
          const known = choices.some((c) => c.id === m.ref);
          const options = [...(m.ref && !known ? [{ value: m.ref, label: "（登録がありません）" }] : []), ...(m.ref ? [] : [{ value: "", label: "選んでください" }]), ...choices.map((c) => ({ value: c.id, label: c.ok ? c.label : `${c.label}・いまは使えません` }))];
          const cur = choices.find((c) => c.id === m.ref);
          return (
            <>
              <SelectField label="連絡手段" value={m.ref} options={options} onChange={(v) => set(`methods.${i}.ref`, v, false)} hint={m.ref && (!cur || !cur.ok) ? "この手段はいま使えないため、公開ページには出ません。" : undefined} />
              <Toggle label="主なボタンにする（塗りつぶし）" checked={m.primary} onChange={(v) => set(`methods.${i}.primary`, v, false)} hint="主なボタンは 1 つだけです（複数にしたときは、先頭だけ。どれも選ばなければ先頭）。" />
            </>
          );
        }}
      />
      {section.variant === "split" && (
        <>
          <ImageField pageId={pageId} value={p.image} onChange={(url) => set("image", url, false)} hint="写真は任意です。無いときは、色の面に見出しを置きます。" />
          {p.image && <PhotoAltField sectionId={section.id} path="imageAlt" value={p.imageAlt} onChange={(v) => set("imageAlt", v)} />}
        </>
      )}
      <p className="text-[12px] leading-relaxed text-soft">連絡手段・電話番号・URL・受付時間は、AI では書き直しません（見出しと要約だけが対象です）。</p>
    </div>
  );
}
