"use client";

import { useEffect, useState, useTransition } from "react";
import { ChevronLeft } from "@/components/icons";
import { Tag } from "@/components/ui";
import type { LpVersionSummary } from "@/lib/data/lp";
import type { LpDoc } from "@/lib/domain/lp";
import { AUTO_CHECKPOINT_KEEP, AUTO_CHECKPOINT_MINUTES, LP_VERSION_KIND_LABELS, type LpVersionKind } from "@/lib/domain/lp-history";
import type { TagTone } from "@/lib/labels";
import { createCheckpoint, listVersions, restoreVersion } from "./actions";

const KIND_TONES: Record<LpVersionKind, TagTone> = { publish: "green", manual: "blue", ai: "purple", auto: "neutral", restore: "amber" };

const dateTime = (iso: string) => new Date(iso).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** 履歴: 公開した版と保存点の一覧。見る(別タブのプレビュー)・この版に戻す(下書きに)・保存点を作る */
export function HistoryPanel({ pageId, doc, onRestore, onClose }: { pageId: number; doc: LpDoc; onRestore: (doc: LpDoc, when: string) => void; onClose: () => void }) {
  const [versions, setVersions] = useState<LpVersionSummary[] | null>(null);
  const [reload, setReload] = useState(0);
  const [name, setName] = useState("");
  const [message, setMessage] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    let alive = true;
    listVersions(pageId).then(
      (v) => alive && setVersions(v),
      () => alive && setMessage({ error: "履歴を読み込めませんでした" }),
    );
    return () => {
      alive = false;
    };
  }, [pageId, reload]);

  const checkpoint = () =>
    start(async () => {
      const r = await createCheckpoint(pageId, doc, "manual", name);
      if ("error" in r) setMessage({ error: r.error });
      else {
        setMessage({ ok: "保存点を作りました" });
        setName("");
        setReload((n) => n + 1);
      }
    });

  const restore = (v: LpVersionSummary) => {
    const when = dateTime(v.createdAt);
    if (!confirm(`${when} の「${LP_VERSION_KIND_LABELS[v.kind]}」の内容を、下書きに戻しますか？\nいまの内容は「戻す前」の保存点に残ります。公開中のページは、公開するまで変わりません。`)) return;
    start(async () => {
      const r = await restoreVersion(pageId, v.id, doc);
      if ("error" in r) setMessage({ error: r.error });
      else {
        onRestore(r.doc, when);
        setMessage({ ok: `${when} の版に戻しました（下書き）` });
        setReload((n) => n + 1);
      }
    });
  };

  return (
    <div>
      <div className="sticky top-0 z-10 flex min-h-12 items-center gap-2 border-b border-border bg-card/95 px-3 py-2 backdrop-blur">
        <button type="button" className="btn-icon-ghost" onClick={onClose} aria-label="履歴を閉じる">
          <ChevronLeft />
        </button>
        <h2 className="min-w-0 flex-1 truncate text-[14px] font-medium">履歴</h2>
      </div>
      <div className="space-y-4 p-4">
        <p className="text-[12px] leading-relaxed text-soft">
          公開した版と保存点です。「見る」で中身を確かめ、「この版に戻す」で下書きをその内容にできます。編集中は {AUTO_CHECKPOINT_MINUTES} 分ごとに自動で保存点を作ります（新しい {AUTO_CHECKPOINT_KEEP} 個まで残ります。公開した版と、手で作った保存点はすべて残ります）。
        </p>
        <div className="flex gap-2">
          <input className="field flex-1" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="保存点の名前（任意）" aria-label="保存点の名前" />
          <button type="button" className="btn-secondary" disabled={pending} onClick={checkpoint}>
            保存点を作る
          </button>
        </div>
        {message?.ok && <p className="text-[12px] text-success">{message.ok}</p>}
        {message?.error && <p className="text-[12px] text-danger">{message.error}</p>}

        {versions === null ? (
          <p className="py-6 text-center text-[12px] text-subtle">読み込み中…</p>
        ) : versions.length === 0 ? (
          <p className="py-6 text-center text-[12px] text-subtle">まだ履歴はありません</p>
        ) : (
          <ol className="list">
            {versions.map((v) => (
              <li key={v.id} className="space-y-2 px-3 py-3" data-version-id={v.id}>
                <div className="flex flex-wrap items-center gap-2">
                  <Tag tone={KIND_TONES[v.kind]}>{LP_VERSION_KIND_LABELS[v.kind]}</Tag>
                  <span className="text-[13px] tabular-nums">{dateTime(v.createdAt)}</span>
                  <span className="text-[12px] text-subtle">{v.actor === "owner" ? "オーナー" : "スタッフ"}</span>
                </div>
                {v.label && <p className="text-[13px] font-medium">{v.label}</p>}
                <div className="flex items-center gap-1.5">
                  <a href={`/lp-preview/${pageId}?v=${v.id}`} target="_blank" rel="noopener" className="btn-ghost">
                    見る
                  </a>
                  <button type="button" className="btn-secondary" disabled={pending} onClick={() => restore(v)}>
                    この版に戻す
                  </button>
                  <span className="ml-auto text-[11px] text-subtle">{v.sections} セクション</span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
