// SNS・動画の URL の読み取り(純粋な関数。DB・ブラウザには触らない)。
// 「サイトの設定」のカード(アカウント)・セクション sns(投稿や動画の URL)・正規化が、同じ関数を使う。
// 入力された URL は保存するが、公開ページのリンク・埋め込みの src は、ここで取り出した ID から決まった形で作り直したものだけを使う。
// 許可するのは、下の表のサービスのドメインだけ(それ以外・http:・短縮 URL・300 字より長い URL は使わない)。
import { LP_LIST_MAX, obj, str } from "./kit";
import type { LpContactMethod } from "./contacts";

export const SNS_KINDS = ["youtube", "x", "tiktok", "facebook", "threads", "instagram", "line"] as const;
export type SnsKind = (typeof SNS_KINDS)[number];

/** 表に自分で書いた名前だけを引く(constructor・__proto__・toString など、受け継いだ名前は無いものとして扱う) */
const own = <T extends object>(table: T, key: string): key is Extract<keyof T, string> => Object.hasOwn(table, key);

/** 画面に出すサービス名 */
export const SNS_LABEL: Record<SnsKind, string> = { youtube: "YouTube", x: "X", tiktok: "TikTok", facebook: "Facebook", threads: "Threads", instagram: "Instagram", line: "LINE" };

/** セクションに並べられる項目の数 / 項目の見出しの長さ / URL の長さ(これより長い URL は使わない)/ 保存する URL の長さの上限(長すぎる URL を切って別の URL にしないため、使えない値として残す) */
export const SNS_MAX_ITEMS = LP_LIST_MAX.sns;
export const SNS_TITLE_MAX = 40;
export const SNS_URL_MAX = 300;
export const SNS_URL_STORE_MAX = 2000;
export const SNS_NAME_MAX = 100;
/** 埋め込みがこの数以上あると、ページが重くなる(編集画面の注意。この数ちょうどから出す) */
export const SNS_EMBED_WARN = 5;

/** アカウントとして設定に持てるもの(Instagram は既存の連携、LINE は ID で別に持つ) */
export const SNS_ACCOUNT_KINDS = ["x", "youtube", "tiktok", "facebook", "threads"] as const;
export type SnsAccountKind = (typeof SNS_ACCOUNT_KINDS)[number];

// ---- 埋め込みの高さ・待ち時間(1 か所に置く) ----

/** 埋め込みの高さ(px)。YouTube は 16:9 の比率。TikTok は幅 100%(最大 325px)× 580px */
export const SNS_EMBED_HEIGHT = { x: 320, instagram: 480, tiktok: 580, facebook: 500, threads: 360 } as const;
export const SNS_TIKTOK_MAX_WIDTH = 325;
/** 読み込みを待つ時間(これを過ぎたら「表示できませんでした」) */
export const SNS_LOAD_TIMEOUT_MS = 8000;
/** 画面に近づいたら読み始める(上下 200px 手前から) */
export const SNS_ROOT_MARGIN = "200px 0px";
/** failed になったときの最小の高さ(px) */
export const SNS_FAILED_MIN_HEIGHT = 120;
/** Threads は、この幅(px)より狭いと埋め込みを出さずリンクだけにする */
export const SNS_THREADS_MIN_WIDTH = 368;

/** 外部の表示を出す読み込み用スクリプト(同じものはページに 1 回だけ読む) */
export const SNS_SCRIPT_SRC = {
  x: "https://platform.twitter.com/widgets.js",
  instagram: "https://www.instagram.com/embed.js",
  threads: "https://www.threads.com/embed.js",
  facebook: "https://connect.facebook.net/ja_JP/sdk.js#xfbml=1&version=v21.0",
} as const;

/** 外部の表示で使うドメイン(これ以外は読み込まない) */
export const SNS_ALLOWED_HOSTS = ["youtube.com", "x.com", "twitter.com", "tiktok.com", "facebook.com", "threads.com", "instagram.com", "line.me"] as const;

// ---- 共通: URL の読み取り ----

type Fail = { ok: false; reason: string };
const fail = (reason: string): Fail => ({ ok: false, reason });

const labelOf = (kind: string): string => (own(SNS_LABEL, kind) ? SNS_LABEL[kind] : "SNS");
const wrongForm = (kind: SnsKind) => `${labelOf(kind)} の URL の形ではありません。ブラウザで開いたときの URL を貼ってください。`;
const needHttps = (kind: SnsKind) => `https:// で始まる ${labelOf(kind)} の URL を入れてください。`;
/** https の URL だが、使えるドメインではないとき(許可するドメインは表から作る) */
const wrongHost = (kind: Exclude<SnsKind, "line">) => {
  const hosts = Object.keys(HOSTS[kind]).filter((h) => !/^(?:m|mobile)\./.test(h));
  const list = hosts.join(" か ");
  return `${SNS_LABEL[kind]} の URL ではありません。${list} の URL を入れてください。`;
};
const SHORT_URL = "短縮された URL は使えません。ブラウザで開いたときの URL を貼ってください。";
const TOO_LONG = `URL が長すぎます(${SNS_URL_MAX} 文字まで)。`;
const EMPTY = "URL を入れてください。";

/** 短縮 URL のドメイン(行き先が見えないので使わない) */
const SHORT_HOSTS = new Set(["t.co", "bit.ly", "tinyurl.com", "goo.gl", "vm.tiktok.com", "vt.tiktok.com", "fb.me", "fb.watch", "lin.ee", "instagr.am", "ow.ly", "buff.ly", "is.gd", "lnkd.in"]);

/** サービスごとの、使ってよいドメイン(www. は外して比べる)。値 = 正規のドメイン */
const HOSTS: Record<Exclude<SnsKind, "line">, Record<string, string>> = {
  x: { "x.com": "x.com", "twitter.com": "x.com", "mobile.twitter.com": "x.com" },
  youtube: { "youtube.com": "youtube.com", "m.youtube.com": "youtube.com", "youtu.be": "youtu.be" },
  tiktok: { "tiktok.com": "tiktok.com", "m.tiktok.com": "tiktok.com" },
  facebook: { "facebook.com": "facebook.com", "m.facebook.com": "facebook.com" },
  threads: { "threads.com": "threads.com", "threads.net": "threads.com" },
  instagram: { "instagram.com": "instagram.com" },
};

// 空白・制御文字・バックスラッシュ・全角文字などを含む入力は、URL として読まない(見た目と行き先がずれる元)
const BAD_CHARS = /[\s\u0000-\u001f\u007f-\uffff\\]/;

type Parsed = { host: string; segs: string[]; query: URLSearchParams };

/** URL を読む。https のみ・ユーザー名とパスワード無し・ポート無し・許可したドメインだけ。失敗したら理由 */
function readUrl(kind: Exclude<SnsKind, "line">, raw: string, schemeless: boolean): Parsed | Fail {
  const s = raw.trim();
  if (!s) return fail(EMPTY);
  if (!own(HOSTS, kind)) return fail(wrongForm(kind)); // 知らない種類(保存値の壊れ)は読まない
  if (s.length > SNS_URL_MAX) return fail(TOO_LONG);
  if (BAD_CHARS.test(s)) return fail(wrongForm(kind));
  let text = s;
  if (/^https:\/\//i.test(s)) text = s;
  else if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[^/?#]*:\d+(?:[/?#]|$)/.test(s)) return fail(needHttps(kind)); // http: やほかの形式
  else if (schemeless) text = `https://${s}`;
  else return fail(needHttps(kind));
  let u: URL;
  try {
    u = new URL(text);
  } catch {
    return fail(wrongForm(kind));
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return fail(wrongForm(kind));
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  const table = HOSTS[kind];
  const canon = own(table, host) ? table[host] : undefined; // 表に自分で書いたドメインだけ(constructor などの受け継いだ名前は通さない)
  if (!canon) return fail(SHORT_HOSTS.has(host) ? SHORT_URL : wrongHost(kind));
  const segs = u.pathname.split("/").filter((x) => x !== "");
  return { host: canon, segs, query: u.searchParams };
}

const NAME = /^[A-Za-z0-9_.-]{1,100}$/;
const DIGITS = /^\d{1,25}$/;
const CODE = /^[A-Za-z0-9_-]{5,40}$/;

/** サービスの機能のページの名前(アカウント名ではない) */
const RESERVED: Record<"x" | "instagram" | "facebook" | "tiktok" | "threads", Set<string>> = {
  x: new Set(["home", "i", "intent", "share", "search", "explore", "settings", "hashtag", "login", "signup", "messages", "notifications", "compose", "tos", "privacy"]),
  instagram: new Set(["p", "reel", "reels", "tv", "explore", "accounts", "stories", "direct", "about", "developer", "legal", "web", "oauth", "challenge", "emails", "directory"]),
  facebook: new Set(["sharer", "sharer.php", "share", "share.php", "dialog", "plugins", "groups", "events", "watch", "login", "login.php", "help", "policies", "tr", "photo", "photos", "photo.php", "permalink.php", "story.php", "profile.php", "pages", "marketplace", "gaming", "reel", "reels", "stories", "hashtag", "public", "people", "business", "ads", "settings", "messages", "friends", "notifications", "bookmarks", "me", "home.php", "l.php", "r.php", "flx", "v2.0", "v21.0"]),
  tiktok: new Set(),
  threads: new Set(),
};

// ---- 設定のカード(アカウント) ----

export type SnsAccountResult = { ok: true; url: string | null } | Fail;

const atName = (s: string) => (s.startsWith("@") ? s.slice(1) : s);

/**
 * アカウントの入力(@名前・名前・URL)を、保存する URL にする。空は「使わない」(url: null)。
 * X だけ、@ の無い名前も受ける。それ以外は @ か URL が必要
 */
export function parseSnsAccount(kind: SnsAccountKind, raw: string): SnsAccountResult {
  const s = raw.trim();
  if (!s) return { ok: true, url: null };
  if (s.length > SNS_URL_MAX) return fail(TOO_LONG);
  if (BAD_CHARS.test(s)) return fail(wrongForm(kind));
  if (!own(HOSTS, kind) || !own(ACCOUNT_BASE, kind)) return fail(wrongForm(kind));
  const label = labelOf(kind);
  if (s.startsWith("@") && !NAME.test(atName(s))) return fail(`${label} のアカウント名は、英数字と _ . - で、${SNS_NAME_MAX} 文字までです。`);
  const hostLike = new RegExp(`^(?:www\\.)?(?:${Object.keys(HOSTS[kind]).map((h) => h.replace(/\./g, "\\.")).join("|")})(?:[/?#]|$)`, "i");
  if (!hostLike.test(s) && NAME.test(atName(s))) {
    // 名前だけ(@ 付き、または X のみ @ 無しも可)
    if (!s.startsWith("@") && kind !== "x") return fail(`${label} は @ から始まるアカウント名か、URL を入れてください。`);
    const name = atName(s);
    return buildAccount(kind, name) ?? fail(wrongForm(kind));
  }
  const r = readUrl(kind, s, true);
  if ("ok" in r) return r;
  const { segs } = r;
  switch (kind) {
    case "x":
      return segs.length === 1 ? (buildAccount("x", segs[0]) ?? fail(wrongForm(kind))) : fail(wrongForm(kind));
    case "youtube":
      if (segs.length === 1 && segs[0].startsWith("@")) return buildAccount("youtube", segs[0].slice(1)) ?? fail(wrongForm(kind));
      if (segs.length === 2 && segs[0] === "channel" && /^UC[A-Za-z0-9_-]{22}$/.test(segs[1])) return { ok: true, url: `https://www.youtube.com/channel/${segs[1]}` };
      return fail(`${label} は @ から始まるハンドル名か、チャンネルの URL(…/channel/UC…)を入れてください。`);
    case "tiktok":
    case "threads":
      return segs.length === 1 && segs[0].startsWith("@") ? (buildAccount(kind, segs[0].slice(1)) ?? fail(wrongForm(kind))) : fail(wrongForm(kind));
    case "facebook":
      return segs.length === 1 ? (buildAccount("facebook", segs[0]) ?? fail(wrongForm(kind))) : fail(wrongForm(kind));
  }
}

const ACCOUNT_BASE: Record<SnsAccountKind, string> = { x: "https://x.com/", youtube: "https://www.youtube.com/@", tiktok: "https://www.tiktok.com/@", facebook: "https://www.facebook.com/", threads: "https://www.threads.com/@" };

function buildAccount(kind: SnsAccountKind, name: string): SnsAccountResult | null {
  if (!NAME.test(name)) return null;
  const lower = name.toLowerCase();
  if (kind === "x" && RESERVED.x.has(lower)) return null;
  if (kind === "facebook" && RESERVED.facebook.has(lower)) return null;
  if (!own(ACCOUNT_BASE, kind)) return null;
  return { ok: true, url: `${ACCOUNT_BASE[kind]}${name}` };
}

export type LineIdResult = { ok: true; id: string | null } | Fail;
/** LINE ID(@abc1234)。@ から始まり、英数字・_ - . が 100 字まで。空は「使わない」 */
export function parseLineId(raw: string): LineIdResult {
  const s = raw.trim();
  if (!s) return { ok: true, id: null };
  if (/^@[A-Za-z0-9_.-]{1,100}$/.test(s)) return { ok: true, id: s };
  return fail("LINE ID は @ から始まる英数字で入れてください(例: @abc1234)。");
}

/** LINE ID の友だち追加の URL(@ は %40 にする) */
export const lineIdUrl = (id: string): string => `https://line.me/R/ti/p/%40${id.replace(/^@/, "")}`;

/** LINE の QR 画像の URL の形(この形だけ保存・表示する) */
export const LINE_QR_PATH = "/site-assets/line-qr";
const LINE_QR_RE = /^\/site-assets\/line-qr\/[A-Za-z0-9]{8,40}$/;

// ---- 設定に持つ形 ----

export type LpSns = {
  x: string | null;
  youtube: string | null;
  tiktok: string | null;
  facebook: string | null;
  threads: string | null;
  lineId: string | null;
  lineQr: string | null;
  privacyPageId: number | null;
  confirmEmbeds: boolean;
};

export const DEFAULT_LP_SNS: LpSns = { x: null, youtube: null, tiktok: null, facebook: null, threads: null, lineId: null, lineQr: null, privacyPageId: null, confirmEmbeds: false };

/** 保存値を整える。壊れた値・使えない URL は null(同じ読み取りを通すので、保存済みの値も、あとから直した規則に合う) */
export function normalizeSns(v: unknown): LpSns {
  const o = obj(v);
  const acc = (kind: SnsAccountKind): string | null => {
    const raw = typeof o[kind] === "string" ? (o[kind] as string) : "";
    const r = parseSnsAccount(kind, raw);
    return r.ok ? r.url : null;
  };
  const line = parseLineId(typeof o.lineId === "string" ? o.lineId : "");
  const qr = typeof o.lineQr === "string" && LINE_QR_RE.test(o.lineQr) ? o.lineQr : null;
  const pid = typeof o.privacyPageId === "number" && Number.isSafeInteger(o.privacyPageId) && o.privacyPageId > 0 ? o.privacyPageId : null;
  return { x: acc("x"), youtube: acc("youtube"), tiktok: acc("tiktok"), facebook: acc("facebook"), threads: acc("threads"), lineId: line.ok ? line.id : null, lineQr: qr, privacyPageId: pid, confirmEmbeds: o.confirmEmbeds === true };
}

/** 登録してあるアカウントの URL(X・YouTube・TikTok・Facebook・Threads の順)。検索への情報(sameAs)・ページの下に使う */
export function snsAccountLinks(sns: LpSns | null | undefined): { kind: SnsAccountKind; label: string; href: string }[] {
  const out: { kind: SnsAccountKind; label: string; href: string }[] = [];
  if (!sns) return out;
  for (const kind of ["x", "youtube", "tiktok", "facebook", "threads"] as const) {
    const href = sns[kind];
    if (href) out.push({ kind, label: SNS_LABEL[kind], href });
  }
  return out;
}

const LINE_HOSTS = new Set(["line.me", "lin.ee"]);
/**
 * SNS に出す LINE の行き先。設定の LINE ID があればそれ、無ければ「連絡手段」の最初の LINE(行き先が line.me か lin.ee のもの)、どちらも無ければ null。
 * 連絡手段から設定へは写さない(読むだけ)
 */
export function snsLine(sns: LpSns | null | undefined, contacts: readonly LpContactMethod[] | null | undefined): { href: string; id: string | null; qr: string | null } | null {
  if (sns?.lineId) return { href: lineIdUrl(sns.lineId), id: sns.lineId, qr: sns.lineQr };
  for (const c of contacts ?? []) {
    if (c.kind !== "line") continue;
    try {
      const u = new URL(c.value);
      if (u.protocol === "https:" && LINE_HOSTS.has(u.hostname.toLowerCase())) return { href: u.toString(), id: null, qr: sns?.lineQr ?? null };
    } catch {
      /* 次へ */
    }
  }
  return null;
}

// ---- セクションの項目(投稿・動画の URL) ----

/** 埋め込みの元(ID から作り直した形。公開ページはここに入った値だけを使う) */
export type SnsEmbed =
  | { kind: "youtube"; src: string }
  | { kind: "tiktok"; src: string; id: string }
  | { kind: "x"; user: string; id: string }
  | { kind: "instagram"; code: string; type: "p" | "reel" }
  | { kind: "threads"; user: string; code: string }
  | { kind: "facebook"; page: string };

export type SnsItemOk = {
  ok: true;
  kind: SnsKind;
  /** 「◯◯で見る」の行き先(ID から作り直した URL) */
  link: string;
  /** 埋め込める形なら、その元。無ければ(アカウントの URL など)リンクカードだけ */
  embed: SnsEmbed | null;
  /** 編集画面に出す補足(アカウントのリンクとして出す、など) */
  note: string | null;
};
export type SnsItemResult = SnsItemOk | Fail;

const ACCOUNT_NOTE = "アカウントのページへのリンクとして出します";
const YT_CHANNEL_NOTE = "チャンネルの URL なので、アカウントのページへのリンクとして出します(動画か再生リストの URL を入れると、動画を表示できます)";
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const YT_LIST = /^(?:PL|UU|FL|LL|OLAK5uy_)[A-Za-z0-9_-]{10,60}$/;

/** 項目の URL(https:// で始まる、ブラウザで開いたときの URL)を読む。LINE は URL を使わない(snsLine) */
export function parseSnsItemUrl(kind: Exclude<SnsKind, "line">, raw: string): SnsItemResult {
  const r = readUrl(kind, raw, false);
  if ("ok" in r) return r;
  const { host, segs, query } = r;
  const acc = (link: string, note = ACCOUNT_NOTE): SnsItemResult => ({ ok: true, kind, link, embed: null, note });
  switch (kind) {
    case "youtube": {
      let id: string | null = null;
      if (host === "youtu.be") id = segs.length === 1 ? segs[0] : null;
      else if (segs.length === 1 && segs[0] === "watch") id = query.get("v");
      else if (segs.length === 2 && ["shorts", "live", "embed"].includes(segs[0])) id = segs[1];
      if (id !== null) {
        if (!YT_ID.test(id)) return fail(wrongForm(kind));
        return { ok: true, kind, link: `https://www.youtube.com/watch?v=${id}`, embed: { kind: "youtube", src: `https://www.youtube.com/embed/${id}` }, note: null };
      }
      if (segs.length === 1 && segs[0] === "playlist") {
        const list = query.get("list") ?? "";
        if (!YT_LIST.test(list)) return fail(wrongForm(kind));
        return { ok: true, kind, link: `https://www.youtube.com/playlist?list=${list}`, embed: { kind: "youtube", src: `https://www.youtube.com/embed?listType=playlist&list=${list}` }, note: null };
      }
      if (segs.length === 1 && segs[0].startsWith("@") && NAME.test(segs[0].slice(1))) return acc(`https://www.youtube.com/${segs[0]}`, YT_CHANNEL_NOTE);
      if (segs.length === 2 && segs[0] === "channel" && /^UC[A-Za-z0-9_-]{22}$/.test(segs[1])) return acc(`https://www.youtube.com/channel/${segs[1]}`, YT_CHANNEL_NOTE);
      if (segs.length === 2 && (segs[0] === "c" || segs[0] === "user") && NAME.test(segs[1])) return acc(`https://www.youtube.com/${segs[0]}/${segs[1]}`, YT_CHANNEL_NOTE);
      return fail(wrongForm(kind));
    }
    case "x": {
      const user = segs[0] ?? "";
      if (segs.length === 3 && segs[1] === "status" && /^[A-Za-z0-9_]{1,15}$/.test(user) && DIGITS.test(segs[2])) return { ok: true, kind, link: `https://x.com/${user}/status/${segs[2]}`, embed: { kind: "x", user, id: segs[2] }, note: null };
      if (segs.length === 1 && NAME.test(user) && !RESERVED.x.has(user.toLowerCase())) return acc(`https://x.com/${user}`);
      return fail(wrongForm(kind));
    }
    case "tiktok": {
      const at = segs[0] ?? "";
      if (!at.startsWith("@") || !NAME.test(at.slice(1))) return fail(wrongForm(kind));
      if (segs.length === 3 && segs[1] === "video" && DIGITS.test(segs[2])) return { ok: true, kind, link: `https://www.tiktok.com/${at}/video/${segs[2]}`, embed: { kind: "tiktok", id: segs[2], src: `https://www.tiktok.com/player/v1/${segs[2]}` }, note: null };
      if (segs.length === 1) return acc(`https://www.tiktok.com/${at}`);
      return fail(wrongForm(kind));
    }
    case "threads": {
      const at = segs[0] ?? "";
      if (!at.startsWith("@") || !NAME.test(at.slice(1))) return fail(wrongForm(kind));
      if (segs.length === 3 && segs[1] === "post" && CODE.test(segs[2])) return { ok: true, kind, link: `https://www.threads.com/${at}/post/${segs[2]}`, embed: { kind: "threads", user: at.slice(1), code: segs[2] }, note: null };
      if (segs.length === 1) return acc(`https://www.threads.com/${at}`);
      return fail(wrongForm(kind));
    }
    case "instagram": {
      // /p/コード/ ・ /reel/コード/ ・ /アカウント名/p/コード/(古い形)
      const rest = segs.length === 3 && !RESERVED.instagram.has(segs[0].toLowerCase()) && /^[A-Za-z0-9._]{1,30}$/.test(segs[0]) ? segs.slice(1) : segs;
      if (rest.length === 2 && (rest[0] === "p" || rest[0] === "reel") && CODE.test(rest[1])) {
        const type = rest[0] as "p" | "reel";
        return { ok: true, kind, link: `https://www.instagram.com/${type}/${rest[1]}/`, embed: { kind: "instagram", code: rest[1], type }, note: null };
      }
      if (segs.length === 1 && /^[A-Za-z0-9._]{1,30}$/.test(segs[0]) && !RESERVED.instagram.has(segs[0].toLowerCase())) return acc(`https://www.instagram.com/${segs[0]}/`);
      return fail(wrongForm(kind));
    }
    case "facebook": {
      if (segs.length === 1 && NAME.test(segs[0]) && !RESERVED.facebook.has(segs[0].toLowerCase())) {
        const page = `https://www.facebook.com/${segs[0]}`;
        return { ok: true, kind, link: page, embed: { kind: "facebook", page }, note: null };
      }
      return fail(wrongForm(kind));
    }
  }
}

/** 項目 1 つ(保存した形) */
export type SnsItem = { kind: SnsKind; url: string; title: string };

const isKind = (v: unknown): v is SnsKind => (SNS_KINDS as readonly unknown[]).includes(v);

/** 保存値を整える: 知らない種類・壊れた値の項目は捨てる(URL が使えるかは、表示のときに parseSnsItemUrl で調べる) */
export function normalizeSnsItems(v: unknown): SnsItem[] {
  const out: SnsItem[] = [];
  for (const x of Array.isArray(v) ? v : []) {
    if (out.length >= SNS_MAX_ITEMS) break;
    const o = obj(x);
    if (!isKind(o.kind)) continue;
    out.push({ kind: o.kind, url: o.kind === "line" ? "" : str(o.url, SNS_URL_STORE_MAX).trim(), title: str(o.title, SNS_TITLE_MAX) });
  }
  return out;
}

/** 表示する項目(あるいは表示しない理由)。LINE は URL を使わず、設定(か連絡手段)の LINE を使う */
export type SnsResolved =
  | { ok: true; item: SnsItem; kind: SnsKind; link: string; embed: SnsEmbed | null; note: string | null; host: string; title: string; qr: string | null }
  | { ok: false; item: SnsItem; reason: string };

export function hostOf(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function resolveSnsItem(item: SnsItem, sns: LpSns | null | undefined, contacts: readonly LpContactMethod[] | null | undefined): SnsResolved {
  if (item.kind === "line") {
    const l = snsLine(sns, contacts);
    if (!l) return { ok: false, item, reason: "LINE が登録されていません。設定の「SNS・連絡先」で LINE ID を入れてください" };
    return { ok: true, item, kind: "line", link: l.href, embed: null, note: null, host: hostOf(l.href), title: item.title.trim() || hostOf(l.href), qr: l.qr };
  }
  const r = parseSnsItemUrl(item.kind, item.url);
  if (!r.ok) return { ok: false, item, reason: r.reason };
  const host = hostOf(r.link);
  return { ok: true, item, kind: r.kind, link: r.link, embed: r.embed, note: r.note, host, title: item.title.trim() || host, qr: null };
}

/** 項目のうち表示できるもの(公開ページはこれだけを出す) */
export function showableSnsItems(items: readonly SnsItem[], sns: LpSns | null | undefined, contacts: readonly LpContactMethod[] | null | undefined): Extract<SnsResolved, { ok: true }>[] {
  const out: Extract<SnsResolved, { ok: true }>[] = [];
  for (const it of items) {
    const r = resolveSnsItem(it, sns, contacts);
    if (r.ok) out.push(r);
  }
  return out;
}

/** 外部のスクリプトの src に使う、埋め込みの本体の URL(スクリプトで描く形のもの)。ID から作り直す */
export function snsEmbedPermalink(e: SnsEmbed): string | null {
  switch (e.kind) {
    case "x":
      return `https://twitter.com/${e.user}/status/${e.id}`;
    case "instagram":
      return `https://www.instagram.com/${e.type}/${e.code}/`;
    case "threads":
      return `https://www.threads.com/@${e.user}/post/${e.code}`;
    case "facebook":
      return e.page;
    default:
      return null;
  }
}

/** 埋め込みの高さ(px)。YouTube は比率なので null */
export function snsEmbedHeight(kind: SnsKind): number | null {
  return own(SNS_EMBED_HEIGHT, kind) ? SNS_EMBED_HEIGHT[kind] : null;
}

/** 押してから表示する種類か(X は常に。ほかは設定の「外部の表示を出す前に確認する」がオンのとき) */
export const snsNeedsConsent = (kind: SnsKind, sns: LpSns | null | undefined): boolean => kind === "x" || sns?.confirmEmbeds === true;
