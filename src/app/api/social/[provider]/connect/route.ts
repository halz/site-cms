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
  const back = (q: string) => NextResponse.redirect(new URL(`/settings/social?${q}`, request.url));
  if (provider !== "instagram" && provider !== "google") return back("error=unknown");
  if (!(await socialAccess()).manage) return back("error=forbidden");
  const app = provider === "instagram" ? instagramApp() : googleApp();
  const redirectUri = await socialRedirectUri(provider);
  if (!app || !redirectUri) return back(`error=not_configured&provider=${provider}`);
  const state = await newOAuthState(provider, redirectUri.startsWith("https://"));
  const url = provider === "instagram" ? instagramAuthorizeUrl(app, redirectUri, state) : googleAuthorizeUrl(app, redirectUri, state);
  return NextResponse.redirect(apiUrl(url));
}
