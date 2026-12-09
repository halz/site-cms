"use client";

import { INSTAGRAM_COUNTS } from "@/lp/core/doc";
import { AdminLink, type FieldsProps } from "@/lp/editor/field-kit";
import { EyebrowField, TextField, Toggle } from "@/lp/editor/fields";

/** 編集画面の「内容」の欄 */
export function InstagramFields({ section, doc, data, set }: FieldsProps<"instagram">) {
  const p = section.props;
  const ig = data.instagram;
  return (
    <div className="space-y-4">
      <div className={`rounded-lg border p-3 text-[12px] leading-relaxed ${ig ? "border-border text-soft" : "border-[var(--tag-orange-border)] bg-[var(--tag-orange-bg)] text-[var(--tag-orange-text)]"}`}>
        {ig?.connected ? (
          <>
            @{ig.username} の新しい投稿を {Math.min(p.count, ig.posts.length)} 件表示しています。新しく投稿すると、1 時間ほどで自動で入れ替わります。
          </>
        ) : ig ? (
          <>@{ig.username} へのフォローのボタンだけを出しています。投稿を並べるには Instagram を接続してください。</>
        ) : (
          <>Instagram のアカウントが未設定です。アカウント名を入れるか接続するまで、公開ページにはこのセクションは出ません。</>
        )}{" "}
        <AdminLink to="instagram" />
      </div>
      {doc.theme.style !== undefined && <EyebrowField type={section.type} value={p.eyebrow} onChange={(v) => set("eyebrow", v)} />}
      <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
      <TextField label="説明文（任意）" value={p.lead} multiline rows={2} maxLength={400} onChange={(v) => set("lead", v)} />
      <fieldset className="space-y-1.5">
        <legend className="mb-1 text-[12px] text-soft">並べる数</legend>
        <div className="flex gap-1.5">
          {INSTAGRAM_COUNTS.map((n) => (
            <button key={n} type="button" aria-pressed={p.count === n} onClick={() => set("count", n, false)} className={`h-9 flex-1 rounded-lg border text-[13px] ${p.count === n ? "border-primary bg-primary/10 font-medium" : "border-border"}`}>
              {n} 件
            </button>
          ))}
        </div>
      </fieldset>
      <Toggle label="Instagram へのボタンを出す" checked={p.showButton} onChange={(v) => set("showButton", v, false)} />
      {p.showButton && <TextField label="ボタンの文字" value={p.buttonLabel} maxLength={40} onChange={(v) => set("buttonLabel", v)} />}
    </div>
  );
}
