// LP の履歴(公開した版と、編集中の保存点)。DB には触らない純関数。

export const LP_VERSION_KINDS = ["publish", "auto", "manual", "ai", "restore"] as const;
export type LpVersionKind = (typeof LP_VERSION_KINDS)[number];

export const LP_VERSION_KIND_LABELS: Record<LpVersionKind, string> = {
  publish: "公開した版",
  auto: "自動の保存点",
  manual: "保存点",
  ai: "AI で変える前",
  restore: "戻す前",
};

export const isVersionKind = (v: unknown): v is LpVersionKind => typeof v === "string" && (LP_VERSION_KINDS as readonly string[]).includes(v);

/** 自動の保存点を作る間隔(分)と、残す数 */
export const AUTO_CHECKPOINT_MINUTES = 30;
export const AUTO_CHECKPOINT_KEEP = 30;

/** 下書きを保存するとき、その前の内容を自動の保存点に残すか(最後の履歴から AUTO_CHECKPOINT_MINUTES 以上たっていたら) */
export function shouldAutoCheckpoint(lastVersionAt: string | null, now: Date = new Date()): boolean {
  if (!lastVersionAt) return true;
  const last = Date.parse(lastVersionAt);
  return Number.isNaN(last) || now.getTime() - last >= AUTO_CHECKPOINT_MINUTES * 60_000;
}

/** 保存点の名前(任意。空白を詰めて 40 文字まで) */
export const checkpointLabel = (v: unknown): string | null => {
  const s = typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 40) : "";
  return s || null;
};

/**
 * 変更前後で変わった項目だけを { 項目: [前, 後] } で返す(操作の記録に残す形)。
 * 改行コードの違い(フォームの CRLF と保存済みの LF)は変更として扱わない
 */
export function changedFields(before: Record<string, string>, after: Record<string, string>): Record<string, [string | null, string | null]> {
  const canon = (v: string | undefined) => (v ?? "").replace(/\r\n/g, "\n");
  const out: Record<string, [string | null, string | null]> = {};
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (canon(before[k]) !== canon(after[k])) out[k] = [before[k] ?? null, after[k] ?? null];
  }
  return out;
}
