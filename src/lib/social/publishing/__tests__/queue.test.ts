import { rmSync } from "node:fs";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import type { SocialAccount } from "../providers";

const mocks = vi.hoisted(() => ({
  dir: "",
  publish: vi.fn<(account: SocialAccount, post: unknown) => Promise<{ id: string }>>(async () => ({ id: "remote-id" })),
  refresh: vi.fn(async (a: SocialAccount) => ({ ...a, accessToken: "new-secret", expiresAt: Date.now() + 3600000 })),
  audit: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("../providers", () => ({ publishPost: mocks.publish, refreshAccount: mocks.refresh }));
vi.mock("@/lib/data/audit", () => ({ audit: mocks.audit }));
vi.mock("@/db/client", async () => {
  const { mkdtempSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { createClient } = await import("@libsql/client");
  const { drizzle } = await import("drizzle-orm/libsql");
  const { migrate } = await import("drizzle-orm/libsql/migrator");
  const schema = await import("@/db/schema");
  mocks.dir = mkdtempSync(join(tmpdir(), "cms-publish-"));
  const db = drizzle(createClient({ url: "file:" + join(mocks.dir, "test.db") }), { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return { db };
});

import { db } from "@/db/client";
import { publishingAccounts, publishingPosts } from "@/db/schema";
import { GET } from "@/app/api/cron/publish/route";
import { approvePost, cancelPost, createDraft, deleteAccount, listAccounts, listPosts, putAccount, readAccount } from "../store";

const account: SocialAccount = { provider: "x", accountId: "12", accessToken: "first-secret", refreshToken: "refresh-secret", displayName: "test" };
const draft = { provider: account.provider, accountId: account.accountId, text: "新商品入荷！" };
const due = "2020-01-01T00:00:00Z";
const invoke = (authorization = "Bearer cron") => GET(new Request("https://example.com/api/cron/publish", { headers: { authorization } }));

beforeEach(async () => {
  vi.clearAllMocks();
  vi.stubEnv("SOCIAL_ENCRYPTION_KEY", "ab".repeat(32));
  vi.stubEnv("CRON_SECRET", "cron");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("SOCIAL_PUBLISH_ENABLED", "1");
  await db.delete(publishingPosts);
  await db.delete(publishingAccounts);
  await putAccount(account);
});
afterAll(() => {
  vi.unstubAllEnvs();
  db.$client.close();
  rmSync(mocks.dir, { recursive: true, force: true });
});

it("protects tokens at rest and in the account list; wrong keys cannot read them", async () => {
  expect(await readAccount("x", "12")).toEqual(account);
  expect(JSON.stringify(await listAccounts())).not.toContain("Token");
  expect(JSON.stringify(await db.select().from(publishingAccounts))).not.toContain("secret");
  vi.stubEnv("SOCIAL_ENCRYPTION_KEY", "ac".repeat(32));
  await expect(readAccount("x", "12")).rejects.toThrow();
});

it("rejects disconnected and unsupported drafts", async () => {
  await expect(createDraft({ ...draft, accountId: "13" })).rejects.toThrow();
  await expect(createDraft({ ...draft, imageUrl: "https://example.com/p.jpg" })).rejects.toThrow();
  await expect(createDraft({ ...draft, text: "a".repeat(281) })).rejects.toThrow();
  await putAccount({ ...account, provider: "instagram" });
  await expect(createDraft({ ...draft, provider: "instagram" })).rejects.toThrow();
  await expect(createDraft({ ...draft, provider: "instagram", imageUrl: "http://example.com/p.jpg" })).rejects.toThrow();
});

it("requires authentication, explicit enablement and a non-preview environment", async () => {
  await approvePost(await createDraft(draft), due);
  expect((await invoke("Bearer wrong")).status).toBe(401);
  vi.stubEnv("VERCEL_ENV", "preview");
  expect((await invoke()).status).toBe(403);
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("SOCIAL_PUBLISH_ENABLED", "");
  expect((await invoke()).status).toBe(403);
  expect(mocks.publish).not.toHaveBeenCalled();
});

it("skips drafts, cancelled and future jobs even when the same target reconnects", async () => {
  const id = await createDraft(draft);
  await approvePost(id, due);
  await expect(approvePost(id, due)).rejects.toThrow();
  await deleteAccount("x", "12");
  expect(await readAccount("x", "12")).toBeNull();
  await putAccount(account);
  await createDraft(draft);
  await approvePost(await createDraft(draft), "2099-01-01T00:00:00Z");
  const other = await createDraft(draft);
  await cancelPost(other);
  await expect(approvePost(other, due)).rejects.toThrow();
  await invoke();
  expect(mocks.publish).not.toHaveBeenCalled();
  expect((await listPosts()).map((p) => p.status)).toEqual(["cancelled", "scheduled", "draft", "cancelled"]);
});

it("concurrent crons claim each destination once and persist a rotated token", async () => {
  await putAccount({ ...account, expiresAt: Date.now() + 1000 });
  await putAccount({ ...account, provider: "facebook" });
  await approvePost(await createDraft(draft), due);
  await approvePost(await createDraft({ ...draft, provider: "facebook" }), due);
  await Promise.all([invoke(), invoke(), invoke()]);
  expect(mocks.refresh).toHaveBeenCalledTimes(1);
  expect((await readAccount("x", "12"))?.accessToken).toBe("new-secret");
  expect(mocks.publish.mock.calls.map(([a]) => a.provider).sort()).toEqual(["facebook", "x"]);
  expect((await listPosts()).every((p) => p.status === "published" && p.remoteId === "remote-id")).toBe(true);
  expect(JSON.stringify(mocks.audit.mock.calls)).not.toContain("secret");
});

it("never retries an ambiguous failure or an interrupted claim", async () => {
  await approvePost(await createDraft(draft), due);
  await db.update(publishingPosts).set({ status: "publishing", claimedAt: due });
  await approvePost(await createDraft(draft), due);
  mocks.publish.mockRejectedValueOnce(new Error("secret"));
  expect(await (await invoke()).json()).toEqual({ published: 0, review: 2 });
  await invoke();
  expect(mocks.publish).toHaveBeenCalledTimes(1);
  expect((await listPosts()).every((p) => p.status === "review" && !p.error?.includes("secret"))).toBe(true);
});

it("blocks unlink and parallel token use during dispatch, without losing the next job", async () => {
  for (const text of ["first", "second"]) await approvePost(await createDraft({ ...draft, text }), due);
  let blocked = false;
  mocks.publish.mockImplementationOnce(async () => {
    try {
      await deleteAccount("x", "12");
    } catch {
      blocked = true;
    }
    await invoke();
    return { id: "first-result" };
  });
  await invoke();
  expect(blocked).toBe(true);
  expect(mocks.publish).toHaveBeenCalledTimes(1);
  expect((await listPosts()).map((p) => p.status)).toEqual(["scheduled", "published"]);
  await invoke();
  expect(mocks.publish).toHaveBeenCalledTimes(2);
});
