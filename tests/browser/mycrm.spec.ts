// S2: MyCRM 連携(設定 → MyCRM 連携)を、本物の Chromium で確かめる。
//  ・外へは通信しない: 「偽の MyCRM」を、このテストの中で、手元(127.0.0.1)に立てる。サーバーは LP_AI_FAKE=1 の印で、手元(localhost / 127.0.0.1)の http を許す(本番では許さない)
//  ・確かめること: スイッチがオフの間は何も送らない / 接続テストの件数 / メニュー・スタッフ・キャンペーンと Web 予約のボタンが公開ページに出る /
//    MyCRM 側の価格を変えて取り込み直すと公開ページが変わる / 偽の MyCRM を止めても(キー取り消しでも)公開ページは最後の内容のまま・失敗は設定の画面に出る /
//    スイッチをオフにすると、元の状態(3 つとも空・予約ボタンなし)に戻る / キーの全文が画面・監査ログ・設定の他の行に出ない / スタッフは設定の画面を開けない
// 触るもの: 設定の行 mycrm・mycrm_key・mycrm_import(始める前に控えて、終わりに戻す)・このテストが作ったページ(id で消す)・このテストの監査ログ(id より後の分だけ)。
//  始める前にこの 3 つの行が既にあれば、控えて戻す(上書きしたまま残さない)。偽のキーは、実行ごとに作る架空の文字
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { normalizeLpDoc } from "@/lp/core/doc";
import { expect, openDb, test } from "./fixtures";
import { type SavedSetting, restoreSteps, takeBaseline } from "./settings-baseline";
import { deletePages, dropAuditRows, insertPage, maxAuditId } from "./sns-util";
import { runAll } from "./teardown";

const SHOTS = process.env.MYCRM_SHOTS ?? "";
const RUN = Date.now().toString(36);
const SLUG = `mycrm-${RUN}`;
const KEY = `mycrm_${RUN}${"x".repeat(24)}`; // 架空のキー
const KEYS = ["mycrm", "mycrm_key", "mycrm_import"] as const;

type Mode = "ok" | "unauthorized" | "off";
const fake = {
  server: null as Server | null,
  origin: "",
  mode: "ok" as Mode,
  hits: 0,
  authOk: 0,
  price: 5500,
  bookingEnabled: true,
  treatmentFirst: false, // MyCRM 側でカテゴリの順を変えた(トリートメント → カット → カラー)
};

const payload = () => ({
  version: 1,
  generatedAt: "2026-01-01T00:00:00.000Z",
  shop: { name: "ignored-shop-name" }, // 取り込まない(shop は MyCMS 自身の設定のまま)
  menus: [
    ...(fake.treatmentFirst ? [{ id: 3, name: `トリートメントC-${RUN}`, category: "treatment", price: 4400, durationMin: 45, description: null }] : []),
    { id: 1, name: `カットA-${RUN}`, category: "cut", price: fake.price, durationMin: 60, description: "<b>太字にならない</b>" },
    { id: 2, name: `カラーB-${RUN}`, category: "color", price: 8800, durationMin: 90, description: null },
  ],
  staff: [{ id: 1, name: `山田花子-${RUN}`, role: "スタイリスト" }],
  promotions: [{ id: 1, name: `春のセット-${RUN}`, setPrice: 9000, regularPrice: 11000, menuText: "カット + カラー", startDate: "2000-01-01", endDate: "2999-12-31" }],
  booking: { enabled: fake.bookingEnabled, url: `${fake.origin}/book` },
  futureField: "dropped",
});

function handle(req: IncomingMessage): { status: number; body: string } {
  fake.hits += 1;
  if (req.url !== "/api/integration/v1/site-data") return { status: 404, body: "{}" };
  if (fake.mode === "off") return { status: 404, body: '{"error":"not_found"}' };
  if (req.headers.authorization !== `Bearer ${KEY}` || fake.mode === "unauthorized") return { status: 401, body: '{"error":"unauthorized"}' };
  fake.authOk += 1;
  return { status: 200, body: JSON.stringify(payload()) };
}

async function startFake() {
  fake.server = createServer((req, res) => {
    const r = handle(req);
    res.writeHead(r.status, { "content-type": "application/json" });
    res.end(r.body);
  });
  await new Promise<void>((ok) => fake.server!.listen(0, "127.0.0.1", ok));
  fake.origin = `http://127.0.0.1:${(fake.server!.address() as AddressInfo).port}`;
}
async function stopFake() {
  const s = fake.server;
  fake.server = null;
  if (!s) return;
  s.closeAllConnections();
  await new Promise<void>((ok) => s.close(() => ok()));
}

const doc = () =>
  normalizeLpDoc({
    meta: { title: "", description: "" },
    sections: [
      { id: "h1", type: "hero", props: { title: "テスト店のご案内" } },
      { id: "m1", type: "menu", variant: "list", props: { heading: "メニュー・料金" } },
      { id: "s1", type: "staff", props: { heading: "スタッフ" } },
      { id: "c1", type: "campaign", props: { heading: "キャンペーン", showPromotions: true } },
      { id: "k1", type: "contact", variant: "buttons", props: { methods: [{ ref: "auto:booking", label: "", note: "", primary: true }] } },
    ],
  });

let baseline: Record<(typeof KEYS)[number], SavedSetting> | null = null;
let auditFloor: number | null = null;
const created: number[] = [];

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  baseline = await takeBaseline(KEYS);
  auditFloor = await maxAuditId();
  await startFake();
});

test.afterAll(async () => {
  await runAll([
    ["偽の MyCRM を止める", stopFake],
    ["作ったページを消す", () => deletePages(created)],
    ["監査ログ(このテストの分)を消す", async () => {
      await dropAuditRows(auditFloor, "settings.mycrm");
      await dropAuditRows(auditFloor, "settings.mycrm_disconnect");
    }],
    ...restoreSteps(KEYS, () => baseline),
  ]);
});

const open = (page: Page) => page.goto("/admin/settings/mycrm");
const fill = async (page: Page, o: { on?: boolean; url?: string; key?: string }) => {
  if (o.url !== undefined) await page.getByLabel("MyCRM の URL").fill(o.url);
  if (o.key !== undefined) await page.getByLabel(/API キー/).fill(o.key);
  if (o.on !== undefined) await page.getByLabel("MyCRM 連携を使う").setChecked(o.on);
};
const publicText = async (page: Page) => {
  await page.goto(`/${SLUG}`);
  return (await page.locator("main, body").first().innerText()) ?? "";
};
const bookingHref = (page: Page) => page.locator("a[data-lp-btn]").first().getAttribute("href");

test("1. スイッチがオフ(初期): 公開ページは空のまま・MyCRM へは何も送らない", async ({ page }) => {
  await insertPage(created, SLUG, `s2 ${RUN}`, doc());
  const before = fake.hits;
  const text = await publicText(page);
  expect(text).not.toContain(RUN.toUpperCase()); // MyCRM の名前は出ない
  expect(text).toContain("メニューは準備中です");
  await expect(page.locator("a[data-lp-btn]")).toHaveCount(0); // 予約の行き先なし(これまでどおり)
  // 設定の画面: オフ・キー未設定
  await open(page);
  await expect(page.getByLabel("MyCRM 連携を使う")).not.toBeChecked();
  await expect(page.getByText("未設定")).toBeVisible();
  expect(fake.hits, "オフの間は、MyCRM へ何も送らない").toBe(before);
});

test("2. 接続: 偽の MyCRM へつなぎ、件数が合う。キーは画面に残らない", async ({ page }) => {
  await open(page);
  await fill(page, { on: true, url: fake.origin, key: KEY });
  await page.getByRole("button", { name: "接続テスト" }).click();
  await expect(page.locator("[data-mycrm-result-detail]")).toContainText("メニュー 2 件 / スタッフ 1 人 / プロモーション 1 件 / Web 予約: あり");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.locator("[data-mycrm-counts]")).toContainText("メニュー 2 件", { timeout: 15_000 });
  await expect(page.locator("[data-mycrm-last-ok]")).not.toBeEmpty();
  // 入力欄は空に戻り、「設定済み(…末尾 4 文字)」だけが出る
  await expect(page.getByLabel(/API キー/)).toHaveValue("");
  await expect(page.getByText(`末尾 4 文字: ${KEY.slice(-4)}`)).toBeVisible();
  await page.reload();
  expect(await page.content(), "画面に、キーの全文が無い").not.toContain(KEY);
  await expect(page.locator("[data-mycrm-stale]")).toHaveCount(0);
});

test("3. 公開ページ: MyCRM の内容が出る(HTML にはならない)・予約ボタンは MyCRM の Web 予約へ・shop は取り込まない", async ({ page }) => {
  const text = await publicText(page);
  expect(text).toContain(`カットA-${RUN}`);
  expect(text).toContain(`山田花子-${RUN}`);
  expect(text).toContain(`春のセット-${RUN}`);
  expect(text).toContain("<b>太字にならない</b>"); // 文字のまま
  expect(await page.locator("main b, body b").filter({ hasText: "太字にならない" }).count()).toBe(0);
  expect(await bookingHref(page)).toBe(`${fake.origin}/book`);
  expect(await page.content()).not.toContain("ignored-shop-name");
  expect(await page.content()).not.toContain(KEY);
});

test("4. MyCRM 側で価格を変え、「今すぐ取り込む」と、公開ページが変わる", async ({ page }) => {
  fake.price = 6600;
  await open(page);
  await page.getByRole("button", { name: "今すぐ取り込む" }).click();
  await expect(page.locator("[data-mycrm-result-detail], [role=status]").first()).toBeVisible();
  const text = await publicText(page);
  expect(text).toContain("6,600");
  expect(text).not.toContain("5,500");
});

test("4b. MyCRM 側でカテゴリの順を変えて取り込むと、公開ページのカテゴリも、届いた順(最初に出てきた順)になる。戻せば元の順", async ({ page }) => {
  const headings = async () => {
    await publicText(page);
    return page.locator("main h3, body h3").allInnerTexts();
  };
  const pick = (hs: string[]) => hs.map((h) => h.trim()).filter((h) => ["カット", "カラー", "トリートメント・スパ"].includes(h));
  const sync = async () => {
    await open(page);
    await page.getByRole("button", { name: "今すぐ取り込む" }).click();
    await expect(page.locator("[data-mycrm-result-detail], [role=status]").first()).toBeVisible();
  };
  expect(pick(await headings())).toEqual(["カット", "カラー"]);
  fake.treatmentFirst = true;
  try {
    await sync();
    expect(pick(await headings())).toEqual(["トリートメント・スパ", "カット", "カラー"]);
  } finally {
    fake.treatmentFirst = false;
  }
  await sync();
  expect(pick(await headings())).toEqual(["カット", "カラー"]);
});

test("5. MyCRM が止まる・キーが取り消される・連携がオフにされる: 公開ページは最後の内容のまま・遅くならない・失敗は設定の画面に出る", async ({ page }) => {
  const states: { name: string; setup: () => Promise<void> }[] = [
    { name: "止まる", setup: stopFake },
  ];
  // a) キー取り消し(401)・連携オフ(404): 偽の MyCRM は動いたまま
  for (const mode of ["unauthorized", "off"] as const) {
    fake.mode = mode;
    await open(page);
    await page.getByRole("button", { name: "今すぐ取り込む" }).click();
    await expect(page.locator("[data-mycrm-last-error]")).toContainText(mode === "unauthorized" ? "キーが違うか" : "MyCRM 側の連携がオフか", { timeout: 15_000 });
    const t0 = Date.now();
    const text = await publicText(page);
    expect(Date.now() - t0, "公開ページは MyCRM を待たない").toBeLessThan(5_000);
    expect(text).toContain(`カットA-${RUN}`);
    expect(await bookingHref(page)).toBe(`${fake.origin}/book`);
  }
  fake.mode = "ok";
  // b) 止まる(届かない)
  await states[0].setup();
  await open(page);
  await page.getByRole("button", { name: "今すぐ取り込む" }).click();
  await expect(page.locator("[data-mycrm-last-error]")).toContainText("MyCRM に届きませんでした", { timeout: 15_000 });
  await expect(page.locator("[data-mycrm-last-ok]")).not.toBeEmpty(); // 最後に成功した時刻は残る
  const t0 = Date.now();
  const text = await publicText(page);
  expect(Date.now() - t0).toBeLessThan(5_000);
  expect(text).toContain(`カットA-${RUN}`);
  expect(text).toContain("6,600");
  await shotSettings(page);
});

test("6. スイッチをオフにすると、元の状態に戻る(キーと取り込んだ内容は残る)", async ({ page }) => {
  await open(page);
  await fill(page, { on: false });
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByText("オフ", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
  const text = await publicText(page);
  expect(text).not.toContain(`カットA-${RUN}`);
  expect(text).toContain("メニューは準備中です");
  await expect(page.locator("a[data-lp-btn]")).toHaveCount(0);
  // キーと内容は DB に残っている
  const c = await openDb();
  try {
    const r = await c.execute("select key from settings where key in ('mycrm_key','mycrm_import')");
    expect(r.rows.length).toBe(2);
  } finally {
    c.close();
  }
});

test("7. キーの全文は、監査ログ・設定の他の行に無い。監査ログは事実だけ", async () => {
  const c = await openDb();
  try {
    const audit = await c.execute({ sql: "select action, details from audit_logs where id > ? and action like 'settings.mycrm%'", args: [auditFloor ?? 0] });
    expect(audit.rows.length).toBeGreaterThan(0);
    for (const r of audit.rows) expect(JSON.stringify(r)).not.toContain(KEY);
    for (const r of audit.rows) expect(JSON.stringify(r)).not.toContain(fake.origin);
    const rows = await c.execute("select key, value from settings where key <> 'mycrm_key'");
    for (const r of rows.rows) expect(String(r.value), `設定 ${String(r.key)} にキーが無い`).not.toContain(KEY);
  } finally {
    c.close();
  }
});

test("8. 接続を解除: 確認の文にキーの末尾と名前が入り、キーと内容が消える", async ({ page }) => {
  await open(page);
  let confirmText = "";
  page.once("dialog", (d) => {
    confirmText = d.message();
    void d.accept();
  });
  await page.getByRole("button", { name: "接続を解除" }).click();
  await expect(page.getByText("未設定")).toBeVisible({ timeout: 15_000 });
  expect(confirmText).toContain("MyCRM 連携");
  expect(confirmText).toContain(KEY.slice(-4));
  expect(confirmText).not.toContain(KEY);
  const c = await openDb();
  try {
    const r = await c.execute("select key from settings where key in ('mycrm_key','mycrm_import')");
    expect(r.rows.length).toBe(0);
  } finally {
    c.close();
  }
});

test("9. スタッフ(Godmode ではない)は、設定の画面を開けない", async ({ page }) => {
  const staff = process.env.BROWSER_TEST_STAFF_PASSWORD;
  expect(staff, "スタッフ用のパスワードが渡されている").toBeTruthy();
  await page.context().clearCookies();
  await page.goto("/admin/login");
  await page.getByLabel("パスワード").fill(staff!);
  await page.getByRole("button", { name: "ログイン" }).click();
  await page.waitForURL((u) => !u.pathname.endsWith("/admin/login"));
  await page.goto("/admin/settings/mycrm");
  await expect(page).not.toHaveURL(/\/admin\/settings\/mycrm/);
  await expect(page.getByLabel("MyCRM 連携を使う")).toHaveCount(0);
});

/** 証拠用の画像(MYCRM_SHOTS を渡したときだけ): 幅 320・390、明るい・暗い。はみ出しと、ボタンの高さ 44px 以上も確かめる */
async function shotSettings(page: Page) {
  await open(page);
  for (const w of [320, 390]) {
    await page.setViewportSize({ width: w, height: 900 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `幅 ${w}・${theme}: 横にはみ出さない`).toBeLessThanOrEqual(0);
      // URL・キーの欄も、ほかの設定の欄と同じ高さ(44px 以上)。幅 767px 以下では touch:min-h-11 が効く
      for (const id of ["#mycrm-url", "#mycrm-key"]) {
        const box = await page.locator(id).boundingBox();
        if (box) expect(box.height, `幅 ${w}・${theme}: ${id} は 44px 以上`).toBeGreaterThanOrEqual(43.5);
      }
      for (const b of await page.locator("main button").all()) {
        const box = await b.boundingBox();
        if (box) expect(box.height, "ボタンは 44px 以上").toBeGreaterThanOrEqual(43.5);
      }
      if (SHOTS) {
        mkdirSync(SHOTS, { recursive: true });
        await page.screenshot({ path: join(SHOTS, `settings-${w}-${theme}.png`), fullPage: true });
      }
    }
  }
}
