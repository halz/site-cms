"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { audit } from "@/lib/data/audit";
import { LOCK_MS, lockRemaining, MAX_FAILURES, recordFailure, recordSuccess } from "@/lib/domain/login-guard";
import { getLoginGuard, saveLoginGuard } from "@/lib/settings";
import { createSessionToken, EMBED_COOKIE, embedCookieOptions, roleForPassword, SESSION_COOKIE, SESSION_TTL_SEC } from "@/lib/session";

export async function login(_: string | null, formData: FormData): Promise<string | null> {
  // 設定漏れ(プレビュー環境など)はエラー画面ではなく、原因が分かる文言で返す
  const missing = ["ADMIN_PASSWORD", "SESSION_SECRET"].filter((k) => !process.env[k]);
  if (missing.length) return `サーバーの設定が未完了です(${missing.join("・")})。Vercel の Environment Variables を確認してください`;

  const now = Date.now();
  const guard = await getLoginGuard();
  const remaining = lockRemaining(guard, now);
  if (remaining) {
    await audit("login.blocked", { actor: "system", targetType: "session", details: { failures: guard.failures }, withRequest: true });
    return `ログインを続けて失敗したため一時的にロックしています。約${Math.ceil(remaining / 60000)}分後にお試しください`;
  }

  const password = String(formData.get("password") ?? "");
  const role = await roleForPassword(password);
  if (!role) {
    const next = recordFailure(guard, now);
    await saveLoginGuard(next);
    const locked = Boolean(lockRemaining(next, now));
    await audit(locked ? "login.locked" : "login.failure", { actor: "system", targetType: "session", details: { failures: next.failures }, withRequest: true });
    await new Promise((r) => setTimeout(r, 1000)); // 総当たりを遅くする
    return lockRemaining(next, now)
      ? `パスワードを${MAX_FAILURES}回間違えたため、${LOCK_MS / 60000}分間ロックしました`
      : "パスワードが違います";
  }
  if (guard.failures || guard.lockedUntil) await saveLoginGuard(recordSuccess());
  await audit("login.success", { actor: role === "god" ? "owner" : "staff", targetType: "session", details: { role: role === "god" ? "Godmode" : "通常" }, withRequest: true });

  const store = await cookies();
  // GOD_PASSWORD なら Godmode(オーナー専用の全権限)、共通パスワードなら通常
  store.set(SESSION_COOKIE, await createSessionToken(role), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SEC,
  });
  const next = String(formData.get("next") ?? "/admin");
  // オープンリダイレクト防止: サイト内パスのみ
  redirect(next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin");
}

export async function logout() {
  await audit("logout", { targetType: "session", withRequest: true });
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.set(EMBED_COOKIE, "", embedCookieOptions(0)); // 枠の中の Cookie も、同じ属性で消す(MyCRM の画面の中からは、ログアウトの口は隠している。ここは直接開いたときのため)
  redirect("/admin/login");
}
