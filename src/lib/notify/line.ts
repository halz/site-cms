// 公式 LINE アカウント(Messaging API)からの送信。送るだけで、受信(Webhook)は扱わない
// https://developers.line.biz/ja/reference/messaging-api/#send-push-message

const API = "https://api.line.me/v2/bot";
const MAX_TEXT = 5000; // テキストメッセージ 1 通の上限

export type LineSendResult = { ok: true } | { ok: false; error: string };

/** LINE API のエラーを、オーナーが次に何をすればいいか分かる日本語にする */
export function lineErrorMessage(status: number, detail = ""): string {
  if (status === 401) return "アクセストークンが無効です。設定を確認してください";
  if (status === 403) return "このアカウントでは送信できません（プランや権限を確認してください）";
  if (status === 429)
    return /monthly limit/i.test(detail) ? "今月の送信数の上限に達しました" : "送信が集中しています。少し待ってからもう一度お試しください";
  if (status === 400 && /to|user/i.test(detail))
    return "このお客様には送れません（友だち追加されていない、ブロック中、または LINE ログインと公式アカウントのプロバイダーが違います）";
  if (status === 409) return "同じメッセージはすでに送信済みです";
  if (status === 0) return "LINE に接続できませんでした";
  return `送信に失敗しました（${status}${detail ? `: ${detail.slice(0, 120)}` : ""}）`;
}

export async function pushLine(token: string, to: string, text: string, retryKey: string = crypto.randomUUID()): Promise<LineSendResult> {
  const body = text.trim().slice(0, MAX_TEXT);
  if (!body) return { ok: false, error: "本文が空です" };
  try {
    const res = await fetch(`${API}/message/push`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        // 通信エラーで再送しても二重に届かないようにする
        "X-Line-Retry-Key": retryKey,
      },
      body: JSON.stringify({ to, messages: [{ type: "text", text: body }] }),
      cache: "no-store",
    });
    if (res.ok) return { ok: true };
    let detail = "";
    try {
      const j = (await res.json()) as { message?: string; details?: { message?: string; property?: string }[] };
      detail = [j.message, ...(j.details ?? []).map((d) => `${d.property ?? ""} ${d.message ?? ""}`)].filter(Boolean).join(" / ");
    } catch {}
    return { ok: false, error: lineErrorMessage(res.status, detail) };
  } catch {
    return { ok: false, error: lineErrorMessage(0) };
  }
}

/**
 * 友だちのプロフィール(表示名・アイコン)。この公式アカウントの友だちでないユーザーID は 404 になる
 * https://developers.line.biz/ja/reference/messaging-api/#get-profile
 */
export type LineProfileResult =
  | { ok: true; name: string | null; picture: string | null }
  | { ok: false; notFriend: boolean; error: string };

export async function fetchLineProfile(token: string, userId: string): Promise<LineProfileResult> {
  try {
    const res = await fetch(`${API}/profile/${encodeURIComponent(userId)}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (res.ok) {
      const p = (await res.json()) as { displayName?: string; pictureUrl?: string };
      return { ok: true, name: p.displayName ?? null, picture: p.pictureUrl ?? null };
    }
    // 404: 友だちでない・ブロック中・別のプロバイダーのユーザーID
    return { ok: false, notFriend: res.status === 404, error: lineErrorMessage(res.status) };
  } catch {
    return { ok: false, notFriend: false, error: lineErrorMessage(0) };
  }
}

/** 接続テスト: 公式アカウント名 */
export async function fetchBotInfo(token: string): Promise<{ ok: true; name: string; basicId: string | null } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${API}/info`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!res.ok) return { ok: false, error: lineErrorMessage(res.status) };
    const b = (await res.json()) as { displayName?: string; basicId?: string };
    return { ok: true, name: b.displayName ?? b.basicId ?? "", basicId: b.basicId ?? null };
  } catch {
    return { ok: false, error: lineErrorMessage(0) };
  }
}

/** 今月の送信数と上限(上限なしのプランは limit = null) */
export async function fetchQuota(token: string): Promise<{ used: number; limit: number | null } | null> {
  try {
    const h = { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" as const };
    const [q, c] = await Promise.all([fetch(`${API}/message/quota`, h), fetch(`${API}/message/quota/consumption`, h)]);
    if (!q.ok || !c.ok) return null;
    const quota = (await q.json()) as { type?: string; value?: number };
    const used = (await c.json()) as { totalUsage?: number };
    return { used: used.totalUsage ?? 0, limit: quota.type === "limited" ? (quota.value ?? null) : null };
  } catch {
    return null;
  }
}
