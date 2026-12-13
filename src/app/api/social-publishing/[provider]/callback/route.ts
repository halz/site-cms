import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { isGodMode } from "@/lib/auth";
import { safeEqual } from "@/lib/safe-equal";
import { audit } from "@/lib/data/audit";
import { socialAccess } from "@/lib/social/access";
import { finishOAuth } from "@/lib/social/publishing/providers";
import { putAccount } from "@/lib/social/publishing/store";
import { callbackUri, isPublishingProvider, oauthCookie, oauthCookiePath, publishingOrigin, publishingPath, sessionFingerprint } from "@/lib/social/publishing/web";

export async function GET(request: Request, ctx: RouteContext<"/api/social-publishing/[provider]/callback">) {
  const { provider } = await ctx.params;
  if (!isPublishingProvider(provider)) return new Response(null, { status: 404 });
  if (process.env.VERCEL_ENV === "preview" || !(await isGodMode()) || !(await socialAccess()).manage) return new Response(null, { status: 403 });
  const [origin, session, jar] = await Promise.all([publishingOrigin(), sessionFingerprint(), cookies()]);
  if (!origin || !session) return new Response(null, { status: 403 });
  const params = new URL(request.url).searchParams;
  const previous = jar.get(oauthCookie(provider))?.value;
  const back = (notice: string) => {
    const response = NextResponse.redirect(new URL(`${publishingPath}?notice=${notice}`, origin));
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.cookies.set(oauthCookie(provider), "", { httpOnly: true, sameSite: "lax", secure: origin.startsWith("https:"), path: oauthCookiePath(provider), maxAge: 0 });
    return response;
  };
  try {
    const saved = JSON.parse(previous ?? "null") as { state?: unknown; verifier?: unknown; session?: unknown; origin?: unknown } | null;
    const state = params.get("state");
    const code = params.get("code");
    if (!saved || saved.origin !== origin || saved.session !== session ||
        typeof saved.state !== "string" || !state || !safeEqual(saved.state, state)) return back("state");
    if (!code) return back("denied");
    const accounts = await finishOAuth(provider, {
      code, redirectUri: callbackUri(origin, provider), verifier: typeof saved.verifier === "string" ? saved.verifier : "",
    });
    if (!accounts.length || accounts.some((a) => a.provider !== provider)) return back("connection_failed");
    for (const account of accounts) await putAccount(account);
    await audit("social.publish.connect", { targetType: "system", details: { provider, count: accounts.length } });
    return back("connected");
  } catch {
    // Provider payloads may include secrets. Never put them in redirects or logs.
    return back("connection_failed");
  }
}
