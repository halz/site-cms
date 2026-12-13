import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const f = vi.hoisted(() => ({
  saved: undefined as string | undefined,
  finish: vi.fn(),
  put: vi.fn(),
  owner: true,
}));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => f.saved ? { value: f.saved } : undefined }) }));
vi.mock("@/lib/auth", () => ({ isGodMode: async () => f.owner }));
vi.mock("@/lib/social/access", () => ({ socialAccess: async () => ({ manage: true }) }));
vi.mock("@/lib/data/audit", () => ({ audit: vi.fn() }));
vi.mock("@/lib/social/publishing/providers", () => ({ finishOAuth: f.finish }));
vi.mock("@/lib/social/publishing/store", () => ({ putAccount: f.put }));
vi.mock("@/lib/social/publishing/web", () => ({
  callbackUri: (origin: string, provider: string) => `${origin}/api/social-publishing/${provider}/callback`,
  isPublishingProvider: (provider: string) => provider === "x",
  oauthCookie: () => "social_publish_oauth_x",
  oauthCookiePath: () => "/api/social-publishing/x/callback",
  publishingOrigin: async () => "https://cms.example.test",
  publishingPath: "/admin/marketing/publishing",
  sessionFingerprint: async () => "calling-session",
}));
import { GET } from "@/app/api/social-publishing/[provider]/callback/route";

const route = (query: string) => GET(
  new Request(`https://cms.example.test/api/social-publishing/x/callback?${query}`),
  { params: Promise.resolve({ provider: "x" }) },
);
describe("posting account callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("VERCEL_ENV", "development");
    f.owner = true;
    f.saved = JSON.stringify({ state: "abc", verifier: "pkce", session: "calling-session", origin: "https://cms.example.test" });
    f.finish.mockResolvedValue([{ provider: "x", accountId: "123", accessToken: "test-token" }]);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("rejects mismatched state and clears the cookie", async () => {
    const response = await route("state=wrong&code=code");
    expect(response.headers.get("location")).toContain("notice=state");
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(f.finish).not.toHaveBeenCalled();
  });

  it("does not exchange a code without the owner's session or in preview", async () => {
    f.owner = false;
    expect((await route("state=abc&code=code")).status).toBe(403);
    f.owner = true;
    vi.stubEnv("VERCEL_ENV", "preview");
    expect((await route("state=abc&code=code")).status).toBe(403);
    expect(f.finish).not.toHaveBeenCalled();
  });

  it("exchanges a valid code and keeps credentials out of the response", async () => {
    const response = await route("state=abc&code=code");
    expect(f.finish).toHaveBeenCalledWith("x", {
      code: "code", verifier: "pkce", redirectUri: "https://cms.example.test/api/social-publishing/x/callback",
    });
    expect(f.put).toHaveBeenCalledWith({ provider: "x", accountId: "123", accessToken: "test-token" });
    expect(response.headers.get("location")).toContain("notice=connected");
    expect(JSON.stringify([...response.headers])).not.toContain("test-token");
  });
});
