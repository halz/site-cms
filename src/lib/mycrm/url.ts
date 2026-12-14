// MyCRM の URL の検査(純関数)。保存するのは origin だけ。通信の相手は、ここを通ったものだけ
export const SITE_DATA_PATH = "/api/integration/v1/site-data";
/** 自分の状態を MyCRM へ送る口(PUT) */
export const STATUS_PATH = "/api/integration/v1/site-status";
/** MyCRM の画面の中から開くときの「1 回だけ使える印」を、MyCRM に確かめる口(POST) */
export const EMBED_TOKEN_PATH = "/api/integration/v1/embed-token";
/** MyCRM の画面の中から、パスワードなしで管理画面へ入る口(MyCRM のフォームがここへ POST する。MyCRM 側も同じ文字を持つ) */
export const EMBED_ENTRY_PATH = "/api/auth/mycrm/embed";

/** 手元の確認用の別名(RFC 6761 の予約名)。allowLocal のときだけ http と手元への接続が許される */
export const isLocalAlias = (host: string): boolean => host.endsWith(".localhost") || host.endsWith(".test");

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

/**
 * MyCRM の URL(origin だけ)を検査する。
 *  - 経路・クエリ・ハッシュ・ユーザー情報は受けない
 *  - https だけ。http は allowLocal のとき localhost / 127.0.0.1 / *.localhost / *.test だけ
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
  if (u.username || u.password) return { ok: false, error: "URL に、ユーザー名・パスワードは入れられません" };
  if (u.search || u.hash || (u.pathname !== "/" && u.pathname !== "")) return { ok: false, error: "URL は、サイトの入り口だけを入れてください(例: https://example.com。/ のあとは要りません)" };
  const host = u.hostname.toLowerCase();
  const local = LOCAL_HOSTS.has(host) || (opts.allowLocal && isLocalAlias(host)); // *.localhost / *.test は、手元の確認(allowLocal)のときだけの別名(同じ親の名前で 2 つのアプリを並べる)。本番の判定は変えない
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
