// S3b: MyCRM の画面の中(フレーム)に、この管理画面を表示する。本物の Chromium で確かめる。外へは通信しない。
//  ・「偽の MyCRM」を、このテストの中で手元に立てる(https://crm.shop.test:ポート)。この管理画面は、同じ親の名前(https://site.shop.test:ポート)で開く。
//    ログインの印(Cookie)は SameSite=Lax なので、フレームの中で効くのは「同じサイト(同じ親の名前)」のときだけ。
//  ・製品のコードは本番ビルドのまま、手元の宛先・http を一切許さない。だから MyCRM も管理画面も https の名前(.test は予約された実在しない名前)で開く。
//    ブラウザの通信は tests/browser/test-hosts.ts が手元の同じ番号のポートへ渡し、サーバーから偽の MyCRM への通信は、
//    テスト用サーバーの起動のときだけ読み込む tests/browser/net-preload.cjs が手元へ渡す(どちらも製品のコード・ビルドには入っていない)
//  ・確かめること: スイッチがオフの間は入口が 404・フレームはブラウザが止める / オンにすると、つないだ MyCRM の画面の中だけで、パスワードなしで管理画面が開く /
//    通常(スタッフ)の権限(設定の MyCRM 連携は開けない) / ページを開いて 1 つ保存できる / 同じ印は 2 度使えない / 別の出どころの Origin は断る /
//    別の出どころのフレームは、オンでも止まる / オフに戻すとまた止まる / 印・キーの全文が、画面・監査ログに残らない /
//    管理画面の URL を覚えていなくても、スイッチをオンにするだけで MyCRM へ届く(公開ページが無くても開ける)
// 触るもの: 設定の行 mycrm・mycrm_key・mycrm_import・permissions・lp(始める前に控えて、終わりに戻す)・このテストが作ったページ(id で消す)・このテストの監査ログ(id より後の分だけ)
import { randomBytes } from "node:crypto";
import { createServer, request as httpRequest, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { normalizeLpDoc } from "@/lp/core/doc";
import { expect, openDb, test } from "./fixtures";
import { type SavedSetting, readSetting, restoreSteps, takeBaseline, writeSetting } from "./settings-baseline";
import { deletePages, dropAuditRows, insertPage, maxAuditId } from "./sns-util";
import { runAll } from "./teardown";
import { bridgeTestHosts, testOrigin } from "./test-hosts";

const RUN = Date.now().toString(36);
const SLUG = `embed-${RUN}`;
const KEY = `mycrm_${RUN}${"e".repeat(24)}`; // 架空のキー
const KEYS = ["mycrm", "mycrm_key", "mycrm_import", "permissions", "lp"] as const;
const AUDITS = ["settings.mycrm", "settings.mycrm_disconnect", "settings.mycrm_embed", "login.mycrm_embed", "login.mycrm_embed_failed"] as const;
const PORT = new URL(process.env.BROWSER_TEST_BASE ?? "http://localhost:3170").port || "3170";
const CMS = testOrigin("site", PORT); // フレームに入れる側(同じ親の名前。https)
const ENTRY = `${CMS}/api/auth/mycrm/embed`; // 偽の MyCRM のフォームが POST する先(ブラウザが通る道)
const DIRECT_ENTRY = `http://localhost:${PORT}/api/auth/mycrm/embed`; // 同じ入口を、ブラウザを通さずに直接叩く道(Origin は自分で付ける)

const fake = {
  server: null as Server | null,
  port: 0,
  tokens: new Set<string>(),
  verified: 0,
  rejected: 0,
  lastTokens: [] as string[], // 渡した印の全文(最後に、画面・監査ログに残っていないか確かめるためだけに持つ)
  statuses: [] as Record<string, unknown>[], // 状態の通知(PUT)で受け取った内容
};
const crm = () => testOrigin("crm", fake.port);
const other = () => testOrigin("other", fake.port);
const mint = () => {
  const t = randomBytes(32).toString("base64url");
  fake.tokens.add(t);
  fake.lastTokens.push(t);
  return t;
};

const payload = () => ({
  version: 1,
  generatedAt: "2026-01-01T00:00:00.000Z",
  shop: { name: "ignored" },
  menus: [{ id: 1, name: `メニュー-${RUN}`, category: "cut", price: 5000, durationMin: 60, description: null }],
  staff: [],
  promotions: [],
  booking: { enabled: false, url: null },
});

function handle(req: IncomingMessage, host: string, raw: string): { status: number; type: string; body: string } {
  const json = (status: number, v: unknown) => ({ status, type: "application/json", body: JSON.stringify(v) });
  const url = new URL(req.url ?? "/", "http://x");
  const auth = req.headers.authorization === `Bearer ${KEY}`;
  if (url.pathname === "/api/integration/v1/site-data" && req.method === "GET") return auth ? json(200, payload()) : json(401, { error: "unauthorized" });
  if (url.pathname === "/api/integration/v1/site-status") {
    if (!(auth && req.method === "PUT")) return json(405, {});
    try {
      fake.statuses.push(JSON.parse(raw) as Record<string, unknown>);
    } catch {
      /* 読めない内容は記録しない */
    }
    return json(200, { ok: true });
  }
  if (url.pathname === "/api/integration/v1/embed-token" && req.method === "POST") {
    if (!auth) return json(401, { error: "unauthorized" });
    let token = "";
    try {
      token = String((JSON.parse(raw) as { token?: unknown }).token ?? "");
    } catch {
      /* 読めない内容は、空の印として断る */
    }
    if (fake.tokens.delete(token)) {
      fake.verified += 1;
      return json(200, { ok: true });
    }
    fake.rejected += 1;
    return json(403, { ok: false });
  }
  // フレームを持つ(MyCRM の「サイト連携」に当たる)ページ: 印を作り、隠しフォームで入口へ POST する
  if (url.pathname === "/frame") {
    // to・theme(S3c): ?to=lp&theme=dark のように付けたものだけ、フォームに入れる。付けなければ、to・theme の無い古い形のフォーム
    const extra = ["to", "theme"].flatMap((k) => (url.searchParams.has(k) ? [`<input type="hidden" name="${k}" value="${url.searchParams.get(k)}">`] : [])).join("");
    const form = `<form method="POST" action="${ENTRY}" target="f"><input type="hidden" name="token" value="${mint()}">${extra}</form><script>document.forms[0].submit()</script>`;
    return { status: 200, type: "text/html", body: `<!doctype html><title>fake crm</title><iframe name="f" style="width:1100px;height:800px"></iframe>${form}` };
  }
  // 印なしで、管理画面(ログインの画面)を、そのままフレームに入れてみるページ(別の出どころからの埋め込みを確かめる)
  if (url.pathname === "/plain") {
    const src = url.searchParams.get("src") ?? "";
    return { status: 200, type: "text/html", body: `<!doctype html><title>${host}</title><iframe name="f" src="${src}" style="width:900px;height:600px"></iframe>` };
  }
  return json(404, {});
}

async function startFake() {
  fake.server = createServer((req, res) => {
    let raw = "";
    req.setEncoding("utf8");
    req.on("data", (c: string) => (raw += c));
    req.on("end", () => {
      const r = handle(req, String(req.headers.host ?? ""), raw);
      res.writeHead(r.status, { "content-type": r.type });
      res.end(r.body);
    });
  });
  await new Promise<void>((ok) => fake.server!.listen(0, ok)); // 両方の向き(IPv4・IPv6)で待つ
  fake.port = (fake.server!.address() as AddressInfo).port;
}
async function stopFake() {
  const s = fake.server;
  fake.server = null;
  if (!s) return;
  s.closeAllConnections();
  await new Promise<void>((ok) => s.close(() => ok()));
}

let baseline: Record<(typeof KEYS)[number], SavedSetting> | null = null;
let auditFloor: number | null = null;
const created: number[] = [];
let pageId = 0;

test.describe.configure({ mode: "serial" });
test.beforeEach(async ({ context }) => {
  await bridgeTestHosts(context);
});

test.beforeAll(async () => {
  baseline = await takeBaseline(KEYS);
  auditFloor = await maxAuditId();
  await startFake();
  await writeSetting("permissions", { staffCanEditLp: true, staffCanPublishLp: false });
  const doc = normalizeLpDoc({ meta: { title: "", description: "" }, sections: [{ id: "h1", type: "hero", props: { title: "埋め込みの確認" } }] });
  pageId = await insertPage(created, SLUG, `s3b ${RUN}`, doc);
});

test.afterAll(async () => {
  await runAll([
    ["偽の MyCRM を止める", stopFake],
    ["作ったページを消す", () => deletePages(created)],
    ...AUDITS.map((a): [string, () => Promise<void>] => [`監査ログ ${a}(このテストの分)を消す`, () => dropAuditRows(auditFloor, a)]),
    ...restoreSteps(KEYS, () => baseline),
  ]);
});

/** 管理画面の frame-ancestors は、proxy が数秒(EMBED_STATE_TTL_MS = 5 秒)だけ覚える。スイッチを切り替えたあとは、その分を待つ */
const settle = (page: import("@playwright/test").Page) => page.waitForTimeout(5500);
const open = (page: import("@playwright/test").Page) => page.goto("/admin/settings/mycrm");
const blocked = (f: import("@playwright/test").Frame | null) => (f ? f.url().startsWith("chrome-error:") : false);
const embedFlag = async () => {
  const c = await openDb();
  try {
    const r = await c.execute("select value from settings where key = 'mycrm'");
    return r.rows[0] ? (JSON.parse(String(r.rows[0].value)) as { embed?: boolean }).embed === true : false;
  } finally {
    c.close();
  }
};
/** LP の設定の「管理画面の URL の記憶(adminOrigin)」だけを消す(ほかの項目はそのまま) */
async function forgetAdminOrigin() {
  const saved = await readSetting("lp");
  const value = saved.value ? (JSON.parse(saved.value) as Record<string, unknown>) : {};
  delete value.adminOrigin;
  await writeSetting("lp", value);
}
/** ログインしていない状態で、入口へ直接 POST する(ブラウザを通さない。Origin は自分で付ける)。返事のヘッダーは、そのまま読む(Set-Cookie は改行でつなぐ) */
function post(token: string, origin: string | null, ct = "application/x-www-form-urlencoded") {
  return new Promise<{ status: number; headers: Record<string, string>; text: string }>((ok, no) => {
    const body = `token=${token}`;
    const req = httpRequest(
      DIRECT_ENTRY,
      { method: "POST", headers: { "content-type": ct, "content-length": String(Buffer.byteLength(body)), ...(origin ? { origin } : {}) } },
      (res) => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (c: string) => (text += c));
        res.on("end", () => {
          const headers: Record<string, string> = {};
          for (const [k, v] of Object.entries(res.headers)) if (v !== undefined) headers[k] = Array.isArray(v) ? v.join("\n") : v;
          ok({ status: res.statusCode ?? 0, headers, text });
        });
      },
    );
    req.on("error", no);
    req.end(body);
  });
}

test("1. スイッチがオフ(初期): 入口は 404・管理画面のフレームはブラウザが止める(自分のサイト以外から)", async ({ page }) => {
  const r = await post(mint(), crm());
  expect(r.status).toBe(404);
  expect(r.headers["set-cookie"]).toBeUndefined();
  const res = await page.request.get("/admin/login");
  expect(res.headers()["content-security-policy"]).toBe("frame-ancestors 'self'");
  expect(res.headers()["x-frame-options"]).toBeUndefined();
  await page.goto(`${crm()}/plain?src=${encodeURIComponent(`${CMS}/admin/login`)}`);
  await expect.poll(() => blocked(page.frame({ name: "f" }))).toBe(true);
  expect(fake.verified, "オフの間は、MyCRM へ印の確認も送らない").toBe(0);
});

test("2. つないで、スイッチをオンにする(設定の画面)。キーの全文は画面に出ない", async ({ page }) => {
  await open(page);
  // 新しくつなぐ画面では最初からオン。ここでは「オフでつないで、あとでスイッチをオンにする」流れを確かめるので、外してから保存する
  const connectBox = page.getByRole("checkbox", { name: "MyCRM の中に表示する" });
  await expect(connectBox).toBeChecked();
  await connectBox.uncheck();
  await page.getByLabel("MyCRM の URL").fill(crm());
  await page.getByLabel(/API キー/).fill(KEY);
  await page.getByLabel("MyCRM 連携を使う").setChecked(true);
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.locator("[data-mycrm-counts]")).toContainText("メニュー 1 件", { timeout: 15_000 });
  // 管理画面の URL を覚えていない状態にする(公開ページが無いお店と同じ。覚えるのは、公開のときだけだった)。スイッチをオンにするだけで、MyCRM へ届くことを確かめる
  await forgetAdminOrigin();
  fake.statuses.length = 0;
  await page.getByRole("checkbox", { name: "MyCRM の中に表示する" }).check();
  await expect.poll(embedFlag).toBe(true);
  await expect.poll(() => fake.statuses.at(-1)?.embed, { timeout: 15_000 }).toBe(true);
  expect(fake.statuses.at(-1)?.adminUrl, "同じ呼び出しで MyCRM へ送る状態に、いまの管理画面の URL が載る").toBe(`http://localhost:${PORT}`);
  await settle(page);
  expect(await page.content()).not.toContain(KEY);
});

test("3. MyCRM の画面の中で、パスワードなしで管理画面が開く。通常の権限・ページを開いて 1 つ保存できる", async ({ page }) => {
  await page.context().clearCookies(); // このブラウザ(オーナーのログイン)とは別に、フレームの中だけで入る
  await page.goto(`${crm()}/frame`);
  const frame = page.frameLocator("iframe[name=f]");
  await expect(frame.getByText("パスワード")).toHaveCount(0);
  await expect(frame.getByRole("link", { name: /LP|ページ/ }).first()).toBeVisible({ timeout: 15_000 });
  const f = page.frame({ name: "f" })!;
  expect(f.url()).toMatch(new RegExp(`^${CMS}/admin(/lp)?$`)); // スタッフの入り口は /admin/lp へ移る
  expect(fake.verified).toBe(1);
  // オーナー専用の画面は開けない(通常の権限)
  await f.goto(`${CMS}/admin/settings/mycrm`);
  expect(new URL(f.url()).pathname).not.toBe("/admin/settings/mycrm");
  await expect(frame.getByLabel("MyCRM 連携を使う")).toHaveCount(0);
  // ページを開いて、1 つ保存する(自動で下書きに保存される)
  await f.goto(`${CMS}/admin/lp-editor/${pageId}`);
  const field = frame.locator('[contenteditable="plaintext-only"]').first();
  await expect(field).toBeVisible({ timeout: 15_000 });
  await field.click();
  await page.keyboard.press("End");
  await page.keyboard.type("S3B");
  await expect
    .poll(
      async () => {
        const c = await openDb();
        try {
          const r = await c.execute({ sql: "select draft from lp_pages where id = ?", args: [pageId] });
          return String(r.rows[0].draft).includes("S3B");
        } finally {
          c.close();
        }
      },
      { timeout: 15_000 },
    )
    .toBe(true);
});

test("3b. 行き先(to)と見た目(theme): 指した画面が開き、メニューは隠れ、暗い見た目で、URL に ?embed_theme が残らない", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto(`${crm()}/frame?to=lp&theme=dark`);
  const f = () => page.frame({ name: "f" })!;
  await expect.poll(() => new URL(f().url()).pathname, { timeout: 15_000 }).toBe("/admin/lp");
  const html = f().locator("html");
  await expect(html).toHaveAttribute("data-embed", "1");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(f().locator("aside")).toBeHidden(); // MyCRM 側のメニューを使うので、こちらのメニューは出さない
  await expect(f().locator("header").first()).toBeHidden();
  expect(f().url()).not.toContain("embed_theme");
  // 画面を移っても(クライアントの移動・読み込み直し)、隠れたまま・暗いまま
  await f().goto(`${CMS}/admin/lp-preview/${pageId}`);
  await expect(f().locator("html")).toHaveAttribute("data-embed", "1");
  await f().goto(`${CMS}/admin/lp`);
  await expect(f().locator("aside")).toBeHidden();
  await expect(f().locator("html")).toHaveAttribute("data-theme", "dark");
  // 親からの切り替え({type:"mycrm-theme"})は、親の window から来たものだけ受ける
  await page.evaluate(() => (document.querySelector("iframe") as HTMLIFrameElement).contentWindow!.postMessage({ type: "mycrm-theme", theme: "light" }, "*"));
  await expect(f().locator("html")).toHaveAttribute("data-theme", "light");
});

test("4. 同じ印は 2 度使えない・別の出どころ・形の違う印は断る。断った返事に、印の全文は出ない", async () => {
  const t = mint();
  const ok = await post(t, crm());
  expect(ok.status).toBe(303);
  expect(ok.headers.location).toMatch(/\/admin$/);
  // S3c: 枠の中だけの Cookie(rota_embed_session。別サイトの枠でも動く SameSite=None・Partitioned)。通常のログインの Cookie(rota_session)は出さない
  const setCookie = ok.headers["set-cookie"];
  expect(setCookie).toMatch(/^rota_embed_session=/);
  expect(setCookie).not.toContain("rota_session=");
  for (const attr of [/HttpOnly/i, /Secure/i, /SameSite=None/i, /Partitioned/i, /Path=\//i]) expect(setCookie).toMatch(attr);
  expect(setCookie).not.toMatch(/Domain=/i);
  expect(ok.headers["content-security-policy"]).toBe(`frame-ancestors 'self' ${crm()}`);
  const again = await post(t, crm());
  expect(again.status).toBe(403);
  expect(again.headers["set-cookie"]).toBeUndefined();
  expect(again.text).not.toContain(t);
  // 別の出どころ(同じ印でも通らない。印を使い切らない)
  const t2 = mint();
  const foreign = await post(t2, other());
  expect(foreign.status).toBe(403);
  expect(foreign.headers["set-cookie"]).toBeUndefined();
  expect(fake.tokens.has(t2), "出どころが違う要求は、MyCRM へも届かず、印は使われない").toBe(true);
  expect((await post(t2, null)).status, "Origin が無い要求も断る").toBe(403);
  expect((await post("short", crm())).status).toBe(403);
  expect((await post(t2, crm(), "application/json")).status).toBe(403);
  expect((await post(t2, crm())).status, "その印は、正しい出どころなら、まだ 1 度使える").toBe(303);
});

test("5. オンでも、別の出どころのフレームは止まる。つないだ MyCRM のフレームは開く", async ({ page }) => {
  const login = encodeURIComponent(`${CMS}/admin/login`);
  await page.goto(`${other()}/plain?src=${login}`);
  await expect.poll(() => blocked(page.frame({ name: "f" }))).toBe(true);
  await page.goto(`${crm()}/plain?src=${login}`);
  await expect(page.frameLocator("iframe[name=f]").getByLabel("パスワード")).toBeVisible({ timeout: 15_000 });
  expect(blocked(page.frame({ name: "f" }))).toBe(false);
});

test("6. 監査ログに入った動作がある。印・キーの全文はどこにも残らない", async () => {
  const c = await openDb();
  try {
    const r = await c.execute({ sql: "select action, details from audit_logs where id > ?", args: [auditFloor ?? 0] });
    const actions = r.rows.map((x) => String(x.action));
    expect(actions).toContain("login.mycrm_embed");
    expect(actions).toContain("settings.mycrm_embed");
    const all = JSON.stringify(r.rows);
    expect(all).not.toContain(KEY);
    for (const t of fake.lastTokens) expect(all).not.toContain(t);
    const settings = await c.execute("select value from settings where key in ('mycrm', 'mycrm_import')");
    expect(JSON.stringify(settings.rows)).not.toContain(KEY);
  } finally {
    c.close();
  }
});

test("7. スイッチをオフに戻す: 入口は 404・フレームはまた止まる・MyCRM へ印の確認も送らない", async ({ page }) => {
  await open(page);
  await page.getByRole("checkbox", { name: "MyCRM の中に表示する" }).uncheck();
  await expect.poll(embedFlag).toBe(false);
  await settle(page);
  const before = fake.verified + fake.rejected;
  const r = await post(mint(), crm());
  expect(r.status).toBe(404);
  expect(fake.verified + fake.rejected).toBe(before);
  const res = await page.request.get("/admin/login");
  expect(res.headers()["content-security-policy"]).toBe("frame-ancestors 'self'");
  await page.goto(`${crm()}/plain?src=${encodeURIComponent(`${CMS}/admin/login`)}`);
  await expect.poll(() => blocked(page.frame({ name: "f" }))).toBe(true);
});
