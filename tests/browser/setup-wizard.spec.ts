// かんたん開設(P11a。AI なしの流れ)と、編集画面の「未入力・見本の文」を、本物の Chromium で確かめる。外(AI・SNS・Google)へは通信しない:
//  ・入口: ページがあるとき、一覧の上に「かんたん開設」のボタン(0 件のときのカードは、単体テストで確かめる。ブラウザのテストの DB には、ページが必ずある)
//  ・手順 1「種類と雰囲気」: 見本を選ぶ前は進めない → 選ぶと下書きができ、手順 2 へ(下書きの中に目印が入り、公開版には入らない)
//  ・手順 2「材料を集める」: AI が使えない設定/使える設定の文・店舗情報の表(入っている/空)・写真(足す・外す・数)・ギャラリーの無い見本の文
//  ・戻って選び直す(同じページのまま・店名と URL 名は変わらない・写真は引き継ぐ)
//  ・手順 3「下書きを確かめる」: 札(見本の文のまま・未入力)・セクションごとの行・「編集画面で開く」で目印が外れる
//  ・一覧の「かんたん開設の途中」の札と「続きから」/ 目印の無いページ・知らない ID・手順の値の違い
//  ・編集画面の「未入力・見本の文」の一覧・札・破線の枠 / 公開前の確認ダイアログ / 詳細画面の公開で目印が外れ、公開した中身にも公開ページにも入らない
// 作るページは、作ったときの id だけを消す。設定(settings-baseline.ts の AI_DRAFT_SETTING_KEYS)は、あったか・値まで控えて、終わりに(途中で失敗しても)元へ戻す。
// 写真は、小さな PNG をテストが作って渡す(外のサイトからは取らない)。
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { expect, openDb, test } from "./fixtures";
import { colorPng } from "./pixel";
import { AI_DRAFT_SETTING_KEYS, restoreSteps, type SavedSetting, takeBaseline, writeSetting } from "./settings-baseline";
import { runAll } from "./teardown";

const SHOTS = process.env.P11A_SHOTS ?? "";
const shot = async (page: Page, name: string, fullPage = true) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, name), fullPage });
};

const KEYS = AI_DRAFT_SETTING_KEYS;
let baseline: Record<(typeof KEYS)[number], SavedSetting> | null = null;
let auditFloor: number | null = null;
const created: number[] = [];

const SHOP = { shopName: "テスト喫茶", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" };
const setAi = (enabled: boolean) => writeSetting("ai", { lpAi: { enabled, monthlyLimit: null } });
const setShop = async (shop: Record<string, unknown>) => {
  const b = baseline!.shop;
  await writeSetting("shop", { ...(b.value ? (JSON.parse(b.value) as object) : {}), ...shop });
};

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  baseline = await takeBaseline(KEYS);
  const c = await openDb();
  try {
    const r = await c.execute("select coalesce(max(id), 0) as m from audit_logs");
    auditFloor = Number(r.rows[0].m);
  } finally {
    c.close();
  }
  await writeSetting("permissions", { staffCanEditLp: true, staffCanPublishLp: true });
});

test.afterAll(async () => {
  await runAll([
    [
      "作ったページの削除(作ったときの id だけ)",
      async () => {
        const c = await openDb();
        try {
          for (const id of created) {
            await c.execute({ sql: "delete from lp_page_versions where page_id = ?", args: [id] });
            await c.execute({ sql: "delete from lp_assets where page_id = ?", args: [id] });
            await c.execute({ sql: "delete from lp_pages where id = ?", args: [id] });
          }
        } finally {
          c.close();
        }
      },
    ],
    [
      "監査ログ(このテストの分)の削除",
      async () => {
        if (auditFloor === null) return;
        const c = await openDb();
        try {
          await c.execute({ sql: "delete from audit_logs where id > ? and action in ('lp.create','lp.update','lp.home','lp.settings','lp.publish','lp.image')", args: [auditFloor] });
        } finally {
          c.close();
        }
      },
    ],
    ...restoreSteps(KEYS, () => baseline),
  ]);
});

test.beforeEach(async () => {
  await setAi(false);
  await setShop(SHOP);
});

type Row = { title: string; slug: string; draft: string; published: string | null };
async function rowOf(id: number): Promise<Row> {
  const c = await openDb();
  try {
    const r = await c.execute({ sql: "select title, slug, draft, published from lp_pages where id = ?", args: [id] });
    expect(r.rows.length, `ページ ${id} がある`).toBe(1);
    const x = r.rows[0];
    return { title: String(x.title), slug: String(x.slug), draft: String(x.draft), published: x.published === null ? null : String(x.published) };
  } finally {
    c.close();
  }
}
const draftOf = async (id: number) => JSON.parse((await rowOf(id)).draft) as { setup?: { v: number }; sample?: { template?: string }; sections: { id: string; type: string; hidden?: boolean; props: Record<string, unknown> }[] };

/** 手順 1 から、見本を 1 つ選んで「次へ」を押し、手順 2 へ進む。作られたページの id を返す(あとで消す) */
async function startWith(page: Page, template: string): Promise<number> {
  await page.goto(`/admin/lp/setup?industry=all&template=${template}`);
  await expect(page.getByTestId("setup-picker")).toBeVisible();
  await page.getByRole("button", { name: "次へ(材料を集める)" }).click();
  await page.waitForURL(/\/admin\/lp\/setup\/\d+\?step=2$/);
  const id = Number(/\/setup\/(\d+)/.exec(page.url())![1]);
  created.push(id);
  return id;
}
const photo = (n: number) => ({ name: `p${n}.png`, mimeType: "image/png", buffer: colorPng(40 + n * 30, 120, 200 - n * 20) });
const galleryImages = async (id: number) => {
  const doc = await draftOf(id);
  const g = doc.sections.find((s) => s.type === "gallery" && !s.hidden);
  return ((g?.props.images as { src: string }[] | undefined) ?? []).map((i) => i.src).filter(Boolean);
};

test.describe("入口と手順 1", () => {
  test("ページがあるとき: 一覧の上に「かんたん開設」のボタン。押すと手順 1", async ({ page }) => {
    await page.goto("/admin/lp");
    await expect(page.getByTestId("lp-empty-entry")).toHaveCount(0);
    const btn = page.getByRole("link", { name: "かんたん開設", exact: true });
    await expect(btn).toBeVisible();
    expect((await btn.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    await shot(page, "list-with-pages-1100.png", false);
    await btn.click();
    await expect(page).toHaveURL(/\/admin\/lp\/setup$/);
    await expect(page.getByRole("heading", { name: "かんたん開設" })).toBeVisible();
    await expect(page.getByTestId("setup-stepper").locator("[aria-current=step]")).toContainText("種類と雰囲気");
  });

  test("見本を選ぶ前は進めない / 選ぶとページができて手順 2 へ(目印は下書きだけ・店名がページの名前)", async ({ page }) => {
    await page.goto("/admin/lp/setup");
    await expect(page.getByRole("button", { name: "次へ(材料を集める)" })).toBeDisabled();
    await shot(page, "step1-1100.png", false);
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, "step1-390.png", false);
    await page.setViewportSize({ width: 1100, height: 900 });
    const id = await startWith(page, "salon-luxe");
    const row = await rowOf(id);
    expect(row.title).toBe("テスト喫茶");
    expect(row.slug).toMatch(/^(top|page-\d+)$/);
    expect(row.published).toBeNull();
    const doc = await draftOf(id);
    expect(doc.setup).toEqual({ v: 1 });
    expect(doc.sample?.template).toBe("salon-luxe");
  });

  test("店名が空: ページの名前は「トップページ」", async ({ page }) => {
    await setShop({ shopName: "" });
    const id = await startWith(page, "restaurant-wa");
    expect((await rowOf(id)).title).toBe("トップページ");
  });

  test("一覧: 「かんたん開設の途中」の札と「続きから」/ 押すと手順 2", async ({ page }) => {
    const id = await startWith(page, "salon-natural");
    await page.goto("/admin/lp");
    const link = page.locator(`[data-setup-link="${id}"]`);
    await expect(link).toBeVisible();
    await expect(page.getByText("かんたん開設の途中").first()).toBeVisible();
    await shot(page, "list-setup-tag-1100.png", false);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/admin/lp/setup/${id}\\?step=2$`));
  });
});

test.describe("手順 2: 材料を集める", () => {
  test("AI が使えない設定 / 使える設定の文(AI は呼ばない)", async ({ page }) => {
    const id = await startWith(page, "salon-luxe");
    await expect(page.getByTestId("setup-ai-note")).toContainText("AI は使えない設定です");
    await expect(page.getByTestId("setup-ai-note")).toContainText("見本の文に、店舗情報を入れて下書きを作ります。");
    await shot(page, "step2-ai-off-1100.png");
    await setAi(true);
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    await expect(page.getByTestId("setup-ai-note")).not.toContainText("AI は使えない設定です");
    await expect(page.getByTestId("setup-ai-note")).toBeVisible();
    await shot(page, "step2-ai-on-1100.png");
  });

  test("店舗情報の表: 入っているとき/空のとき(空は「未設定」と設定へのリンク)・幅 390", async ({ page }) => {
    const id = await startWith(page, "salon-luxe");
    const t = page.getByTestId("shop-info");
    await expect(t.locator("[data-row=name]")).toContainText("テスト喫茶");
    await expect(t.locator("[data-row=address]")).toContainText("東京都千代田区1-1");
    await expect(t.locator("[data-row=phone]")).toContainText("03-1234-5678");
    await expect(t.locator("[data-row=hours]")).toBeVisible();
    await expect(t.locator("[data-row=text]")).toContainText("見本の文のまま");
    await expect(t.locator("[data-row=name][data-missing]")).toHaveCount(0);
    await shot(page, "step2-shop-filled-1100.png");
    await setShop({ shopName: "", shopPhone: "", shopAddress: "" });
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    for (const k of ["name", "address", "phone"]) {
      const row = t.locator(`[data-row=${k}]`);
      await expect(row).toHaveAttribute("data-missing", "true");
      await expect(row).toContainText("未設定");
      await expect(row.getByRole("link")).toHaveAttribute("href", "/admin/settings");
    }
    await shot(page, "step2-shop-empty-1100.png");
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, "step2-shop-empty-390.png");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });

  test("写真: 足す・数・外す(最初のギャラリーに入る)/ 20 枚まで", async ({ page }) => {
    const id = await startWith(page, "salon-luxe");
    const count = page.getByTestId("photo-count");
    await expect(count).toContainText("0 / 20 枚");
    await shot(page, "step2-photos-before-1100.png");
    await page.getByTestId("photo-input").setInputFiles([photo(1), photo(2)]);
    await expect(count).toContainText("2 / 20 枚");
    await expect(page.getByTestId("photo-list").locator("li")).toHaveCount(2);
    expect(await galleryImages(id)).toHaveLength(2);
    await shot(page, "step2-photos-after-1100.png");
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, "step2-photos-after-390.png");
    await page.setViewportSize({ width: 1100, height: 900 });
    const remove = page.getByRole("button", { name: "写真 1 を外す" });
    expect((await remove.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    await remove.click();
    await expect(count).toContainText("1 / 20 枚");
    expect(await galleryImages(id)).toHaveLength(1);
    // 画面を読み直しても、保存された写真が出る
    await page.reload();
    await expect(page.getByTestId("photo-count")).toContainText("1 / 20 枚");
    // 目印は、写真を足しても残る
    expect((await draftOf(id)).setup).toEqual({ v: 1 });
  });

  test("ギャラリーの無い見本: 写真の入れ場所が無いと、はっきり書く", async ({ page }) => {
    await startWith(page, "sign-local");
    await expect(page.getByTestId("no-gallery")).toContainText("写真を並べる場所がありません");
    await expect(page.getByTestId("photo-input")).toHaveCount(0);
    await shot(page, "step2-no-gallery-1100.png");
  });

  test("戻って選び直す: 同じページのまま(店名・URL 名は変わらない)・写真は引き継ぐ・ギャラリーの無い見本へは警告", async ({ page }) => {
    const id = await startWith(page, "salon-luxe");
    await page.getByTestId("photo-input").setInputFiles([photo(3)]);
    await expect(page.getByTestId("photo-count")).toContainText("1 / 20 枚");
    const before = await rowOf(id);
    await page.getByRole("link", { name: "種類と雰囲気に戻る" }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/lp/setup\\?.*page=${id}`));
    await expect(page.locator("input[name=template][value=salon-luxe]")).toBeChecked();
    // ギャラリーの無い見本(看板屋)を選ぶと、前に警告が出る
    await page.locator("label", { has: page.locator("input[name=industry][value=all]") }).click();
    await page.locator("label", { has: page.locator("input[name=template][value=sign-local]") }).click();
    await expect(page.getByTestId("setup-photo-warning")).toContainText("写真は並びません");
    await shot(page, "reselect-warning-1100.png", false);
    // ギャラリーのある別の見本へ
    await page.locator("label", { has: page.locator("input[name=template][value=salon-airy]") }).click();
    await expect(page.getByTestId("setup-photo-warning")).toHaveCount(0);
    await page.getByRole("button", { name: "次へ(材料を集める)" }).click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=2$`));
    const after = await rowOf(id);
    expect(after.title).toBe(before.title);
    expect(after.slug).toBe(before.slug);
    const doc = await draftOf(id);
    expect(doc.sample?.template).toBe("salon-airy");
    expect(doc.setup).toEqual({ v: 1 });
    expect(await galleryImages(id)).toHaveLength(1);
    await expect(page.getByTestId("photo-count")).toContainText("1 / 20 枚");
  });
});

test.describe("手順 3 と、編集画面へ", () => {
  test("手順 3: 札・セクションごとの行・店舗情報 / 「編集画面で開く」で目印が外れる", async ({ page }) => {
    const id = await startWith(page, "restaurant-greige");
    await page.getByRole("link", { name: "次へ(下書きを確かめる)" }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    await expect(page.getByTestId("setup-stepper").locator("[aria-current=step]")).toContainText("下書きを確かめる");
    await expect(page.getByTestId("fix-tags")).toContainText("見本の文のまま");
    await expect(page.locator("[data-row=sample]").first()).toContainText("見本の文");
    await expect(page.getByTestId("shop-info")).toBeVisible();
    await shot(page, "step3-1100.png");
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, "step3-390.png");
    await page.setViewportSize({ width: 1100, height: 900 });
    // 店舗情報が入っているので、Google の確認の欄が出る
    await expect(page.getByTestId("gbp-check")).toBeVisible();
    await page.getByRole("link", { name: "材料に戻る" }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/lp/setup/${id}\\?step=2$`));
    await page.getByRole("link", { name: "次へ(下書きを確かめる)" }).click();
    const draftBefore = JSON.stringify((await draftOf(id)).sections);
    await page.getByRole("button", { name: "編集画面で開く" }).click();
    await page.waitForURL(new RegExp(`/admin/lp-editor/${id}\\?welcome=template$`));
    const doc = await draftOf(id);
    expect(doc.setup).toBeUndefined();
    expect(JSON.stringify(doc.sections)).toBe(draftBefore);
    await expect(page.getByTestId("sample-banner")).toBeVisible();
    // 目印が外れたあと、手順の画面は編集画面へ戻す
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    await expect(page).toHaveURL(new RegExp(`/admin/lp-editor/${id}$`));
    // 一覧の札も消える
    await page.goto("/admin/lp");
    await expect(page.locator(`[data-setup-link="${id}"]`)).toHaveCount(0);
  });

  test("店舗情報が空: Google の確認の欄は出ない / 「直す所はありません」は、全部書き換えたときだけ", async ({ page }) => {
    await setShop({ shopName: "", shopPhone: "", shopAddress: "" });
    const id = await startWith(page, "salon-pop");
    await page.goto(`/admin/lp/setup/${id}?step=3`);
    await expect(page.getByTestId("gbp-check")).toHaveCount(0);
    await expect(page.getByTestId("fix-tags")).toBeVisible();
    await expect(page.locator("[data-row=none]")).not.toHaveCount(0); // 見本の文が無いセクション(もともと「直す所はありません」)
  });

  test("手順の値が変・知らない ID・目印の無いページ", async ({ page }) => {
    const id = await startWith(page, "salon-luxe");
    await page.goto(`/admin/lp/setup/${id}?step=9`);
    await expect(page.getByTestId("setup-stepper").locator("[aria-current=step]")).toContainText("材料を集める");
    await page.goto(`/admin/lp/setup/${id}`);
    await expect(page.getByTestId("setup-stepper").locator("[aria-current=step]")).toContainText("材料を集める");
    const res = await page.goto("/admin/lp/setup/99999999?step=2");
    expect(res?.status()).toBe(404);
    // 目印の無い、もともとあるページ(テスト用の seed)
    const c = await openDb();
    let other: number;
    try {
      const r = await c.execute("select id from lp_pages where draft not like '%\"setup\"%' order by id limit 1");
      other = Number(r.rows[0].id);
    } finally {
      c.close();
    }
    await page.goto(`/admin/lp/setup/${other}?step=2`);
    await expect(page).toHaveURL(new RegExp(`/admin/lp-editor/${other}$`));
    // 手順 1 に ?page= で目印の無いページを渡しても、そのページは書き換えない
    const before = await rowOf(other);
    await page.goto(`/admin/lp/setup?page=${other}&template=salon-luxe`);
    await expect(page.locator("input[type=hidden][name=page]")).toHaveCount(0);
    expect(await rowOf(other)).toEqual(before);
  });

  test("編集の権限が無い人(公開の権限だけ): 手順の画面へは入れず、一覧にボタンも出ない", async ({ page }) => {
    const id = await startWith(page, "salon-luxe");
    const staff = process.env.BROWSER_TEST_STAFF_PASSWORD;
    expect(staff, "スタッフ用のパスワードが渡されている").toBeTruthy();
    await writeSetting("permissions", { staffCanEditLp: false, staffCanPublishLp: true }); // 見られるが、編集はできない
    await page.context().clearCookies();
    await page.goto("/admin/login");
    await page.getByLabel("パスワード").fill(staff!);
    await page.getByRole("button", { name: "ログイン" }).click();
    await page.waitForURL((u) => !u.pathname.endsWith("/admin/login"));
    await page.goto("/admin/lp");
    await expect(page.getByRole("link", { name: "かんたん開設", exact: true })).toHaveCount(0);
    await expect(page.locator(`[data-setup-link="${id}"]`)).toHaveCount(0);
    await expect(page.getByText("かんたん開設の途中").first()).toBeVisible(); // 札は見える
    await page.goto("/admin/lp/setup");
    await expect(page).toHaveURL(/\/admin\/lp$/);
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    await expect(page).toHaveURL(/\/admin\/lp$/);
    expect((await draftOf(id)).setup).toEqual({ v: 1 });
  });
});

test.describe("編集画面の「未入力・見本の文」と公開前の確認", () => {
  test("一覧・札・破線の枠・先に直す(一覧へ)・このまま公開する / 詳細画面の公開で目印が外れる", async ({ page }) => {
    const id = await startWith(page, "restaurant-wa");
    const slug = (await rowOf(id)).slug;
    // 目印の付いたまま、詳細画面から公開 → 確認ダイアログ
    await page.goto(`/admin/lp/${id}`);
    await page.getByRole("button", { name: "公開する" }).first().click();
    const dlg = page.getByTestId("publish-check");
    await expect(dlg).toBeVisible();
    await expect(dlg.getByRole("heading", { name: "公開の前に、確かめてください" })).toBeVisible();
    await expect(dlg.getByTestId("publish-check-rows")).toContainText("テンプレートの例のままです");
    await shot(page, "publish-check-detail-1100.png", false);
    await dlg.getByRole("button", { name: "このまま公開する" }).click();
    await expect.poll(async () => (await rowOf(id)).published !== null).toBe(true);
    const row = await rowOf(id);
    expect(row.published).not.toContain('"setup"');
    expect(row.draft).not.toContain('"setup"');
    const html = await (await page.request.get(`/${slug}`)).text();
    expect(html).not.toContain("かんたん開設");
    expect(html).not.toContain('"setup"');
    // 編集画面: 一覧・札・破線の枠
    await page.goto(`/admin/lp-editor/${id}?list=1`);
    await expect(page.locator("[data-fix-list]")).toBeVisible();
    await expect(page.getByTestId("fix-list").locator("button").first()).toBeVisible();
    await expect(page.getByTestId("fix-tag").first()).toBeVisible();
    await expect(page.locator("[data-lp-canvas] .lp-sample-mark").first()).toBeVisible();
    await shot(page, "editor-list-1100.png", false);
    await page.getByTestId("fix-list").locator("button").first().click();
    await expect(page.locator("[data-lp-canvas] .lp-sample-mark").first()).toBeVisible();
  });

  test("編集画面の「公開する」: 未入力・見本の文があると確認 → 先に直す(一覧へ)で一覧が開く", async ({ page }) => {
    const id = await startWith(page, "salon-natural");
    await page.goto(`/admin/lp-editor/${id}`);
    await page.getByRole("button", { name: "公開する" }).first().click();
    const dlg = page.getByTestId("publish-check");
    await expect(dlg).toBeVisible();
    await expect(page.getByRole("dialog", { name: "公開の前に、確かめてください" })).toBeVisible();
    await dlg.getByRole("button", { name: "先に直す(一覧へ)" }).click();
    await expect(dlg).toBeHidden();
    await expect(page.locator("[data-fix-list]")).toBeVisible();
    expect((await rowOf(id)).published).toBeNull();
    await shot(page, "editor-fix-list-1100.png", false);
  });
});

test.describe("公開ページ", () => {
  test("かんたん開設で作って編集画面へ進んだページと、「見本から作る」で作ったページは、同じ見本なら公開ページの HTML が同じ(名前・URL 名・自動で振る ID を除く)", async ({ page }) => {
    const template = "restaurant-greige";
    // 見本から作る(/admin/lp/new)。名前は店名と同じにする。URL 名は、このテストの 1 件だけ(作った id で消す)
    await page.goto(`/admin/lp/new?industry=all&template=${template}`);
    await page.getByRole("button", { name: "これで作る" }).last().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("ページの名前").fill(SHOP.shopName);
    await dialog.getByLabel("URL 名").fill("p11a-new");
    for (const box of await dialog.locator("input[type=checkbox]").all()) if (await box.isChecked()) await box.uncheck();
    await dialog.getByRole("button", { name: "作成して編集を始める" }).click();
    await page.waitForURL(/\/admin\/lp-editor\/\d+/);
    const newId = Number(/lp-editor\/(\d+)/.exec(page.url())![1]);
    created.push(newId);
    // かんたん開設: 手順 1 → 2 → 3 → 編集画面で開く(写真は入れない)
    const setupId = await startWith(page, template);
    await page.getByRole("link", { name: "次へ(下書きを確かめる)" }).click();
    await page.getByRole("button", { name: "編集画面で開く" }).click();
    await page.waitForURL(new RegExp(`/admin/lp-editor/${setupId}\\?welcome=template$`));
    const setupSlug = (await rowOf(setupId)).slug;
    // 2 つとも、下書きをそのまま公開する(テストの DB への直接の書き込み。templates-12.spec.ts と同じ)
    const c = await openDb();
    try {
      for (const id of [newId, setupId]) await c.execute({ sql: "update lp_pages set published = draft, published_at = ? where id = ?", args: [new Date().toISOString(), id] });
    } finally {
      c.close();
    }
    const norm = (html: string, slug: string) =>
      html
        .replace(/<script>self\.__next_f\.push\([\s\S]*?\)<\/script>/g, "") // Next.js が画面の読み込みのために埋める転送用のデータ(ファイルの番号の振り方が、最初の描画かどうかで変わる)。見える HTML は、上の部分で比べる
        .split(slug).join("SLUG")
        .replace(/\/_next\/static\/[^"' )]+/g, "/_next/static/X")
        .replace(/\b(id|for|aria-controls|aria-labelledby|aria-describedby|href)="(#?)(lp-[a-z0-9-]+|sec-[a-z0-9-]+|s[0-9a-z]+)"/g, '$1="$2ID"')
        .replace(/data-section-id="[^"]*"/g, 'data-section-id="ID"')
        .replace(/data-link="[0-9a-f]{10}"/g, 'data-link="ID"'); // セクションの ID から作る目印
    const a = norm(await (await page.request.get("/p11a-new")).text(), "p11a-new");
    const b = norm(await (await page.request.get(`/${setupSlug}`)).text(), setupSlug);
    expect(b.length).toBeGreaterThan(5000);
    expect(b).not.toContain('"setup"');
    expect(b).toBe(a);
  });
});
