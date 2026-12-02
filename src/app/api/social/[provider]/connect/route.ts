import { NextResponse } from "next/server";
import { apiUrl, googleApp, instagramApp } from "@/lib/social/config";
import { socialAccess } from "@/lib/social/access";
import { googleAuthorizeUrl } from "@/lib/social/google";
import { instagramAuthorizeUrl } from "@/lib/social/instagram";
import { newOAuthState } from "@/lib/social/oauth";
import { socialRedirectUri } from "@/lib/social/urls";

// 「Instagram を接続」「Google を接続」: ログイン画面(Instagram・Google)へ送り出す
export async function GET(request: Request, ctx: RouteContext<"/api/social/[provider]/connect">) {
  const { provider } = await ctx.params;
  if (provider !== "instagram" && provider !== "google") return NextResponse.redirect(new URL("/admin/settings", request.url));
  const back = (q: string) => NextResponse.redirect(new URL(`/admin/settings/${provider}?${q}`, request.url));
  if (!(await socialAccess()).manage) return back("error=forbidden");
  const redirectUri = await socialRedirectUri(provider);
  if (!redirectUri) return back("error=not_configured");
  if (provider === "instagram") {
    const app = await instagramApp();
    if (!app) return back("error=not_configured");
    const state = await newOAuthState(provider, redirectUri.startsWith("https://"));
    return NextResponse.redirect(apiUrl(instagramAuthorizeUrl(app, redirectUri, state)));
  }
  const app = await googleApp();
  if (!app) return back("error=not_configured");
  const state = await newOAuthState(provider, redirectUri.startsWith("https://"));
  return NextResponse.redirect(apiUrl(googleAuthorizeUrl(app, redirectUri, state)));
}
