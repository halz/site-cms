import "server-only";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db/client";
import { customers } from "@/db/schema";
import { createMemberToken, MEMBER_COOKIE, MEMBER_TTL_SEC, verifyMemberToken } from "./session";

/** LINE の表示名が取れなかった時の仮の名前 */
export const PLACEHOLDER_MEMBER_NAME = "LINE のお客様";

/** ログイン中のお客様(Web 予約)。未ログインなら null */
export async function getMember() {
  const store = await cookies();
  const id = await verifyMemberToken(store.get(MEMBER_COOKIE)?.value);
  if (!id) return null;
  return (await db.query.customers.findFirst({ where: eq(customers.id, id) })) ?? null;
}
export type Member = NonNullable<Awaited<ReturnType<typeof getMember>>>;

export async function setMemberCookie(customerId: number) {
  const store = await cookies();
  store.set(MEMBER_COOKIE, await createMemberToken(customerId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MEMBER_TTL_SEC,
  });
}

export async function clearMemberCookie() {
  const store = await cookies();
  store.delete(MEMBER_COOKIE);
}

/** ログイン後に戻る先: 予約ページ内のパスだけ(オープンリダイレクト防止) */
export function safeBookPath(next: string | null | undefined): string {
  return next && (next === "/book" || next.startsWith("/book/") || next.startsWith("/book?")) && !next.includes("//") ? next : "/book";
}
