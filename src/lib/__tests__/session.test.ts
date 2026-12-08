import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createSessionToken, getSessionRole, roleForPassword, verifySessionToken } from "../session";

const env = { ...process.env };

describe("管理画面のセッション(通常 / Godmode)", () => {
  beforeEach(() => {
    process.env.SESSION_SECRET = "test-secret-0123456789";
    process.env.ADMIN_PASSWORD = "staff-pass";
    process.env.GOD_PASSWORD = "god-pass";
  });
  afterEach(() => {
    process.env = { ...env };
  });

  it("パスワードで役割が決まる", async () => {
    expect(await roleForPassword("god-pass")).toBe("god");
    expect(await roleForPassword("staff-pass")).toBe("staff");
    expect(await roleForPassword("wrong")).toBeNull();
    delete process.env.GOD_PASSWORD;
    expect(await roleForPassword("god-pass")).toBeNull();
    expect(await roleForPassword("staff-pass")).toBe("staff");
  });

  it("Cookie の役割を検証する", async () => {
    const god = await createSessionToken("god");
    const staff = await createSessionToken("staff");
    expect(await getSessionRole(god)).toBe("god");
    expect(await getSessionRole(staff)).toBe("staff");
    expect(await verifySessionToken(god)).toBe(true);
    // 役割の書き換えは署名が合わない
    expect(await getSessionRole(staff.replace(/^staff\./, "god."))).toBeNull();
    expect(await getSessionRole(god.replace(/^god\./, "staff."))).toBeNull();
    expect(await getSessionRole("god.9999999999.abc")).toBeNull();
    expect(await getSessionRole(undefined)).toBeNull();
  });

  it("期限切れは無効", async () => {
    const t = await createSessionToken("god", Date.now() - 60 * 60 * 24 * 31 * 1000);
    expect(await getSessionRole(t)).toBeNull();
  });

  it("GOD_PASSWORD を変える・消すと Godmode のセッションは無効、通常はそのまま", async () => {
    const god = await createSessionToken("god");
    const staff = await createSessionToken("staff");
    process.env.GOD_PASSWORD = "new-god-pass";
    expect(await getSessionRole(god)).toBeNull();
    expect(await getSessionRole(staff)).toBe("staff");
    delete process.env.GOD_PASSWORD;
    expect(await getSessionRole(god)).toBeNull();
    await expect(createSessionToken("god")).rejects.toThrow();
  });

  it("以前の形式(有効期限.署名)は通常として扱う", async () => {
    const exp = String(Math.floor(Date.now() / 1000) + 3600);
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(process.env.SESSION_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = Buffer.from(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(exp))).toString("base64url");
    expect(await getSessionRole(`${exp}.${sig}`)).toBe("staff");
    // 署名の先頭の 1 文字を別の文字に変える(元が "x" のときも必ず変わるように。固定の "x" だと 1/64 の確率で同じ署名になり、たまに落ちていた)
    expect(await getSessionRole(`${exp}.${sig[0] === "x" ? "y" : "x"}${sig.slice(1)}`)).toBeNull();
  });
});
