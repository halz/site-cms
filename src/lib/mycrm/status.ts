// MyCRM へ送る「サイトの状態」の組み立て(純関数。DB・通信には触らない)。
// 入るのは、管理画面の住所・サイトの公開の状態・ページの名前と公開の状態と更新日時だけ。ページの本文・お客様の情報は入らない。
// 非公開のページの名前も入る(MyCRM の画面で、公開と非公開を見分けるため)
import type { LpPageBrief } from "@/lp/public";
import { lpPublicUrl } from "@/lp/public-edge";

export const STATUS_VERSION = 1;
export const STATUS_MAX_PAGES = 100;
export const STATUS_MAX_TITLE = 200;
export const STATUS_MAX_URL = 2048;
/** 送る文字列(UTF-8)の上限。受ける側の上限(32 KiB = 32,768 バイト)より小さくして余裕を持つ */
export const STATUS_MAX_BYTES = 32_000;

export type StatusPayload = {
  version: typeof STATUS_VERSION;
  adminUrl: string | null;
  siteEnabled: boolean;
  /** 「MyCRM の中に表示する」がオンか。MyCRM は、これが true のときだけ、画面の中に管理画面を出す */
  embed: boolean;
  siteUrl: string | null;
  pagesTotal: number;
  pages: { title: string; home: boolean; published: boolean; url: string | null; updatedAt: string }[];
};

/** UTF-16 で max 以内に切る。サロゲートペア(絵文字など)を途中で切らない */
export function truncateTitle(title: string, max = STATUS_MAX_TITLE): string {
  if (title.length <= max) return title;
  let out = "";
  for (const ch of title) {
    if (out.length + ch.length > max) break;
    out += ch;
  }
  return out;
}

/** http / https の URL(ユーザー名・パスワードなし・空白なし・2048 文字まで)だけ通す。違えば null */
function httpUrlOrNull(v: string | null | undefined): URL | null {
  if (!v || v.length > STATUS_MAX_URL || /[\s\u0000-\u001f\u007f]/.test(v)) return null;
  try {
    const u = new URL(v);
    return (u.protocol === "http:" || u.protocol === "https:") && !u.username && !u.password && u.hostname ? u : null;
  } catch {
    return null;
  }
}

/**
 * 送る内容を作る。pages は「ホームが先、あとは更新の新しい順」で渡す(listLpPageBriefs の順)。
 *  - 公開 URL は lpPublicUrl で作る。独自ドメインが無く、管理画面の住所も分からないときは null(推測しない)
 *  - siteUrl はホームが公開中のときだけ(それ以外は null)
 *  - pages は 100 件まで。pagesTotal は全体の数
 */
export function buildStatusPayload(input: { pages: LpPageBrief[]; lpHosts: string[]; adminOrigin: string | null; siteEnabled: boolean; embed?: boolean }): StatusPayload {
  const admin = httpUrlOrNull(input.adminOrigin);
  const origin = admin ? admin.origin : null;
  const urlFor = (p: LpPageBrief): string | null => {
    if (!p.published) return null;
    if (!input.lpHosts.length && !origin) return null;
    const u = httpUrlOrNull(lpPublicUrl(p, { lpHosts: input.lpHosts, origin: origin ?? "" }));
    return u ? u.href : null;
  };
  const home = input.pages.find((p) => p.isHome);
  const pages = input.pages.slice(0, STATUS_MAX_PAGES).map((p) => {
    const t = Date.parse(p.updatedAt);
    return { title: truncateTitle(p.title), home: p.isHome, published: p.published, url: urlFor(p), updatedAt: new Date(Number.isNaN(t) ? 0 : t).toISOString() };
  });
  return {
    version: STATUS_VERSION,
    adminUrl: origin,
    siteEnabled: input.siteEnabled,
    embed: input.embed === true,
    siteUrl: home ? urlFor(home) : null,
    pagesTotal: input.pages.length,
    pages,
  };
}

const utf8Bytes = (s: string): number => new TextEncoder().encode(s).length;

/**
 * 送る文字列を 1 回だけ作る(JSON)。実際に送る文字列の UTF-8 のバイト数が STATUS_MAX_BYTES 以下に収まるまで、pages を後ろから減らす
 * (並びはそのまま = ホームが先・あとは更新の新しい順なので、残るのは新しいページ)。pagesTotal は全体の数のまま。名前は切らない。
 * 数えたものと送るものが別にならないよう、送る側(putSiteStatus)はこの文字列をそのまま送る
 */
export function serializeStatusPayload(payload: StatusPayload, maxBytes = STATUS_MAX_BYTES): string {
  const text = JSON.stringify(payload);
  if (utf8Bytes(text) <= maxBytes) return text;
  // 後ろから減らして、収まる最大の件数を二分探索(件数が増えるほど大きくなる)
  let lo = 0;
  let hi = payload.pages.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (utf8Bytes(JSON.stringify({ ...payload, pages: payload.pages.slice(0, mid) })) <= maxBytes) lo = mid;
    else hi = mid - 1;
  }
  return JSON.stringify({ ...payload, pages: payload.pages.slice(0, lo) });
}
