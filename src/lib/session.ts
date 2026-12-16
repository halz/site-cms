// 管理画面のシンプルなセッション(共通パスワード = 通常、GOD_PASSWORD = オーナー専用の Godmode)。
// Cookie には「役割.有効期限.署名(HMAC-SHA256)」だけを入れる。proxy(Node.js runtime) とサーバー両方で使える Web Crypto を利用。

export const SESSION_COOKIE = "rota_session";
export const SESSION_TTL_SEC = 60 * 60 * 24 * 30; // 30日

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET (16文字以上) を設定してください");
  return s;
}

async function hmac(data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return Buffer.from(sig).toString("base64url");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** 管理画面の役割。god = オーナー専用の全権限(Godmode)、staff = 通常 */
export type SessionRole = "god" | "staff";

/**
 * 署名する内容。Godmode は GOD_PASSWORD も混ぜるので、パスワードを変える・消すと Godmode のセッションは無効になる。
 * 未設定なら null(Godmode のセッションは作れない・通らない)
 */
function signedPayload(role: SessionRole, exp: string): string | null {
  if (role === "staff") return `staff:${exp}`;
  const god = process.env.GOD_PASSWORD;
  return god ? `god:${exp}:${god}` : null;
}

/** Cookie: 「役割.有効期限.署名」 */
export async function createSessionToken(role: SessionRole = "staff", now = Date.now(), ttlSec = SESSION_TTL_SEC): Promise<string> {
  const exp = String(Math.floor(now / 1000) + ttlSec);
  const payload = signedPayload(role, exp);
  if (!payload) throw new Error("GOD_PASSWORD が未設定です");
  return `${role}.${exp}.${await hmac(payload)}`;
}

/** 有効なセッションの役割。無効なら null。以前の形式(有効期限.署名)は通常(staff)として扱う */
export async function getSessionRole(token: string | undefined, now = Date.now()): Promise<SessionRole | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length === 2) {
    const [exp, sig] = parts;
    if (!exp || !sig || Number(exp) * 1000 < now) return null;
    return timingSafeEqual(sig, await hmac(exp)) ? "staff" : null;
  }
  const [role, exp, sig] = parts;
  if ((role !== "god" && role !== "staff") || !exp || !sig || Number(exp) * 1000 < now) return null;
  const payload = signedPayload(role, exp);
  if (!payload) return null;
  return timingSafeEqual(sig, await hmac(payload)) ? role : null;
}

export async function verifySessionToken(token: string | undefined, now = Date.now()): Promise<boolean> {
  return (await getSessionRole(token, now)) != null;
}

// ---- MyCRM の画面の中(別サイトの iframe)だけで使うセッション ----
// 入口(/api/auth/mycrm/embed)は rota_session を出さず、この Cookie だけを出す。
//  ・Secure; HttpOnly; SameSite=None; Partitioned(CHIPS)。Partitioned は、MyCRM の画面の中の枠に限り、Cookie をその枠専用の入れ物へ入れる(MyCRM の別サイトでも動く。ほかの場所の同じサイトの Cookie とは混ざらない)
//  ・Domain は付けない。役割は staff 固定(Godmode は作れない)。
//  ・署名は rota_session と別の用途(signForPurpose)なので、片方の値をもう片方の Cookie に入れても通らない。
// 読む所はどこも readSession を通す(下)。rota_session と両方あれば rota_session(Godmode を含む)が先

export const EMBED_COOKIE = "rota_embed_session";
const EMBED_PURPOSE = "mycrm-embed-session";

/** 枠の中の Cookie の値: 「有効期限.署名」(役割は staff 固定なので入れない) */
export async function createEmbedSessionToken(ttlSec: number, now = Date.now()): Promise<string> {
  const exp = String(Math.floor(now / 1000) + ttlSec);
  return `${exp}.${await signForPurpose(EMBED_PURPOSE, exp)}`;
}

async function verifyEmbedSessionToken(token: string | undefined, now: number): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [exp, sig] = parts;
  if (!/^\d{1,12}$/.test(exp) || !sig || Number(exp) * 1000 < now) return false;
  return timingSafeEqual(sig, await signForPurpose(EMBED_PURPOSE, exp));
}

/** 枠の中の Cookie の属性(出す・消すで同じ属性にする。Partitioned の Cookie は、同じ属性でないと消せない) */
export function embedCookieOptions(maxAge: number) {
  return { httpOnly: true, secure: true, sameSite: "none" as const, partitioned: true, path: "/", maxAge };
}

/** 今のリクエストの管理画面のセッション。Cookie の読み出しは、ここ 1 か所(rota_session が有効ならそれ。なければ枠の中の Cookie = staff) */
export async function readSession(getCookie: (name: string) => string | undefined, now = Date.now()): Promise<{ role: SessionRole; via: "session" | "embed" } | null> {
  const role = await getSessionRole(getCookie(SESSION_COOKIE), now);
  if (role) return { role, via: "session" };
  if (await verifyEmbedSessionToken(getCookie(EMBED_COOKIE), now)) return { role: "staff", via: "embed" };
  return null;
}

async function samePassword(input: string, expected: string): Promise<boolean> {
  // 長さの違いから推測されないよう、両方をハッシュしてから比較する
  const [a, b] = await Promise.all([hmac(`pw:${input}`), hmac(`pw:${expected}`)]);
  return timingSafeEqual(a, b);
}

/** パスワードから役割を決める。GOD_PASSWORD と一致すれば Godmode、ADMIN_PASSWORD なら通常、どちらでもなければ null */
export async function roleForPassword(input: string): Promise<SessionRole | null> {
  const admin = process.env.ADMIN_PASSWORD;
  if (!admin) throw new Error("ADMIN_PASSWORD を設定してください");
  const god = process.env.GOD_PASSWORD;
  const [isGod, isAdmin] = await Promise.all([god ? samePassword(input, god) : Promise.resolve(false), samePassword(input, admin)]);
  return isGod ? "god" : isAdmin ? "staff" : null;
}

export async function checkPassword(input: string): Promise<boolean> {
  return (await roleForPassword(input)) != null;
}

// ---- 用途を分けた署名 ----
// 管理画面の中の「サーバーが出した印」(例: かんたん開設の AI の答えの証明)を、同じ鍵で作る。
// 用途の名前を署名の前に付けるので、Cookie・パスワード・お客様のトークンの署名とは取り違えられない。鍵が無い・短いときは例外
// (新しい環境変数は増やさない)

/** 用途 + 内容の署名(base64url) */
export async function signForPurpose(purpose: string, data: string): Promise<string> {
  return hmac(`purpose:${purpose}:${data}`);
}

// ---- お客様(Web 予約)のログイン ----
// Cookie: 「顧客ID.有効期限.署名」。管理者のセッションとは署名の対象を分けて、取り違えないようにする

export const MEMBER_COOKIE = "rota_member";
export const MEMBER_TTL_SEC = 60 * 60 * 24 * 90; // 90日

export async function createMemberToken(customerId: number, now = Date.now()): Promise<string> {
  const exp = String(Math.floor(now / 1000) + MEMBER_TTL_SEC);
  return `${customerId}.${exp}.${await hmac(`member:${customerId}.${exp}`)}`;
}

/** 有効なら顧客 ID */
export async function verifyMemberToken(token: string | undefined, now = Date.now()): Promise<number | null> {
  if (!token) return null;
  const [id, exp, sig] = token.split(".");
  if (!id || !exp || !sig || !/^\d+$/.test(id) || Number(exp) * 1000 < now) return null;
  return timingSafeEqual(sig, await hmac(`member:${id}.${exp}`)) ? Number(id) : null;
}
