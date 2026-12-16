// 「MyCRM の画面の中に、管理画面を表示する」ための、純粋に近い部品(通信はしない)。
//  ・frame-ancestors(どこの画面の中に出してよいか): スイッチがオンで接続中なら、自分と MyCRM の origin だけ。それ以外は自分だけ
//  ・入口に来る「1 回だけ使える印」の形の検査(長さ・文字。合わないものは、MyCRM に問い合わせない)
//  ・入口から MyCRM への問い合わせの量の制限(印の形が合ったものだけを数える)
// このファイルは、proxy(すべての /admin の応答)からも読まれる。軽く保つ(公開ページの経路では読まない)
import { getConn } from "./store";
import { exactOrigin } from "./url";

/** 管理画面の「frame-ancestors」を読み直す間隔。スイッチ・接続の変更は、この時間(と他のサーバーの分)のうちに反映される(数秒。proxy と設定の画面は別々に覚えるので、設定の画面からは捨てられない) */
export const EMBED_STATE_TTL_MS = 5_000;
/** 入口から入った人の、管理画面の通常(staff)のセッションの長さ。MyCRM の画面を開き直せばまた入れるので、普通のログイン(30 日)より短くする */
export const EMBED_SESSION_TTL_SEC = 12 * 60 * 60;

export type EmbedState = { on: boolean; origin: string | null };
const OFF: EmbedState = { on: false, origin: null };

let cached: { at: number; value: EmbedState } | null = null;

/** スイッチがオンで、MyCRM の連携がオンのときだけ on。読めなかったら(DB の失敗)オフ扱い = 自分だけ(閉じる側に倒す)。短く覚える */
export async function getEmbedState(now = Date.now()): Promise<EmbedState> {
  if (cached && now - cached.at < EMBED_STATE_TTL_MS && now >= cached.at) return cached.value;
  try {
    const conn = await getConn();
    const value: EmbedState = conn?.enabled && conn.embed && conn.url ? { on: true, origin: conn.url } : OFF;
    cached = { at: now, value };
    return value;
  } catch {
    return OFF;
  }
}

/** 設定を変えた直後に、このサーバーの覚えを捨てる */
export function invalidateEmbedState(): void {
  cached = null;
}

/** Content-Security-Policy の値(frame-ancestors だけ。ほかの指示は足さない) */
export function frameAncestorsValue(state: EmbedState): string {
  // 保存してある宛先を、そのままヘッダーに入れない。「ちょうど 1 つの origin」と確かめられたものだけ。違えば自分だけ('self')
  const origin = state.on ? exactOrigin(state.origin) : null;
  return origin ? `frame-ancestors 'self' ${origin}` : "frame-ancestors 'self'";
}

/** 印の形: base64url の 43 文字(32 バイト)。MyCRM の作る印と同じ形 */
export const EMBED_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
export const EMBED_BODY_MAX_BYTES = 1024;

export function isEmbedTokenShape(v: unknown): v is string {
  return typeof v === "string" && EMBED_TOKEN_RE.test(v);
}

// ---- 入口から MyCRM への問い合わせの量の制限 ----
// 入口は、パスワードなしで開く(印の確かめ 1 回 = MyCRM への通信 1 回)。形の合う印を何度も送られても、MyCRM と自分のサーバーに負担をかけない:
//  ・同時に 3 つまで、1 分に 30 回まで(全体で数える。このサーバーの中だけ。サーバーが複数あれば、台数ぶんまで増える)
//  ・超えた分は、MyCRM に問い合わせず、すぐ「開けませんでした」にする
export const EMBED_MAX_INFLIGHT = 3;
export const EMBED_MAX_PER_MINUTE = 30;
let inflight = 0;
let stamps: number[] = [];

export function acquireEmbedSlot(now = Date.now()): boolean {
  stamps = stamps.filter((t) => now - t < 60_000);
  if (inflight >= EMBED_MAX_INFLIGHT || stamps.length >= EMBED_MAX_PER_MINUTE) return false;
  inflight += 1;
  stamps.push(now);
  return true;
}
export function releaseEmbedSlot(): void {
  inflight = Math.max(0, inflight - 1);
}
/** テスト用 */
export function resetEmbedLimiter(): void {
  inflight = 0;
  stamps = [];
  cached = null;
}

/** 受け取ったリクエストが「自分の origin」から来たか。Host(あれば x-forwarded-host / x-forwarded-proto の先頭)から組み立てて、Origin ヘッダーとちょうど同じかを見る。Origin が無いものは false */
export function isOwnOrigin(origin: string | null, headers: Headers, fallbackHost: string, fallbackProto: string): boolean {
  if (!origin) return false;
  const first = (v: string | null) => v?.split(",")[0]?.trim() || null;
  const host = first(headers.get("x-forwarded-host")) ?? first(headers.get("host")) ?? fallbackHost;
  const proto = first(headers.get("x-forwarded-proto")) ?? fallbackProto;
  return origin === `${proto}://${host}`;
}

/**
 * MyCRM の画面の中(iframe)で開かれたのに、ログインの印が無い・切れているときに返す短いページ。
 * ログイン画面へは転送しない(別サイトの枠の中では、ログインの Cookie が使えないブラウザーがある。パスワードを入れても進めない)。
 * 理由の違い(ブラウザーの設定か・期限切れか)はここでは区別できないので、両方の案内を出す
 */
export function unsupportedFrameHtml(mycrmOrigin: string | null = null): string {
  // 枠の外の MyCRM へ「画面が出た」と知らせる(宛先はつないである MyCRM の origin だけ。見つからなければ送らない)。この案内も、ちゃんと出ている画面
  const origin = exactOrigin(mycrmOrigin);
  const ready = origin ? `<script>try{parent.postMessage({type:"mycms-ready"},${JSON.stringify(origin).replace(/</g, "\\u003c")})}catch(e){}</script>` : "";
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>このブラウザーでは中に表示できません</title><style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;font:15px/1.7 system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;background:#fff;color:#1f2328}main{max-width:30em;text-align:center;overflow-wrap:anywhere}p{margin:0 0 12px}a{color:#0b5fd1}@media(prefers-color-scheme:dark){body{background:#16181c;color:#e6e8eb}a{color:#7db3ff}}</style></head><body><main data-embed-unsupported><p>このブラウザーでは中に表示できません。新しいタブで開いてください。</p><p><a href="/admin" target="_blank" rel="noopener">新しいタブで開く</a></p><p>しばらく使っていなかった場合は、MyCRM のこの画面を開き直してください。</p></main>${ready}</body></html>`;
}

/** 入口が「開けませんでした」のときに返す、短いページ(枠の中に出る。理由は書かない) */
export function refusalHtml(): string {
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>開けませんでした</title><style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;font:15px/1.7 system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;background:#fff;color:#1f2328}p{margin:0;max-width:28em;text-align:center;overflow-wrap:anywhere}@media(prefers-color-scheme:dark){body{background:#16181c;color:#e6e8eb}}</style></head><body><p data-embed-refused>開けませんでした。MyCRM の画面を開き直してください。</p></body></html>`;
}
