import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@/lib/session";
import { currentAdminOrigin } from "@/lp/public";
import type { Provider } from "./providers";

export const publishingPath = "/admin/marketing/publishing";
export const providerNames = { instagram: "Instagram", facebook: "Facebookページ", x: "X" } as const;
export function isPublishingProvider(value: string): value is Provider {
  return Object.hasOwn(providerNames, value);
}

export async function publishingOrigin() {
  const origin = await currentAdminOrigin();
  if (!origin) return null;
  try {
    const url = new URL(origin);
    if (url.origin !== origin || (url.protocol !== "https:" && !(url.protocol === "http:" && url.hostname === "localhost" && process.env.NODE_ENV !== "production"))) return null;
    // Optional explicit production origin prevents a Preview or alternate domain from initiating OAuth.
    if (process.env.SOCIAL_PUBLISH_ORIGIN && url.origin !== process.env.SOCIAL_PUBLISH_ORIGIN) return null;
    return url.origin;
  } catch {
    return null;
  }
}
export const oauthCookie = (provider: Provider) => `social_publish_oauth_${provider}`;
export const oauthCookiePath = (provider: Provider) => `/api/social-publishing/${provider}/callback`;
export const callbackUri = (origin: string, provider: Provider) => origin + oauthCookiePath(provider);
export async function sessionFingerprint() {
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  return value ? createHash("sha256").update(value).digest("base64url") : null;
}
