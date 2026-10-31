import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { customers } from "@/db/schema";
import { PLACEHOLDER_MEMBER_NAME } from "./member";

// LINE ログイン(OAuth 2.1 / OpenID Connect)。scope は profile openid のみ(メールは取らない)
// https://developers.line.biz/ja/docs/line-login/integrate-line-login/

export const LINE_STATE_COOKIE = "rota_line_state";

export function authorizeUrl(p: { channelId: string; redirectUri: string; state: string; nonce: string }): string {
  const q = new URLSearchParams({
    response_type: "code",
    client_id: p.channelId,
    redirect_uri: p.redirectUri,
    state: p.state,
    nonce: p.nonce,
    scope: "profile openid",
    bot_prompt: "normal", // チャネルに公式アカウントをリンクしていれば、友だち追加の案内を出す
  });
  return `https://access.line.me/oauth2/v2.1/authorize?${q}`;
}

export type LineIdentity = { sub: string; name?: string; picture?: string };

/** 認可コード → ID トークン → 検証済みのユーザー情報 */
export async function exchangeCode(p: {
  code: string;
  redirectUri: string;
  channelId: string;
  channelSecret: string;
  nonce: string;
}): Promise<LineIdentity | null> {
  const tokenRes = await fetch("https://api.line.me/oauth2/v2.1/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: p.code,
      redirect_uri: p.redirectUri,
      client_id: p.channelId,
      client_secret: p.channelSecret,
    }),
    cache: "no-store",
  });
  if (!tokenRes.ok) return null;
  const { id_token } = (await tokenRes.json()) as { id_token?: string };
  if (!id_token) return null;
  return verifyIdToken(id_token, p.channelId, p.nonce);
}

/**
 * ID トークンを LINE の verify エンドポイントで検証して、ユーザー情報を返す(署名・有効期限・aud・nonce の検証は LINE に任せる)。
 * LIFF の liff.getIDToken() も同じチャネルの ID トークンなので、ここで検証できる
 */
export async function verifyIdToken(idToken: string, channelId: string, nonce?: string): Promise<LineIdentity | null> {
  try {
    const verifyRes = await fetch("https://api.line.me/oauth2/v2.1/verify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ id_token: idToken, client_id: channelId, ...(nonce ? { nonce } : {}) }),
      cache: "no-store",
    });
    if (!verifyRes.ok) return null;
    const claims = (await verifyRes.json()) as { sub?: string; name?: string; picture?: string };
    return claims.sub ? { sub: claims.sub, name: claims.name, picture: claims.picture } : null;
  } catch {
    // LINE に接続できない(ネットワーク断など)ときも、ログイン失敗として扱う
    return null;
  }
}

/**
 * LINE のユーザーに対応する顧客を返す。初めての人は顧客リストに自動で登録する。
 * 名前は LINE の表示名で仮登録し、予約時にお客様が本名・電話番号を入れる
 */
export async function upsertLineCustomer(id: LineIdentity): Promise<number> {
  const existing = await db.query.customers.findFirst({ where: eq(customers.lineUserId, id.sub) });
  if (existing) {
    await db
      .update(customers)
      .set({ lineName: id.name ?? existing.lineName, linePictureUrl: id.picture ?? existing.linePictureUrl })
      .where(eq(customers.id, existing.id));
    return existing.id;
  }
  const [created] = await db
    .insert(customers)
    .values({
      name: id.name?.trim() || PLACEHOLDER_MEMBER_NAME,
      lineUserId: id.sub,
      lineName: id.name ?? null,
      linePictureUrl: id.picture ?? null,
      source: "Web予約(LINE)",
    })
    .onConflictDoNothing({ target: customers.lineUserId })
    .returning({ id: customers.id });
  if (created) return created.id;
  // 同時にログインして先に作られた場合
  const winner = await db.query.customers.findFirst({ where: eq(customers.lineUserId, id.sub) });
  return winner!.id;
}
