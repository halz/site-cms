import { NextResponse } from "next/server";
import { isGodMode } from "@/lib/auth";
import { socialAccess } from "@/lib/social/access";
import { isConfigured, startOAuth } from "@/lib/social/publishing/providers";
import { callbackUri, isPublishingProvider, oauthCookie, oauthCookiePath, publishingOrigin, sessionFingerprint } from "@/lib/social/publishing/web";

export async function GET(_request: Request, ctx: RouteContext<"/api/social-publishing/[provider]/connect">) {
  const { provider } = await ctx.params;
  if (!isPublishingProvider(provider)) return new Response(null, { status: 404 });
  if (process.env.VERCEL_ENV === "preview" || !(await isGodMode()) || !(await socialAccess()).manage) return new Response(null, { status: 403 });
  const [origin, session] = await Promise.all([publishingOrigin(), sessionFingerprint()]);
  if (!origin || !session || !isConfigured(provider) || !/^[a-f0-9]{64}$/i.test(process.env.SOCIAL_ENCRYPTION_KEY ?? "")) {
    return new Response("公開連携の環境設定を確認してください", { status: 503 });
  }
  const { url, state, verifier } = await startOAuth(provider, callbackUri(origin, provider));
  const result = NextResponse.redirect(url);
  result.headers.set("Cache-Control", "no-store");
  result.cookies.set(oauthCookie(provider), JSON.stringify({ state, verifier, session, origin }), {
    httpOnly: true, secure: origin.startsWith("https:"), sameSite: "lax", path: oauthCookiePath(provider), maxAge: 600,
  });
  return result;
}
