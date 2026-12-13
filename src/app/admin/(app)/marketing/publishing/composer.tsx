"use client";

import { useState, useTransition } from "react";
import { saveDraft, suggestText } from "./actions";

type Destination = { id: string; label: string; provider: string };

export function Composer({ destinations }: { destinations: Destination[] }) {
  const [target, setTarget] = useState(destinations[0]?.id ?? "");
  const [text, setText] = useState("");
  const [brief, setBrief] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const provider = destinations.find((d) => d.id === target)?.provider;
  return (
    <form action={saveDraft} className="card space-y-4">
      <label className="block">投稿先
        <select className="field mt-1 w-full" name="destination" value={target} onChange={(e) => setTarget(e.target.value)} required>
          {destinations.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
        </select>
      </label>
      <div className="space-y-2 border-t border-border pt-3">
        <label className="block">AI下書き用の要点（任意）
          <textarea className="field mt-1 w-full" rows={2} value={brief} maxLength={1500} onChange={(e) => setBrief(e.target.value)} placeholder="例：新メニューの予約開始。価格は記載しない。" />
        </label>
        <button className="btn-secondary" type="button" disabled={!brief.trim() || !provider || pending} onClick={() => {
          if (!provider) return;
          setError("");
          startTransition(async () => {
            const result = await suggestText(provider, brief);
            if (result.error) setError(result.error);
            if (result.text) setText(result.text);
          });
        }}>{pending ? "作成中…" : "AIで本文案を作る"}</button>
        {error && <p role="alert" className="text-danger">{error}</p>}
      </div>
      <label className="block">投稿本文
        <textarea className="field mt-1 w-full" name="text" rows={5} value={text} onChange={(e) => setText(e.target.value)} required maxLength={provider === "facebook" ? 5000 : 2200} />
      </label>
      {provider !== "x" ? <label className="block">画像URL（公開HTTPS{provider === "instagram" ? "、必須" : "、任意"}）
        <input className="field mt-1 w-full" name="imageUrl" type="url" maxLength={2048} required={provider === "instagram"} placeholder="https://…" />
      </label> : <p className="text-sm text-soft">初版のXは本文のみです。リンクは本文に入れてください。</p>}
      <button className="btn-primary" disabled={pending}>下書きを保存</button>
    </form>
  );
}
