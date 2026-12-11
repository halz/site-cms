"use client";

import { sectionList } from "@/lp/core/doc";
import { AdminLink, SectionStatus, type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, ListEditor, SelectField, TextField } from "@/lp/editor/fields";
import { parseSnsItemUrl, resolveSnsItem, SNS_EMBED_WARN, SNS_KINDS, SNS_LABEL, SNS_URL_STORE_MAX, snsLine, type SnsKind } from "@/lp/core/sns";
import { SNS_LIMITS } from "./def";

const L = SNS_LIMITS;

const PLACEHOLDER: Record<Exclude<SnsKind, "line">, string> = {
  youtube: "https://www.youtube.com/watch?v=…",
  x: "https://x.com/アカウント名/status/…",
  tiktok: "https://www.tiktok.com/@アカウント名/video/…",
  instagram: "https://www.instagram.com/p/…",
  facebook: "https://www.facebook.com/ページ名",
  threads: "https://www.threads.com/@アカウント名/post/…",
};

/** 注意・理由の行(色だけに頼らず、記号と文字で伝える。赤は使わない) */
function Amber({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 text-[12px] leading-relaxed text-[var(--tag-amber-text)]">
      <span aria-hidden>△</span>
      <span>{children}</span>
    </p>
  );
}

/** 編集画面の「内容」の欄 */
export function SnsFields({ section, data, set }: FieldsProps<"sns">) {
  const p = section.props;
  const sns = data.sns;
  // 公開ページに出る外部の表示の数(案 B は埋め込まない。案 C は先頭だけ)
  const shown = p.items.map((it) => resolveSnsItem(it, sns, data.contacts));
  const embeds = shown.filter((r) => r.ok && r.embed !== null).length;
  const embedCount = section.variant === "links" ? 0 : section.variant === "feature" ? Math.min(1, embeds) : embeds;
  const lineOk = snsLine(sns, data.contacts) !== null;
  return (
    <div className="space-y-4">
      <SectionStatus type="sns" data={data} />
      <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />
      <TextField label="見出し" value={p.heading} maxLength={L.heading} onChange={(v) => set("heading", v)} />
      <TextField label="1 行の要約（任意）" value={p.lead} maxLength={L.lead} onChange={(v) => set("lead", v)} />
      <ListEditor
        items={p.items}
        list={sectionList("sns", "items")}
        itemLabel={(i) => `${SNS_LABEL[p.items[i]?.kind ?? "youtube"]} ${i + 1}`}
        addLabel="SNS・動画を追加"
        fields={[]}
        onText={(i, k, v) => set(`items.${i}.${k}`, v)}
        onItems={(items) => set("items", items, false)}
        extra={(it, i) => {
          const r = it.kind === "line" ? null : parseSnsItemUrl(it.kind, it.url);
          return (
            <>
              <SelectField label="種類" value={it.kind} options={SNS_KINDS.map((k) => ({ value: k, label: SNS_LABEL[k] }))} onChange={(v) => set(`items.${i}.kind`, v, false)} />
              {it.kind === "line" ? (
                lineOk ? (
                  <p className="text-[12px] leading-relaxed text-soft">設定の「SNS・連絡先」の LINE を使います（友だち追加のボタンが出ます）。</p>
                ) : (
                  <Amber>
                    LINE が登録されていません。{" "}
                    <AdminLink to="sns" />
                  </Amber>
                )
              ) : (
                <>
                  <TextField label="URL" value={it.url} maxLength={SNS_URL_STORE_MAX} placeholder={PLACEHOLDER[it.kind]} onChange={(v) => set(`items.${i}.url`, v)} hint="https:// から始まる、ブラウザで開いたときの URL を貼ってください。" />
                  {it.url.trim() !== "" && r && !r.ok && <Amber>この項目は表示されません（{r.reason}）</Amber>}
                  {r?.ok && r.note && <p className="text-[12px] leading-relaxed text-soft">{r.note}</p>}
                </>
              )}
              <TextField label="見出し（任意）" value={it.title} maxLength={L.title} placeholder="空のときは、サービスのドメインを出します" onChange={(v) => set(`items.${i}.title`, v)} />
            </>
          );
        }}
      />
      {embedCount >= SNS_EMBED_WARN && <Amber>埋め込みが {SNS_EMBED_WARN} 件を超えると、ページの表示が重くなります。案 B（リンクカード）もおすすめです</Amber>}
      {section.variant !== "links" && embeds > 0 && sns.privacyPageId === null && (
        <Amber>
          プライバシーについてのページを選ぶと、ここからリンクされます。{" "}
          <AdminLink to="sns" />
        </Amber>
      )}
      <p className="text-[12px] leading-relaxed text-soft">URL と種類は、AI では書き直しません（セクションの見出し・要約と、項目の見出しだけが対象です）。</p>
    </div>
  );
}
