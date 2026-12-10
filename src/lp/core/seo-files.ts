// robots.txt・sitemap.xml・llms.txt・IndexNow の送る内容(P9a)。どれも純関数(DB・環境・通信には触らない)。
// 出す文字は、それぞれの形式に合わせて必ず逃がす(改行・< > & などで、行や要素を足せないように)。
// 仕様: design/design-spec-next-3-seo-sns-setup.md 6.6・6.8、spec/p9a-brief.md

import { lpPublicUrl } from "./routing";

// ---- 正規のアドレス ----

/** 検索結果に出るアドレスの土台(例: https://example.com)。独自ドメイン(LP_HOST)があればその 1 つめ、なければいま開いている管理画面のドメイン */
export function siteOrigin(opts: { lpHosts: string[]; origin: string }): string {
  if (opts.lpHosts.length) return `https://${opts.lpHosts[0]}`;
  try {
    const u = new URL(opts.origin);
    if (u.protocol === "http:" || u.protocol === "https:") return u.origin;
  } catch {
    /* 下へ */
  }
  return "http://localhost:3000";
}

/** ページの正規の URL(絶対)。ホームのページは / 、それ以外は /<URL 名> */
export const canonicalUrl = (page: { slug: string; isHome: boolean }, opts: { lpHosts: string[]; origin: string }): string => lpPublicUrl(page, { lpHosts: opts.lpHosts, origin: siteOrigin(opts) });

// ---- robots.txt ----

/** AI の学習用(オフにすると拒否)。ボットの名前は、デザイン仕様 6.6 の表と同じ */
export const AI_TRAINING_BOTS = ["GPTBot", "ClaudeBot", "CCBot", "Google-Extended", "Applebot-Extended", "meta-externalagent", "Amazonbot"] as const;
/** AI 検索・引用用(オフにすると拒否) */
export const AI_SEARCH_BOTS = ["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "Applebot", "Amzn-SearchBot", "Meta-WebIndexer"] as const;

/** 行の中に入れる文字から、改行などの制御文字を除く */
const oneLineText = (v: string): string => v.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, "");

export type RobotsInput = { indexable: boolean; aiSearch: boolean; aiTraining: boolean; sitemapUrl: string | null };

/**
 * robots.txt。管理画面(/admin)と API(/api/)は、どの設定でも拒否する。
 *   indexable オフ: 全部を拒否(Sitemap の行も出さない)
 *   オン: すべてを許可しつつ、AI の 2 つの切り替えがオフのものは、そのボットを拒否(学習用・検索用)。Googlebot・bingbot は切り替えの外(常に許可)
 */
export function buildRobotsTxt(i: RobotsInput): string {
  if (!i.indexable) return "User-agent: *\nDisallow: /\n";
  const blocked: string[] = [];
  if (!i.aiTraining) blocked.push(...AI_TRAINING_BOTS);
  if (!i.aiSearch) blocked.push(...AI_SEARCH_BOTS);
  const lines = ["User-agent: *", "Allow: /", "Disallow: /admin", "Disallow: /api/"];
  if (blocked.length) lines.push("", ...blocked.map((b) => `User-agent: ${b}`), "Disallow: /");
  if (i.sitemapUrl) lines.push("", `Sitemap: ${oneLineText(i.sitemapUrl)}`);
  return `${lines.join("\n")}\n`;
}

// ---- sitemap.xml ----

const xmlEscape = (v: string): string => v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** 日時の文字を ISO 8601(UTC)にする。読めなければ null(lastmod を出さない) */
export function isoOrNull(v: string | null | undefined): string | null {
  if (!v) return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

export type SitemapEntry = { loc: string; lastmod: string | null };

/** 検索サービスに渡す、ページの一覧。priority・changefreq は出さない(Google・Bing は使わない)。1 ファイル 5 万件まで */
export function buildSitemapXml(entries: readonly SitemapEntry[]): string {
  const rows = entries.slice(0, 50000).map((e) => {
    const last = isoOrNull(e.lastmod);
    return `  <url>\n    <loc>${xmlEscape(e.loc)}</loc>${last ? `\n    <lastmod>${last}</lastmod>` : ""}\n  </url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}${rows.length ? "\n" : ""}</urlset>\n`;
}

// ---- llms.txt ----

/** 1 行の文字にする(改行を空白に。Markdown のリンクを壊す [ ] は全角に) */
const mdLine = (v: string): string => oneLineText(v.replace(/[\r\n\u2028\u2029]+/g, " ")).replace(/\s+/g, " ").replace(/\[/g, "［").replace(/\]/g, "］").trim();

export type LlmsInput = {
  name: string;
  description: string;
  address: string;
  phone: string;
  pages: { title: string; url: string }[];
};

/** AI 向けの案内ファイル(オンのときだけ出す): お店の概要と、公開中のページの一覧。いま設定にあることだけを書く */
export function buildLlmsTxt(i: LlmsInput): string {
  const lines = [`# ${mdLine(i.name) || "お店のサイト"}`];
  const desc = mdLine(i.description);
  if (desc) lines.push("", `> ${desc}`);
  const facts = [i.address.trim() && `住所: ${mdLine(i.address)}`, i.phone.trim() && `電話: ${mdLine(i.phone)}`].filter(Boolean) as string[];
  if (facts.length) lines.push("", "## お店の情報", ...facts.map((f) => `- ${f}`));
  if (i.pages.length) lines.push("", "## ページ", ...i.pages.map((p) => `- [${mdLine(p.title) || p.url}](${oneLineText(p.url).replace(/[()\s]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`)})`));
  return `${lines.join("\n")}\n`;
}

// ---- IndexNow ----

/** 送り先(決め打ち。設定や入力からは決めない) */
export const INDEX_NOW_ENDPOINT = "https://api.indexnow.org/indexnow";
/** 1 回に送れる URL の数(IndexNow の上限は 1 万) */
export const INDEX_NOW_MAX_URLS = 10000;

/** IndexNow に送る内容。key の置き場所(keyLocation)は、サイトの根の /<キー>.txt */
export function buildIndexNowBody(origin: string, key: string, urls: readonly string[]): { host: string; key: string; keyLocation: string; urlList: string[] } | null {
  let u: URL;
  try {
    u = new URL(origin);
  } catch {
    return null;
  }
  const list = [...new Set(urls)].filter((x) => x.startsWith(`${u.origin}/`)).slice(0, INDEX_NOW_MAX_URLS);
  if (!list.length) return null;
  return { host: u.host, key, keyLocation: `${u.origin}/${key}.txt`, urlList: list };
}

/**
 * IndexNow を送ってよいか。本番の環境(Vercel の本番。VERCEL_ENV = production)で、検索に載せる設定と公開の知らせの両方がオンのときだけ。
 * 手元・テスト・プレビューの環境では送らない(next start の NODE_ENV も production になるので、NODE_ENV では判断しない)
 */
export function indexNowAllowed(env: { VERCEL_ENV?: string | undefined }, seo: { indexable: boolean; indexNow: boolean }): boolean {
  return env.VERCEL_ENV === "production" && seo.indexable && seo.indexNow;
}

/** 通信の待ち時間の上限(ミリ秒)。これを超えたら、やめる(やり直さない) */
export const INDEX_NOW_TIMEOUT_MS = 3000;

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal; redirect: "error" }) => Promise<{ status: number }>;

/** 1 回だけ送る。成功しても失敗しても例外は投げない(結果だけ返す) */
export async function sendIndexNow(body: { host: string; key: string; keyLocation: string; urlList: string[] }, fetchImpl: Fetch = fetch as unknown as Fetch): Promise<{ sent: boolean; status: number | null }> {
  try {
    const res = await fetchImpl(INDEX_NOW_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(INDEX_NOW_TIMEOUT_MS),
      redirect: "error",
    });
    return { sent: true, status: res.status };
  } catch {
    return { sent: false, status: null };
  }
}
