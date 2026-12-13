import { createHash } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { finishOAuth, isConfigured, publishPost, refreshAccount, startOAuth, type SocialAccount } from "../providers";

vi.mock("server-only", () => ({}));
vi.mock("../../config", () => ({ metaGraphVersion: () => "v27.0", apiUrl: (url: string) => url }));

const mock = vi.fn<typeof fetch>();
const redirectUri = "https://cms.example/callback";
const callback = { code: "grant", redirectUri, verifier: "test-pkce" };
const imageUrl = "https://cdn.example/sample.jpg";
const ig: SocialAccount = { provider: "instagram", accountId: "123", displayName: "shop", accessToken: "private" };
const answers = (...values: unknown[]) => values.forEach(value => mock.mockResolvedValueOnce(Response.json(value)));
const url = (index: number) => new URL(String(mock.mock.calls[index][0]));
const body = (index: number) => mock.mock.calls[index][1]?.body as URLSearchParams;
const auth = (index: number) => new Headers(mock.mock.calls[index][1]?.headers).get("Authorization");

beforeEach(() => {
  mock.mockReset();
  vi.stubGlobal("fetch", mock);
  for (const key of ["X_CLIENT", "INSTAGRAM_APP", "FACEBOOK_APP"]) {
    vi.stubEnv(key + "_ID", "app");
    vi.stubEnv(key + "_SECRET", "mock-secret");
  }
  vi.stubEnv("INSTAGRAM_CONFIG_ID", "");
  vi.stubEnv("FACEBOOK_CONFIG_ID", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("X: PKCE S256、ユーザー認可・更新・投稿はすべて同じアカウント", async () => {
  const start = startOAuth("x", redirectUri);
  const params = new URL(start.url).searchParams;
  expect(params.get("code_challenge")).toBe(createHash("sha256").update(start.verifier).digest("base64url"));
  expect(params.get("state")).toBe(start.state);
  expect(params.get("scope")).toContain("tweet.write");
  expect(params.get("scope")).toContain("offline.access");
  expect(start.url).not.toContain("mock-secret");
  expect(startOAuth("x", redirectUri).state).not.toBe(start.state);
  answers({ access_token: "first", expires_in: 7200, refresh_token: "refresh" }, { data: { id: "11", username: "user" } },
    { access_token: "renewed", expires_in: 7200, refresh_token: "rotated" }, { data: { id: "55" } });
  const [account] = await finishOAuth("x", { ...callback, verifier: start.verifier });
  expect(url(0).href).toBe("https://api.x.com/2/oauth2/token");
  expect(body(0).get("code_verifier")).toBe(start.verifier);
  expect(auth(0)).toMatch(/^Basic /);
  expect(auth(1)).toBe("Bearer first");
  const next = await refreshAccount(account);
  expect(body(2).get("refresh_token")).toBe("refresh");
  expect(next.refreshToken).toBe("rotated");
  expect(await publishPost(next, { text: "お知らせ" })).toEqual({ id: "55" });
  expect(url(3).href).toBe("https://api.x.com/2/tweets");
  expect(auth(3)).toBe("Bearer renewed");
  expect(JSON.parse(String(body(3)))).toEqual({ text: "お知らせ" });
});

it("Facebook: 管理ページを列挙し、投稿には選択したページのトークンだけを使う", async () => {
  expect(new URL(startOAuth("facebook", redirectUri).url).searchParams.get("scope")).toContain("pages_manage_posts");
  const item = { id: "7", name: "A", tasks: ["CREATE_CONTENT"], access_token: "page1" };
  answers({ access_token: "short" }, { access_token: "long" },
    { data: [item, { ...item, tasks: ["ANALYZE"] }], paging: { next: "https://other.example", cursors: { after: "opaque" } } },
    { data: [{ ...item, id: "8", name: "B", access_token: "page2" }] }, { id: "8_9" }, { id: "10", post_id: "8_11" });
  const accounts = await finishOAuth("facebook", callback);
  expect(accounts.map(a => a.displayName)).toEqual(["A", "B"]);
  expect(url(1).searchParams.get("fb_exchange_token")).toBe("short");
  expect(auth(2)).toBe("Bearer long");
  expect(url(3).host).toBe("graph.facebook.com");
  expect(url(3).searchParams.get("after")).toBe("opaque");
  expect(await publishPost(accounts[1], { text: "Hello" })).toEqual({ id: "8_9" });
  expect(url(4).pathname).toBe("/v27.0/8/feed");
  expect(auth(4)).toBe("Bearer page2");
  expect(body(4).get("message")).toBe("Hello");
  expect(await publishPost(accounts[1], { text: "Photo", imageUrl })).toEqual({ id: "8_11" });
  expect(url(5).pathname).toBe("/v27.0/8/photos");
  expect(Object.fromEntries(body(5))).toEqual({ url: imageUrl, caption: "Photo" });
});

it("Instagram ログイン: 長期トークン取得・更新とコンテナ確認後の公開", async () => {
  expect(startOAuth("instagram", redirectUri).url).toContain("instagram_business_content_publish");
  answers({ data: [{ access_token: "short" }] }, { access_token: "long", expires_in: 5184000 },
    { user_id: "123", username: "shop" }, { access_token: "fresh", expires_in: 5184000 }, { id: "2" }, { status_code: "FINISHED" }, { id: "3" });
  const [account] = await finishOAuth("instagram", callback);
  expect(url(1).searchParams.get("access_token")).toBe("short");
  const next = await refreshAccount(account);
  expect(url(3).searchParams.get("grant_type")).toBe("ig_refresh_token");
  expect(await publishPost(next, { text: "Caption", imageUrl })).toEqual({ id: "3" });
  expect(url(4).href).toBe("https://graph.instagram.com/v27.0/123/media");
  expect(auth(4)).toBe("Bearer fresh");
  expect(body(4).get("image_url")).toBe(imageUrl);
  expect(url(5).pathname).toBe("/v27.0/2");
  expect(url(6).pathname).toBe("/v27.0/123/media_publish");
  expect(body(6).get("creation_id")).toBe("2");
});

it("統合ログイン: システムユーザーではなく共有された Instagram ID を使う", async () => {
  vi.stubEnv("INSTAGRAM_CONFIG_ID", "config");
  expect(startOAuth("instagram", redirectUri).url).toContain("config_id=config");
  answers({ access_token: "suat" }, { client_business_id: "12" }, { data: [{ id: "44", username: "brand" }] },
    { id: "45" }, { status_code: "ERROR" });
  const [account] = await finishOAuth("instagram", callback);
  expect(account).toMatchObject({ unified: true, clientBusinessId: "12", accountId: "44" });
  await expect(publishPost(account, { text: "A", imageUrl })).rejects.toThrow("画像の処理");
  expect(url(3).hostname).toBe("graph.facebook.com");
  expect(url(3).pathname).toBe("/v27.0/44/media");
  expect(mock).toHaveBeenCalledTimes(5);
});

it("設定不足・投稿に使えない画像は外部通信前に拒否する", async () => {
  vi.stubEnv("X_CLIENT_SECRET", "");
  expect(isConfigured("x")).toBe(false);
  expect(() => startOAuth("x", redirectUri)).toThrow();
  await expect(publishPost(ig, { text: "no image" })).rejects.toThrow();
  await expect(publishPost(ig, { text: "url", imageUrl: "http://internal" })).rejects.toThrow();
  await expect(publishPost({ ...ig, provider: "x" }, { text: "image", imageUrl })).rejects.toThrow();
  expect(mock).not.toHaveBeenCalled();
});

it("通信エラー時はトークンを漏らさず再送しない", async () => {
  mock.mockResolvedValueOnce(Response.json({ error: { code: "private", message: "private" } }, { status: 400 }));
  await expect(publishPost({ ...ig, provider: "x" }, { text: "A" })).rejects.not.toThrow(/private/);
  expect(mock).toHaveBeenCalledTimes(1);
});
