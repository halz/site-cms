// オーナー1名向けのシンプルなセッション。
// Cookie には「有効期限.署名(HMAC-SHA256)」だけを入れる。proxy(Node.js runtime) とサーバー両方で使える Web Crypto を利用。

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

export async function createSessionToken(now = Date.now()): Promise<string> {
  const exp = String(Math.floor(now / 1000) + SESSION_TTL_SEC);
  return `${exp}.${await hmac(exp)}`;
}

export async function verifySessionToken(token: string | undefined, now = Date.now()): Promise<boolean> {
  if (!token) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) * 1000 < now) return false;
  return timingSafeEqual(sig, await hmac(exp));
}

export async function checkPassword(input: string): Promise<boolean> {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) throw new Error("ADMIN_PASSWORD を設定してください");
  // 長さの違いから推測されないよう、両方をハッシュしてから比較する
  const [a, b] = await Promise.all([hmac(`pw:${input}`), hmac(`pw:${expected}`)]);
  return timingSafeEqual(a, b);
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
