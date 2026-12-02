import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { audit } from "@/lib/data/audit";
import { LP_CACHE_TAG } from "@/lp/server/store";
import { socialAccess } from "@/lib/social/access";
import { connectGoogle, syncGoogleReviews } from "@/lib/social/google";
import { SocialApiError } from "@/lib/social/http";
import { connectInstagram, syncInstagram } from "@/lib/social/instagram";
import { checkOAuthState } from "@/lib/social/oauth";
import { SOCIAL_FLASH_COOKIE, socialRedirectUri } from "@/lib/social/urls";

// Instagram・Google のログインから戻ってくる場所。許可のコードをトークンに換えて、接続を保存する
export async function GET(request: Request, ctx: RouteContext<"/api/social/[provider]/callback">) {
  const { provider } = await ctx.params;
  const url = new URL(request.url);
  if (provider !== "instagram" && provider !== "google") return NextResponse.redirect(new URL("/settings", request.url));
  const back = (q: Record<string, string>) => NextResponse.redirect(new URL(`/settings/${provider}?${new URLSearchParams(q)}`, request.url));
  if (!(await socialAccess()).manage) return back({ error: "forbidden" });
  if (!(await checkOAuthState(provider, url.searchParams.get("state")))) return back({ error: "state" });
  // ログイン画面で「キャンセル」「許可しない」を選んだとき
  const code = url.searchParams.get("code");
  if (!code) return back({ error: "denied" });
  const redirectUri = await socialRedirectUri(provider);
  if (!redirectUri) return back({ error: "not_configured" });
  try {
    if (provider === "instagram") {
      const { username } = await connectInstagram(code, redirectUri);
      await audit("social.connect", { targetType: "system", details: { provider, account: username } });
      await syncInstagram({ force: true });
    } else {
      const { locations } = await connectGoogle(code, redirectUri);
      await audit("social.connect", { targetType: "system", details: { provider, locations } });
      if (locations === 1) await syncGoogleReviews({ force: true });
    }
    revalidateTag(LP_CACHE_TAG, "max");
    return back({ connected: "1" });
  } catch (e) {
    const message = e instanceof SocialApiError ? e.message : "接続に失敗しました。もう一度お試しください";
    if (!(e instanceof SocialApiError)) console.error("[social] connect failed", provider, e instanceof Error ? e.message : e);
    // 理由は URL に載せず、短い間だけ Cookie で設定画面に渡す(URL で任意の文を表示させられないように)
    const res = back({ error: "failed" });
    res.cookies.set(SOCIAL_FLASH_COOKIE, encodeURIComponent(message), { path: `/settings/${provider}`, maxAge: 60, httpOnly: true, sameSite: "lax" });
    return res;
  }
}
