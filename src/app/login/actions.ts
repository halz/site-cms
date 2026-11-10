"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LOCK_MS, lockRemaining, MAX_FAILURES, recordFailure, recordSuccess } from "@/lib/domain/login-guard";
import { getLoginGuard, saveLoginGuard } from "@/lib/settings";
import { createSessionToken, roleForPassword, SESSION_COOKIE, SESSION_TTL_SEC } from "@/lib/session";

export async function login(_: string | null, formData: FormData): Promise<string | null> {
  // 設定漏れ(プレビュー環境など)はエラー画面ではなく、原因が分かる文言で返す
  const missing = ["ADMIN_PASSWORD", "SESSION_SECRET"].filter((k) => !process.env[k]);
  if (missing.length) return `サーバーの設定が未完了です(${missing.join("・")})。Vercel の Environment Variables を確認してください`;

  const now = Date.now();
  const guard = await getLoginGuard();
  const remaining = lockRemaining(guard, now);
  if (remaining) {
    return `ログインを続けて失敗したため一時的にロックしています。約${Math.ceil(remaining / 60000)}分後にお試しください`;
  }

  const password = String(formData.get("password") ?? "");
  const role = await roleForPassword(password);
  if (!role) {
    const next = recordFailure(guard, now);
    await saveLoginGuard(next);
    await new Promise((r) => setTimeout(r, 1000)); // 総当たりを遅くする
    return lockRemaining(next, now)
      ? `パスワードを${MAX_FAILURES}回間違えたため、${LOCK_MS / 60000}分間ロックしました`
      : "パスワードが違います";
  }
  if (guard.failures || guard.lockedUntil) await saveLoginGuard(recordSuccess());

  const store = await cookies();
  // GOD_PASSWORD なら Godmode(オーナー専用の全権限)、共通パスワードなら通常
  store.set(SESSION_COOKIE, await createSessionToken(role), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SEC,
  });
  const next = String(formData.get("next") ?? "/");
  // オープンリダイレクト防止: サイト内パスのみ
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export async function logout() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect("/login");
}
