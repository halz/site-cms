// MyCRM の URL の検査(純関数)。保存するのは origin だけ。通信の相手は、ここを通ったものだけ
export const SITE_DATA_PATH = "/api/integration/v1/site-data";
/** 自分の状態を MyCRM へ送る口(PUT) */
export const STATUS_PATH = "/api/integration/v1/site-status";
/** MyCRM の画面の中から開くときの「1 回だけ使える印」を、MyCRM に確かめる口(POST) */
export const EMBED_TOKEN_PATH = "/api/integration/v1/embed-token";
/** MyCRM の画面の中から、パスワードなしで管理画面へ入る口(MyCRM のフォームがここへ POST する。MyCRM 側も同じ文字を持つ) */
export const EMBED_ENTRY_PATH = "/api/auth/mycrm/embed";

/**
 * 入口が受け取る「どの画面を開くか」(フォームの `to`)。この表に無い値・2 つ以上・無いときは /admin。自由な URL は受け取らない(行き先をすり替えられない)。
 * MyCRM 側も同じ名前を持つ(左のメニューの項目に対応)
 */
export const EMBED_TARGETS = {
  lp: "/admin/lp",
  marketing: "/admin/marketing",
  instagram: "/admin/settings/instagram",
  google: "/admin/settings/google",
  search: "/admin/settings/search",
  settings: "/admin/settings",
} as const satisfies Record<string, string>;
export type EmbedTarget = keyof typeof EMBED_TARGETS;

/** フォームの本文(urlencoded)から行き先と見た目を決める。`to` が表の中の 1 つだけならその画面、それ以外は /admin。`theme` は light / dark の 1 つだけ(違えば付けない) */
export function embedDestination(form: URLSearchParams): string {
  const tos = form.getAll("to");
  const to = tos.length === 1 && Object.hasOwn(EMBED_TARGETS, tos[0]) ? EMBED_TARGETS[tos[0] as EmbedTarget] : "/admin";
  const themes = form.getAll("theme");
  const theme = themes.length === 1 && (themes[0] === "light" || themes[0] === "dark") ? themes[0] : null;
  return theme ? `${to}?embed_theme=${theme}` : to;
}

export type UrlCheck = { ok: true; origin: string } | { ok: false; error: string };

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/** IPv4 のリテラルか(4 つの 0〜255) */
function ipv4(host: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return null;
  const p = m.slice(1).map(Number);
  return p.every((n) => n <= 255) ? p : null;
}

/** 自分の内側・予約済みの IPv4 か(ループバック・プライベート・リンクローカル・CGNAT・予約・マルチキャスト) */
export function isPrivateIpv4(p: number[]): boolean {
  const [a, b] = p;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

/** DNS で引いた結果(IP の文字)が、内側の宛先か。IPv6 は、公開のアドレスと確かめられないものを内側とみなす */
export function isPrivateAddress(addr: string): boolean {
  const v4 = ipv4(addr);
  if (v4) return isPrivateIpv4(v4);
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(addr);
  if (mapped) {
    const p = ipv4(mapped[1]);
    return p ? isPrivateIpv4(p) : true;
  }
  const a = addr.toLowerCase();
  // 公開の IPv6 は 2000::/3 だけ。それ以外(::1・fe80::・fc00::・::ffff: など)は内側とみなす
  return !/^[23][0-9a-f]{3}:/.test(a);
}

/** ホスト名として使える形(英数字とハイフンのラベルを . でつないだもの)。ワイルドカード・空白・記号は入らない */
const HOSTNAME_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/;
/** 入れてはいけない文字: 空白・制御文字・;・,・引用符・*・\・<>・`・{}・|・^ */
const BAD_CHARS = /[\s\u0000-\u001f\u007f-\u009f;,'"*\\<>`{}|^]/;

/**
 * 「ちょうど 1 つの origin」か。そうなら正しい形の origin を返し、そうでなければ null(ヘッダーに入れる直前の最終確認)。
 * 受けるのは http / https の origin だけ。複数の origin(空白・カンマ区切り)・ワイルドカード・パス・クエリ・ハッシュ・ユーザー情報・
 * 空白・制御文字・;・引用符を含むものは、すべて null。ホスト名は、英数字とハイフンのラベルだけ(IPv4 のリテラルも通る。IPv6 のリテラルは使わない)
 */
export function exactOrigin(input: unknown): string | null {
  if (typeof input !== "string" || !input || BAD_CHARS.test(input)) return null;
  let u: URL;
  try {
    u = new URL(input);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password || u.search || u.hash || u.pathname !== "/") return null;
  if (!HOSTNAME_RE.test(u.hostname)) return null;
  // 元の文字列が、正しい形の origin と(末尾の / を除いて)ぴったり同じ。ホスト名の大文字・既定のポートの省略などの違いは通さない
  return input === u.origin ? u.origin : null;
}

/**
 * MyCRM の URL(origin だけ)を検査する。
 *  - 経路・クエリ・ハッシュ・ユーザー情報は受けない
 *  - https だけ。http は allowLocal のとき localhost / 127.0.0.1 だけ
 *  - allowLocal でないとき(本番)は、localhost・内側の IP・IPv6 のリテラル・単一ラベルのホストも断る
 */
export function checkMycrmUrl(input: string, opts: { allowLocal: boolean }): UrlCheck {
  const raw = input.trim();
  if (!raw) return { ok: false, error: "MyCRM の URL を入れてください" };
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return { ok: false, error: "URL の形が正しくありません(例: https://example.com)" };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { ok: false, error: "URL は https:// で始めてください" };
  if (BAD_CHARS.test(raw) || !HOSTNAME_RE.test(u.hostname)) return { ok: false, error: "URL に使えない文字が入っています(空白・記号・* など)。ホスト名は、英数字とハイフンだけで入れてください(例: https://example.com)" };
  if (u.username || u.password) return { ok: false, error: "URL に、ユーザー名・パスワードは入れられません" };
  if (u.search || u.hash || (u.pathname !== "/" && u.pathname !== "")) return { ok: false, error: "URL は、サイトの入り口だけを入れてください(例: https://example.com。/ のあとは要りません)" };
  const host = u.hostname.toLowerCase();
  const local = LOCAL_HOSTS.has(host);
  if (u.protocol === "http:" && !(opts.allowLocal && local)) return { ok: false, error: "URL は https:// で始めてください(http:// が使えるのは、手元の確認用の localhost だけです)" };
  if (!opts.allowLocal && (local || isInternalHost(host))) return { ok: false, error: "この宛先(手元・社内のアドレス)は使えません" };
  return { ok: true, origin: u.origin };
}

function isInternalHost(host: string): boolean {
  if (host.startsWith("[")) return true; // IPv6 のリテラルは使わない
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".lan") || host.endsWith(".home.arpa")) return true;
  const v4 = ipv4(host);
  if (v4) return isPrivateIpv4(v4);
  // 数字だけ・16 進などの別表記の IP(new URL は 127.1 などを 127.0.0.1 にそろえるので、ここに来るのは名前)
  if (!host.includes(".")) return true; // 単一ラベル
  return false;
}
