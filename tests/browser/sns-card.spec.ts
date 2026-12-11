// P10: 設定のカード「SNS・連絡先」(/admin/settings#sns)を、本物の Chromium で確かめる。
//  ・入力の確認(読み取った行き先・開いて確かめる・使えない入力の理由)/ 使えない入力があれば何も保存しない / 保存・記録(中身は残さない)
//  ・LINE の QR 画像(選ぶ → 見える → 保存 → 配られる・外す)/ 画像でないものは保存しない
//  ・公開ページ: LINE のボタン(自前・色・44px)と QR(広い画面だけ)/ プライバシーのリンク(公開のページだけ)
//  ・権限(公開できない人は見るだけ)/ 幅 390 のはみ出し・44px / 明るい・暗い両方の文字の対比
// 触る設定(lp・lp-site・lp-line-qr・shop・permissions)は、あったか・値まで控えて、終わりに(途中で失敗しても)元へ戻す。作るページは、作ったときの id だけを消す。外へは通信しない(偽の外部は sns-util.ts)
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Locator, Page } from "@playwright/test";
import { expect, openDb, test } from "./fixtures";
import { PIXEL_PNG } from "./pixel";
import { readSetting, restoreSteps, type SavedSetting, takeBaseline, writeSetting } from "./settings-baseline";
import { deletePages, dropAuditRows, fakeExternals, insertPage, item, maxAuditId, SNS_SETTING_KEYS, snsDoc } from "./sns-util";
import { dumpDb, plantExisting, runAll } from "./teardown";

const SHOTS = process.env.P10_SHOTS ?? "";
const shot = async (target: Page | Locator, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await target.screenshot({ path: join(SHOTS, name) });
};
const setTheme = async (page: Page, theme: string) => {
  await page.evaluate(async (t) => {
    document.documentElement.dataset.theme = t;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  }, theme);
};

const KEYS = SNS_SETTING_KEYS;
/**
 * 準備と後片付けの 1 回分の状態。準備がどこまで進んだか(何を控え、何を作ったか)を覚え、後片付けは進んだ分だけを戻す。
 * auditFloor = 始める前の最大の監査ログ id。null = まだ控えていない(0 とは違う。0 は「記録が 1 つも無かった」)。null のあいだは、監査ログを 1 つも消さない
 */
type Run = { baseline: Record<(typeof KEYS)[number], SavedSetting> | null; created: number[]; auditFloor: number | null; ids: Record<string, number> };
const newRun = (): Run => ({ baseline: null, created: [], auditFloor: null, ids: {} });
const R = newRun(); // このファイル全体の準備・後片付けの状態
const ID = R.ids;
// 公開ページの内容は、サーバーがキャッシュする(ビルドの中に残る)。設定を直接書くテストは、実行ごと・状態ごとに別のページを使う(sns.spec.ts と同じ理由)
const RUN = Date.now().toString(36);
const slug = (name: string) => `p10c-${name}-${RUN}`;

const lpValue = async () => JSON.parse((await readSetting("lp")).value ?? "{}") as { sns?: Record<string, unknown> } & Record<string, unknown>;
async function setLp(sns: Record<string, unknown>) {
  const base = R.baseline!.lp.value ? (JSON.parse(R.baseline!.lp.value) as Record<string, unknown>) : {};
  await writeSetting("lp", { ...base, indexable: true, contacts: [], sns });
}

const PAGES = ["line1", "line2", "priv-none", "priv-pub", "priv-draft", "privacy-page", "privacy-draft"];

/** 準備。同じ URL 名のページが 1 つでもあれば、何も書かずに失敗する(上書きも削除もしない)。failAtEnd = 確かめ用: 全部作ったあとで落ちる */
async function prepare(run: Run, slugOf: (name: string) => string = slug, opts: { failAtEnd?: boolean } = {}) {
  const c = await openDb();
  try {
    for (const n of PAGES) {
      const taken = await c.execute({ sql: "select id from lp_pages where slug = ?", args: [slugOf(n)] });
      if (taken.rows.length) throw new Error(`URL 名「${slugOf(n)}」のページが、すでにある。上書きも削除もしない(前の実行が途中で止まったのなら、そのページを手で消す)`);
    }
  } finally {
    c.close();
  }
  run.baseline = await takeBaseline(KEYS);
  run.auditFloor = await maxAuditId();
  const shop = run.baseline.shop.value ? (JSON.parse(run.baseline.shop.value) as object) : {};
  await writeSetting("shop", { ...shop, shopName: "テスト美容室", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" });
  await writeSetting("permissions", { staffCanEditLp: true, staffCanPublishLp: true });
  const base = run.baseline.lp.value ? (JSON.parse(run.baseline.lp.value) as Record<string, unknown>) : {};
  await writeSetting("lp", { ...base, indexable: true, contacts: [], sns: {} });
  const line = [{ kind: "line", url: "", title: "" }, { kind: "x", url: "https://x.com/sample_shop", title: "" }];
  for (const n of ["line1", "line2"]) run.ids[n] = await insertPage(run.created, slugOf(n), `p10c ${n}`, snsDoc("cards", line));
  for (const n of ["priv-none", "priv-pub", "priv-draft"]) run.ids[n] = await insertPage(run.created, slugOf(n), `p10c ${n}`, snsDoc("cards", [item("youtube", "動画")]));
  run.ids["privacy-page"] = await insertPage(run.created, slugOf("privacy-page"), "プライバシーについて(テスト)", snsDoc("links", []), true);
  run.ids["privacy-draft"] = await insertPage(run.created, slugOf("privacy-draft"), "下書きのプライバシー(テスト)", snsDoc("links", []), false);
  if (opts.failAtEnd) throw new Error("確かめ用に、準備の最後でわざと失敗");
}

/** 後片付け。途中の手順が失敗しても最後まで走る。進んだ分だけを戻す(控えが無い設定は触らない・始める前の監査ログは消さない・lp.settings 以外の記録も消さない) */
async function cleanup(run: Run) {
  await runAll([
    ["作ったページの削除", () => deletePages(run.created)],
    ["監査ログ(lp.settings)の削除", () => dropAuditRows(run.auditFloor, "lp.settings")],
    ...restoreSteps(KEYS, () => run.baseline),
  ]);
}

test.beforeAll(async () => {
  await prepare(R);
});

test.afterAll(async () => {
  await cleanup(R);
});

const card = (page: Page) => page.locator("section#sns");
const BAD_WORDS = ["oEmbed", "iframe", "SDK", "スクリプト"];

test.describe("カードの入力・保存", () => {
  test("入力の確認: 読み取った行き先と「開いて確かめる」・使えない入力は理由が 1 行(琥珀色)・保存しても何も保存されない", async ({ page }) => {
    await setLp({});
    await page.goto("/admin/settings#sns");
    const c = card(page);
    await expect(c.getByRole("heading", { name: "SNS・連絡先" })).toBeVisible();
    // Instagram は、すでにある連携の設定を読むだけ
    await expect(c.getByRole("link", { name: "Instagram 連携の設定で変える" })).toHaveAttribute("href", "/admin/settings/instagram");
    await expect(c.locator("[data-sns-field='instagram'] input")).toHaveCount(0);

    await c.locator("#sns-x").fill("@sample_shop");
    const conv = c.locator("[data-sns-field='x'] [data-sns-converted]");
    await expect(conv).toContainText("https://x.com/sample_shop");
    const open = conv.getByRole("link", { name: /開いて確かめる/ });
    await expect(open).toHaveAttribute("href", "https://x.com/sample_shop");
    await expect(open).toHaveAttribute("target", "_blank");
    await expect(open).toHaveAttribute("rel", "noopener noreferrer");
    expect((await open.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);

    // 別のサイトの URL・短い URL・http・ポート・ユーザー名つきは、どれも使えない(理由 1 行 + 琥珀色の記号)
    for (const bad of ["https://evil.example/@sampleshop", "http://www.youtube.com/@sampleshop", "https://www.youtube.com.evil.example/@a", "https://user:pw@www.youtube.com/@a", "https://www.youtube.com:8443/@a", "https://youtu.be/dQw4w9WgXcQ"]) {
      await c.locator("#sns-youtube").fill(bad);
      const row = c.locator("[data-sns-field='youtube']");
      await expect(row.locator("[data-sns-converted]"), bad).toHaveCount(0);
      await expect(row.getByText("△"), bad).toBeVisible();
      await expect(c.locator("#sns-youtube")).toHaveAttribute("aria-invalid", "true");
    }
    await shot(c, "card-invalid-1280.png");

    const before = (await readSetting("lp")).value;
    await c.getByRole("button", { name: "保存" }).click();
    await expect(c).toContainText("入力を直してください。直すまで、何も保存していません");
    // 使える入力(X)も含めて、何も保存されない
    expect((await readSetting("lp")).value).toBe(before);
    const text = await c.innerText();
    for (const w of BAD_WORDS) expect(text, w).not.toContain(w);
  });

  test("保存: 行き先は決まった形で保存される・記録には中身を残さない・もう一度保存すると「変更はありません」・設定を開き直しても残る", async ({ page }) => {
    await setLp({});
    const last = await (async () => {
      const c = await openDb();
      try {
        const r = await c.execute("select coalesce(max(id), 0) as m from audit_logs");
        return Number(r.rows[0].m);
      } finally {
        c.close();
      }
    })();
    await page.goto("/admin/settings#sns");
    const c = card(page);
    await c.locator("#sns-x").fill("@sample_shop");
    await c.locator("#sns-youtube").fill("https://www.youtube.com/@sampleshop");
    await c.locator("#sns-tiktok").fill("@sample.shop");
    await c.locator("#sns-facebook").fill("@sample.shop");
    await c.locator("#sns-threads").fill("@sample.shop");
    await c.locator("#sns-lineId").fill("@sample123");
    await expect(c.locator("[data-sns-field='line'] [data-sns-converted]")).toContainText("https://line.me/R/ti/p/%40sample123");
    await c.locator("#sns-privacyPageId").selectOption({ label: "プライバシーについて(テスト)" });
    const sw = c.getByRole("switch", { name: "外部の表示を出す前に確認する" });
    await expect(sw).toHaveAttribute("aria-checked", "false");
    await sw.click();
    await expect(sw).toHaveAttribute("aria-checked", "true");
    await c.getByRole("button", { name: "保存" }).click();
    await expect(c.getByRole("status")).toHaveCount(1);
    await expect(c.getByRole("status")).toHaveText("保存しました");
    await shot(c, "card-saved-1280.png");

    expect((await lpValue()).sns).toEqual({
      x: "https://x.com/sample_shop",
      youtube: "https://www.youtube.com/@sampleshop",
      tiktok: "https://www.tiktok.com/@sample.shop",
      facebook: "https://www.facebook.com/sample.shop",
      threads: "https://www.threads.com/@sample.shop",
      lineId: "@sample123",
      lineQr: null,
      privacyPageId: ID["privacy-page"],
      confirmEmbeds: true,
    });
    // 記録: 動作 lp.settings・変わった項目の「名前」だけ(アカウントも ID も入っていない)
    const c2 = await openDb();
    try {
      const rows = await c2.execute({ sql: "select action, details from audit_logs where id > ? and action = 'lp.settings'", args: [last] });
      expect(rows.rows.length).toBe(1);
      const d = String(rows.rows[0].details);
      expect(JSON.parse(d)).toEqual({ sns: ["x", "youtube", "tiktok", "facebook", "threads", "lineId", "privacyPageId", "confirmEmbeds"] });
      for (const secret of ["sample_shop", "sampleshop", "sample.shop", "sample123"]) expect(d, secret).not.toContain(secret);
    } finally {
      c2.close();
    }

    // もう一度(同じ内容)→ 変更はありません
    await c.getByRole("button", { name: "保存" }).click();
    await expect(c.getByRole("status")).toHaveText("変更はありません");
    // 開き直しても残る
    await page.reload();
    await expect(c.locator("#sns-x")).toHaveValue("https://x.com/sample_shop");
    await expect(c.locator("#sns-lineId")).toHaveValue("@sample123");
    await expect(c.locator("#sns-privacyPageId")).toHaveValue(String(ID["privacy-page"]));
    await expect(c.getByRole("switch", { name: "外部の表示を出す前に確認する" })).toHaveAttribute("aria-checked", "true");
    // 空にして保存すると消える(空の欄は、出さない)
    await c.locator("#sns-x").fill("");
    await c.getByRole("button", { name: "保存" }).click();
    await expect(c.getByRole("status")).toHaveText("保存しました");
    expect((await lpValue()).sns?.x).toBeNull();
  });

  test("幅 390: はみ出さない・押せるものは 44px 以上 / 明るい・暗いの両方で、理由・行き先・注意の文字が 4.5:1 以上", async ({ page }) => {
    await setLp({});
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto("/admin/settings#sns");
    const c = card(page);
    await c.locator("#sns-x").fill("@sample_shop");
    await c.locator("#sns-youtube").fill("https://evil.example/@a");
    await c.locator("#sns-lineId").fill("@sample123");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const small = await c.locator("a, button, select, input:not([type=hidden]), summary").evaluateAll((els) =>
      els
        .filter((e) => (e as HTMLElement).offsetParent !== null)
        .map((e) => ({ t: `${e.tagName}#${e.id}.${e.getAttribute("type") ?? ""}.${(e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 24)}`, h: e.getBoundingClientRect().height }))
        .filter((x) => x.h < 43.5),
    );
    expect(small, "44px 未満の押すもの・入力").toEqual([]);
    // 文字と背景の色(canvas で 1 画素に直して読む)。理由(琥珀)・行き先・説明の 3 つ
    const MEASURE = `(() => {
      const cv = document.createElement("canvas"); cv.width = cv.height = 1; const cx = cv.getContext("2d", { willReadFrequently: true });
      const rgb = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
      const bg = (el) => { let e = el; while (e) { const c = rgb(getComputedStyle(e).backgroundColor); if (c[3] >= 1) return c; e = e.parentElement; } return [255, 255, 255, 1]; };
      const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const pick = (sel, label) => { const el = document.querySelector(sel); if (!el) return { label, missing: true }; const fg = rgb(getComputedStyle(el).color); return { label, ratio: ratio(fg, bg(el)) }; };
      return [
        pick("#sns [data-sns-field='youtube'] #sns-youtube-info p span:last-child", "使えない理由(琥珀)"),
        pick("#sns [data-sns-field='x'] [data-sns-converted] span.font-mono", "読み取った行き先"),
        pick("#sns > form > p", "説明の文"),
        pick("#sns [data-sns-converted] a", "「開いて確かめる」のリンク"),
      ];
    })()`;
    for (const theme of ["light", "dark"]) {
      await setTheme(page, theme);
      const got = (await page.evaluate(MEASURE)) as { label: string; ratio?: number; missing?: boolean }[];
      for (const g of got) {
        expect(g.missing, `${theme}: ${g.label} が見つかる`).toBeFalsy();
        expect(g.ratio!, `${theme}: ${g.label} の対比`).toBeGreaterThanOrEqual(4.5);
      }
      await shot(c, `card-390-${theme}.png`);
    }
  });
});

test.describe("LINE の QR 画像", () => {
  test("選ぶ → 見える → 保存で配られる(画像だけ・公開用のヘッダー)→ 画像でないものは保存しない → 外す", async ({ page }) => {
    await setLp({ lineId: "@sample123" });
    await page.goto("/admin/settings#sns");
    const c = card(page);
    // 画像でないもの(文字のファイル)は保存しない
    await c.locator("#sns-lineQr").setInputFiles({ name: "qr.png", mimeType: "image/png", buffer: Buffer.from("this is not an image") });
    const before = (await readSetting("lp")).value;
    await c.getByRole("button", { name: "保存" }).click();
    await expect(c).toContainText("入力を直してください。直すまで、何も保存していません");
    expect((await readSetting("lp")).value).toBe(before);
    expect((await readSetting("lp-line-qr")).had).toBe(R.baseline!["lp-line-qr"].had);

    // 画像を選ぶ: 保存する前から見える(この端末の中だけ)
    await c.locator("#sns-lineQr").setInputFiles({ name: "qr.png", mimeType: "image/png", buffer: PIXEL_PNG });
    await expect(c.locator("[data-line-qr-preview]")).toBeVisible();
    await c.getByRole("button", { name: "保存" }).click();
    await expect(c.getByRole("status")).toHaveText("保存しました");
    const qr = (await lpValue()).sns?.lineQr as string;
    expect(qr).toMatch(/^\/site-assets\/line-qr\/[A-Za-z0-9]{8,40}$/);
    const res = await page.request.get(qr);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
    expect(res.headers()["x-content-type-options"]).toBe("nosniff");
    expect(res.headers()["content-security-policy"]).toContain("default-src 'none'");
    expect((await page.request.get("/site-assets/line-qr/short")).status()).toBe(404);
    expect((await page.request.get("/site-assets/line-qr/..%2F..%2Fetc")).status()).toBe(404);
    await shot(c, "card-qr-1280.png");

    // 公開ページ(カード並び): LINE のボタン(自前)・QR は広い画面だけ
    await setLp({ lineId: "@sample123", lineQr: qr });
    const f = await fakeExternals(page);
    await page.setViewportSize({ width: 1100, height: 800 });
    await page.goto(`/${slug("line1")}`);
    const btn = page.getByRole("link", { name: /LINE で友だち追加/ });
    await expect(btn).toHaveAttribute("href", "https://line.me/R/ti/p/%40sample123");
    await expect(btn).toHaveAttribute("target", "_blank");
    await expect(btn).toHaveAttribute("rel", "noopener noreferrer");
    expect((await btn.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    const colors = await btn.evaluate((e) => ({ bg: getComputedStyle(e).backgroundColor, fg: getComputedStyle(e).color }));
    expect(colors).toEqual({ bg: "rgb(6, 199, 85)", fg: "rgb(22, 22, 22)" });
    await expect(page.locator(".lp-sns-qr")).toBeVisible();
    await expect(page.locator(".lp-sns-qr")).toHaveAttribute("src", qr);
    await expect(page.locator(".lp-sns-qr")).toHaveAttribute("alt", "LINE の友だち追加の QR コード");
    await expect(page.locator(".lp-sns-qrcap")).toBeVisible();
    await expect(page.locator(".lp-sns-qrcap")).toHaveText("スマホで読み取ると、友だち追加できます");
    await shot(page.locator(".lp-sns"), "line-1100.png");
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(`/${slug("line1")}`);
    await expect(btn).toBeVisible();
    await expect(page.locator(".lp-sns-qr")).toBeHidden();
    await expect(page.locator(".lp-sns-qrcap"), "QR を出さない幅では、案内の 1 行も出さない").toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shot(page.locator(".lp-sns"), "line-390.png");
    expect(f.seen, "LINE のカードは外へ通信しない").toEqual([]);

    // 外す: 画像をなくす → 保存 → 行も画像も消える
    await page.goto("/admin/settings#sns");
    await expect(c.locator("[data-line-qr-preview]")).toBeVisible();
    await c.getByRole("button", { name: "画像を外す" }).click();
    await expect(c.locator("[data-line-qr-preview]")).toHaveCount(0);
    await c.getByRole("button", { name: "保存" }).click();
    await expect(c.getByRole("status")).toHaveText("保存しました");
    expect((await lpValue()).sns?.lineQr).toBeNull();
    expect((await page.request.get(qr)).status()).toBe(404);
    await page.setViewportSize({ width: 1100, height: 800 });
    await page.goto(`/${slug("line2")}`);
    await expect(page.getByRole("link", { name: /LINE で友だち追加/ })).toBeVisible();
    await expect(page.locator(".lp-sns-qr")).toHaveCount(0);
    await expect(page.locator(".lp-sns-qrcap"), "QR が無ければ、案内の 1 行も出ない").toHaveCount(0);
  });
});

test.describe("公開ページ: プライバシーについて", () => {
  test("リンクは、公開しているページを選んだときだけ(選ばない・下書きのページなら、注意の文だけ)", async ({ page }) => {
    await fakeExternals(page);
    await page.setViewportSize({ width: 390, height: 800 });
    // 選ばない
    await setLp({});
    await page.goto(`/${slug("priv-none")}`);
    await expect(page.locator(".lp-sns-privacy")).toContainText("表示すると、各サービスがあなたの閲覧情報を受け取ることがあります");
    await expect(page.locator(".lp-sns-privacy a")).toHaveCount(0);
    // 公開しているページ
    await setLp({ privacyPageId: ID["privacy-page"] });
    await page.goto(`/${slug("priv-pub")}`);
    const link = page.locator(".lp-sns-privacy").getByRole("link", { name: "プライバシーについて" });
    await expect(link).toHaveAttribute("href", `/${slug("privacy-page")}`);
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    await shot(page.locator(".lp-sns-privacy"), "privacy-with-link-390.png");
    // 下書きのページ: リンクにならない
    await setLp({ privacyPageId: ID["privacy-draft"] });
    await page.goto(`/${slug("priv-draft")}`);
    await expect(page.locator(".lp-sns-privacy")).toBeVisible();
    await expect(page.locator(".lp-sns-privacy a")).toHaveCount(0);
    expect(await page.locator(".lp-sns-privacy").innerText()).not.toContain("プライバシーについて");
    await shot(page.locator(".lp-sns-privacy"), "privacy-without-link-390.png");
  });
});

test.describe("権限", () => {
  test("公開できない人: 入力は選べず・保存のボタンは無く・見るだけの案内が出る", async ({ page }) => {
    const staff = process.env.BROWSER_TEST_STAFF_PASSWORD;
    expect(staff, "スタッフ用のパスワードが渡されている").toBeTruthy();
    await setLp({ x: "https://x.com/sample_shop" });
    await writeSetting("permissions", { staffCanEditLp: true, staffCanPublishLp: false });
    await page.context().clearCookies();
    await page.goto("/admin/login");
    await page.getByLabel("パスワード").fill(staff!);
    await page.getByRole("button", { name: "ログイン" }).click();
    await page.waitForURL((u) => !u.pathname.endsWith("/admin/login"));
    await page.goto("/admin/settings#sns");
    const c = card(page);
    await expect(c.getByRole("heading", { name: "SNS・連絡先" })).toBeVisible();
    await expect(c.locator("#sns-x")).toHaveValue("https://x.com/sample_shop");
    for (const id of ["#sns-x", "#sns-youtube", "#sns-tiktok", "#sns-facebook", "#sns-threads", "#sns-lineId", "#sns-lineQr", "#sns-privacyPageId"]) await expect(c.locator(id), id).toBeDisabled();
    await expect(c.getByRole("switch")).toBeDisabled();
    await expect(c.getByRole("button", { name: "保存" })).toHaveCount(0);
    await expect(c).toContainText("この画面は見るだけです。変えるには、公開できる権限が必要です。");
  });
});

// ---- 準備・後片付けが、始める前の状態へ全部戻る(P10 修正 1 の M4。P9c の N2 と同じ形) ----
// 比べるもの: ページ・版の履歴・素材・設定・監査ログの全部。ただし、ログイン・ログアウトの記録(category = login)は、比べるものから外す
// (「権限」のテストがスタッフでログインし直すので、ほかの実行で増えることがあるため)。
test.describe("準備・後片付け", () => {
  const nest = () => {
    const tag = Math.random().toString(36).slice(2, 8);
    return (name: string) => `p10c-nest-${tag}-${name}`;
  };
  /** 監査ログ(ログイン・ログアウトを除く)の全部を、行ごと 1 つの文字にする */
  const dumpAudit = async () => {
    const c = await openDb();
    try {
      const r = await c.execute("select * from audit_logs where category <> 'login' order by id");
      return JSON.stringify(r.rows.map((row) => Object.fromEntries(r.columns.map((k) => [k, row[k as never] ?? null]))));
    } finally {
      c.close();
    }
  };
  const all = async () => `${await dumpDb()}\n${await dumpAudit()}`;
  /** 監査ログへ記録を n 個足す。足した id を返す */
  const plantAudit = async (action: string, n: number, category = "settings"): Promise<number[]> => {
    const c = await openDb();
    try {
      const ids: number[] = [];
      for (let i = 0; i < n; i++) {
        const r = await c.execute({ sql: "insert into audit_logs (actor, action, target_type, target_id, details, category, created_at) values ('owner', ?, 'lp', 1, null, ?, ?)", args: [action, category, "2025-01-02T03:04:05.000Z"] });
        ids.push(Number(r.lastInsertRowid));
      }
      return ids;
    } finally {
      c.close();
    }
  };
  const dropAudit = async (ids: number[]) => {
    const c = await openDb();
    try {
      for (const id of ids) await c.execute({ sql: "delete from audit_logs where id = ?", args: [id] });
    } finally {
      c.close();
    }
  };
  const exists = async (ids: number[]) => {
    const c = await openDb();
    try {
      const r = await c.execute({ sql: `select id from audit_logs where id in (${ids.map(() => "?").join(",")}) order by id`, args: ids });
      return r.rows.map((x) => Number(x.id));
    } finally {
      c.close();
    }
  };

  test("正常に終わると、作ったページ・設定が戻り、このテストの分の lp.settings だけが消える(始める前の lp.settings・ほかの種類の記録は残る)", async () => {
    const slugOf = nest();
    const planted = [...(await plantAudit("lp.settings", 2)), ...(await plantAudit("lp.ai_draft", 1))]; // 始める前からある記録(lp.settings を含む)
    const extra: number[] = [];
    try {
      const before = await all();
      const run = newRun();
      await prepare(run, slugOf);
      expect(run.auditFloor, "監査ログの控えを取った").not.toBeNull();
      expect(await all(), "準備は実際に何かを変えている").not.toBe(before);
      const mine = await plantAudit("lp.settings", 4); // このテストの分(控えより後)。保存で足される記録のつもり
      const other = [...(await plantAudit("lp.publish", 1)), ...(await plantAudit("login.success", 1, "login"))]; // ほかの種類は、後片付けが消さない
      extra.push(...other);
      await cleanup(run);
      expect(await exists(mine), "このテストの分の lp.settings は消えた").toEqual([]);
      expect(await exists(planted), "始める前の記録(lp.settings を含む)は残る").toEqual(planted);
      expect(await exists(other), "lp.settings 以外の記録は、消さない").toEqual(other);
      await dropAudit(other.slice(0, 1)); // 比べるために、ログイン以外の「ほかの種類」だけ外す(ログインの記録は、比べるものに入らない)
      expect(await all(), "ページ・版・素材・設定・監査ログ(ログインを除く)の全部が、始める前と同じ").toBe(before);
    } finally {
      await dropAudit([...planted, ...extra]);
    }
  });

  test("準備が作ったあとの最後で落ちても、後片付けのあと全部同じ(始める前の記録は残る)", async () => {
    const slugOf = nest();
    const planted = [...(await plantAudit("lp.settings", 1)), ...(await plantAudit("lp.ai_draft", 1))];
    try {
      const before = await all();
      const run = newRun();
      await expect(prepare(run, slugOf, { failAtEnd: true })).rejects.toThrow(/確かめ用/);
      expect(run.auditFloor, "監査ログの控えを取ったあとで落ちた").not.toBeNull();
      expect(run.created.length, "ページは実際に作られていた").toBeGreaterThan(0);
      expect(await all(), "準備は実際に途中まで進んでいる").not.toBe(before);
      await plantAudit("lp.settings", 2); // このテストの分(控えより後)
      await cleanup(run);
      expect(await all(), "全部が、始める前と同じ").toBe(before);
    } finally {
      await dropAudit(planted);
    }
  });

  test("同じ URL 名の公開済みページがあって準備が失敗(監査の控えを取る前)しても、何も消さず・何も変えない", async () => {
    const slugOf = nest();
    const existingId = await plantExisting(slugOf("priv-pub")); // 公開済み・版の履歴・素材つきの既存のページ
    const planted = await plantAudit("lp.settings", 2);
    try {
      const before = await all();
      const run = newRun();
      await expect(prepare(run, slugOf)).rejects.toThrow(/すでにある/);
      expect(run.auditFloor, "監査ログの控えは、まだ取っていない(0 ではない)").toBeNull();
      expect(run.created).toEqual([]);
      await plantAudit("lp.settings", 1).then((ids) => planted.push(...ids)); // 控えが無いあいだは、lp.settings も消さない
      const withExtra = await all();
      await cleanup(run);
      expect(await all(), "控えが無い状態でも後片付けは最後まで走り、何も消さない").toBe(withExtra);
      expect(await exists(planted)).toEqual(planted);
      expect(withExtra).not.toBe(before);
    } finally {
      const c = await openDb();
      try {
        await c.execute({ sql: "delete from lp_page_versions where page_id = ?", args: [existingId] });
        await c.execute({ sql: "delete from lp_assets where page_id = ?", args: [existingId] });
        await c.execute({ sql: "delete from lp_pages where id = ?", args: [existingId] });
      } finally {
        c.close();
      }
      await dropAudit(planted);
    }
  });
});
