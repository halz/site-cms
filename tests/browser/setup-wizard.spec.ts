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
/**
 * 編集画面を「未入力・見本の文」の一覧つき(?list=1)で開く。開いたあと、編集画面は一覧の見出しへフォーカスを移す(短いタイマー)。
 * その前に行へフォーカスしたり押したりすると、フォーカスを見出しに奪われる(Enter が見出しに届き、何も起きない)ので、
 * 見出しにフォーカスが入ったこと(= 開き始めの処理が終わったこと)を、条件で待ってから操作する。
 */
async function openFixList(page: Page, id: number) {
  await page.goto(`/admin/lp-editor/${id}?list=1`);
  await expect(page.locator("[data-fix-list-title]")).toBeFocused();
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
    await expect(dlg.getByTestId("publish-check-rows")).toContainText("見本の文のままです");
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
    await openFixList(page, id);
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

type Draft = Awaited<ReturnType<typeof draftOf>>;
/** テストの DB への直接の書き込み(別の画面で先に変わった・特定の欄が空、を作る)。下書きを書き換え、updated_at は、指定がなければ進める */
async function editDraft(id: number, fn: (d: Draft) => void, updatedAt: string = new Date(Date.now() + 1000).toISOString()) {
  const d = await draftOf(id);
  fn(d);
  const c = await openDb();
  try {
    await c.execute({ sql: "update lp_pages set draft = ?, updated_at = ? where id = ?", args: [JSON.stringify(d), updatedAt, id] });
  } finally {
    c.close();
  }
}
const manyPhoto = (n: number) => ({ name: `m${n}.png`, mimeType: "image/png", buffer: colorPng((n * 37) % 256, (n * 53) % 256, (n * 29) % 256) });

test.describe("修正 1(P11a の再確認)", () => {
  /** 見本から作り、写真を 1 枚入れて、その写真の説明を「◯◯の席」(見本の文)にする。onlyGallery なら、ほかのセクションは非表示にする */
  async function galleryAltPage(page: Page, onlyGallery: boolean): Promise<number> {
    const id = await startWith(page, "salon-luxe");
    await page.getByTestId("photo-input").setInputFiles([photo(1)]);
    await expect(page.getByTestId("photo-count")).toContainText("1 / 20 枚");
    await editDraft(id, (d) => {
      const g = d.sections.find((x) => x.type === "gallery" && !x.hidden)!;
      (g.props.images as { alt: string }[])[0].alt = "◯◯の席";
      if (onlyGallery) for (const x of d.sections) if (x !== g) x.hidden = true;
    });
    return id;
  }
  const focusedInfo = (page: Page) =>
    page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null;
      return { tag: a?.tagName ?? "", inCanvas: !!a?.closest("[data-lp-canvas]"), inPanel: !!a?.closest("[data-lp-panel]"), value: (a as HTMLInputElement | null)?.value ?? "" };
    });

  test("M1: 一覧の行を押すと、ページ上に書ける欄も、ページ上に出ない欄(写真の説明)も、1 回の操作でフォーカスが入る", async ({ page }) => {
    const id = await galleryAltPage(page, false);
    await openFixList(page, id);
    const list = page.getByTestId("fix-list");
    await expect(list).toBeVisible();
    // ページ上に直接書ける欄(キャッチコピー): ページの文章にフォーカス。右のパネルは「デザイン」のまま
    await list.getByRole("button", { name: /メインビジュアル › キャッチコピー/ }).click();
    await expect.poll(async () => (await focusedInfo(page)).inCanvas).toBe(true);
    await expect(page.getByRole("tab", { name: "デザイン" })).toHaveAttribute("aria-selected", "true");
    await page.getByRole("button", { name: "ページ全体に戻る" }).click();
    await expect(list).toBeVisible();
    // ページ上に出ない欄(ギャラリーの写真の説明): 「内容」が開き、その欄(入力欄)にフォーカスが入る
    await list.getByRole("button", { name: /ギャラリー › 写真 1 › 写真の説明/ }).click();
    await expect(page.getByRole("tab", { name: "内容" })).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => focusedInfo(page)).toMatchObject({ tag: "INPUT", inPanel: true, value: "◯◯の席" });
    await shot(page, "m1-gallery-alt-1100.png", false);
  });

  test("M1: 公開前の確認の行(390 幅)からも同じ道。ページ上に出ない欄は「内容」の欄へ、画面の中に見える", async ({ page }) => {
    const id = await galleryAltPage(page, true);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/admin/lp-editor/${id}`);
    await page.getByRole("button", { name: "公開する" }).first().click();
    const dlg = page.getByTestId("publish-check");
    await expect(dlg).toBeVisible();
    await dlg.getByRole("button", { name: /ギャラリー › 写真 1 › 写真の説明/ }).click();
    await expect(dlg).toBeHidden();
    await expect(page.getByRole("tab", { name: "内容" })).toHaveAttribute("aria-selected", "true");
    const field = page.locator("[data-lp-panel] input:focus");
    await expect(field).toHaveValue("◯◯の席");
    await expect(field).toBeInViewport();
    await shot(page, "m1-dialog-gallery-alt-390.png", false);
  });

  /**
   * D1: いまフォーカスがある欄が、ページ上の書ける欄で、その中央の点(欄が見える所より高ければ先頭の行)に、欄自身か欄の中の要素が見えている
   * (上の帯・下のパネル・右のパネル・固定ボタンに隠れていない)。見えているときは、欄の見分け(class の lps-…)を返す
   */
  const revealedField = (page: Page) =>
    page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null;
      if (!a || !a.closest("[data-lp-canvas]") || !a.isContentEditable) return null;
      const sc = a.closest<HTMLElement>("[data-lp-canvas]")!.getBoundingClientRect();
      const r = a.getBoundingClientRect();
      const y = r.height > sc.height * 0.6 ? r.top + Math.min(r.height, 24) / 2 : r.top + r.height / 2;
      const x = r.left + r.width / 2;
      const hit = document.elementFromPoint(x, y);
      if (!hit || !a.contains(hit)) return null;
      return [...a.classList].find((c) => c.startsWith("lps-")) ?? "";
    });
  /** 押した行の欄へフォーカスが入り、欄が見えるまで待つ。見えたあと、2 フレーム続けても見えたままであること(あとからスクロールで外れない) */
  async function expectRevealed(page: Page): Promise<string> {
    await expect.poll(() => revealedField(page)).not.toBeNull();
    const first = (await revealedField(page))!;
    await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    expect(await revealedField(page)).toBe(first);
    return first;
  }
  const FIX_ROWS = "[data-testid=fix-list] [data-fix-kind]";
  /** 一覧の行(最初・最後と、名前が pick に合う行)を 1 つずつ押し、そのたびに欄が見えていること。押した行の数と、フォーカスが入った別々の欄の数が同じであること */
  async function everyRowReveals(page: Page, width: number, keyboard: boolean) {
    const id = await startWith(page, "salon-luxe");
    await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
    await openFixList(page, id);
    const rows = page.locator(FIX_ROWS);
    await expect(rows.first()).toBeVisible();
    const names = await rows.allInnerTexts();
    const pick = names.map((n, i) => (/^(料金・メニュー表|人・スタッフ) ›/.test(n.trim()) || i === 0 || i === names.length - 1 ? i : -1)).filter((i) => i >= 0);
    expect(pick.length).toBeGreaterThan(10);
    const lastPrice = names.map((n, i) => (/^料金・メニュー表 ›/.test(n.trim()) ? i : -1)).filter((i) => i >= 0).pop();
    const seen = new Set<string>();
    for (const i of pick) {
      if (!(await rows.first().isVisible())) await page.getByRole("button", { name: "ページ全体に戻る" }).click();
      await expect(rows.nth(i)).toBeVisible();
      if (keyboard) {
        await rows.nth(i).focus();
        await page.keyboard.press("Enter");
      } else await rows.nth(i).click();
      seen.add(await expectRevealed(page));
      // 証拠の画像: 料金・メニュー表の最後の行を押したあと
      if (i === lastPrice) await shot(page, `d1-price-last-${width}.png`, false);
    }
    expect(seen.size).toBe(pick.length);
    return pick.length;
  }

  test("D1: 一覧の行(料金・メニュー表・人・スタッフの全部と最初・最後)を押すと、欄にフォーカスが入り、欄が見える(1100)", async ({ page }) => {
    await everyRowReveals(page, 1100, false);
    await shot(page, "d1-list-last-1100.png", false);
  });

  test("D1: 同じことを幅 390 で(下のパネルは開いたまま。欄はその上の見える所に出る)", async ({ page }) => {
    await everyRowReveals(page, 390, false);
    await expect(page.getByTestId("fix-list").or(page.getByRole("button", { name: "ページ全体に戻る" }))).toBeVisible();
    await shot(page, "d1-list-last-390.png", false);
  });

  test("D1: キーボード(行にフォーカスして Enter)でも同じ(1100・390)", async ({ page }) => {
    await everyRowReveals(page, 1100, true);
    await everyRowReveals(page, 390, true);
  });

  test("D1: 公開前の確認の行からも、欄が見える(1100・390)", async ({ page }) => {
    const id = await startWith(page, "salon-luxe");
    // 確認の行は、上から 5 つだけ。上のほうのセクションの行ばかりにならないよう、背の高い料金・メニュー表と人・スタッフだけを残す
    await editDraft(id, (d) => {
      for (const x of d.sections) if (x.type !== "price" && x.type !== "people") x.hidden = true;
    });
    for (const [w, h] of [[1100, 800], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`/admin/lp-editor/${id}`);
      await page.getByRole("button", { name: "公開する" }).first().click();
      const dlg = page.getByTestId("publish-check");
      await expect(dlg).toBeVisible();
      const rows = dlg.getByTestId("sample-rows").locator("button");
      const n = await rows.count();
      expect(n).toBeGreaterThan(0);
      await rows.nth(n - 1).click();
      await expect(dlg).toBeHidden();
      await expectRevealed(page);
    }
  });

  test("M3: 残り 3 枚のところで 5 枚選ぶと、3 枚入り、「2 枚は入れていません」が出る", async ({ page }) => {
    const id = await startWith(page, "salon-luxe");
    const count = page.getByTestId("photo-count");
    await page.getByTestId("photo-input").setInputFiles(Array.from({ length: 17 }, (_, i) => manyPhoto(i + 1)));
    await expect(count).toContainText("17 / 20 枚");
    await page.getByTestId("photo-input").setInputFiles(Array.from({ length: 5 }, (_, i) => manyPhoto(i + 30)));
    await expect(count).toContainText("20 / 20 枚");
    await expect(page.getByTestId("photo-errors")).toContainText("写真は 20 枚までです。2 枚は入れていません");
    await expect(page.getByRole("button", { name: "写真を追加" })).toBeDisabled();
    expect(await galleryImages(id)).toHaveLength(20);
    await shot(page, "m3-photo-cap-after-1100.png");
  });

  test("M4: 写真の衝突のあと「画面を読み込み直す」を押すと、最新の写真と更新時刻で作り直され、操作できる状態に戻る", async ({ page }) => {
    const id = await startWith(page, "salon-luxe");
    await page.getByTestId("photo-input").setInputFiles([photo(1), photo(2)]);
    await expect(page.getByTestId("photo-count")).toContainText("2 / 20 枚");
    // 別の画面で、先に写真が 1 枚増えて保存された(updated_at が進む)
    await editDraft(id, (d) => {
      const g = d.sections.find((x) => x.type === "gallery" && !x.hidden)!;
      const imgs = g.props.images as { src: string; caption: string; alt: string }[];
      imgs.push({ ...imgs[0], src: `${imgs[0].src}?other=1` });
    });
    await page.getByRole("button", { name: "写真 1 を外す" }).click();
    const reload = page.getByTestId("photo-reload");
    await expect(reload).toBeVisible();
    await expect(page.getByTestId("photo-errors")).toContainText("別の画面でこのページが変わっています");
    await expect(page.getByRole("button", { name: "写真を追加" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "写真 1 を外す" })).toBeDisabled();
    await shot(page, "m4-conflict-before-1100.png");
    expect((await galleryImages(id)).length).toBe(3); // 衝突した操作は、書いていない
    await reload.click();
    await expect(page.getByTestId("photo-count")).toContainText("3 / 20 枚");
    await expect(page.getByTestId("photo-list").locator("li")).toHaveCount(3);
    await expect(page.getByTestId("photo-reload")).toHaveCount(0);
    await expect(page.getByTestId("photo-errors")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "写真を追加" })).toBeEnabled();
    await shot(page, "m4-conflict-after-1100.png");
    // 最新の更新時刻で、外せる
    await page.getByRole("button", { name: "写真 1 を外す" }).click();
    await expect(page.getByTestId("photo-count")).toContainText("2 / 20 枚");
    expect(await galleryImages(id)).toHaveLength(2);
  });

  /** 欄の ::before の文・色と、欄の枠(computed style) */
  const styleOf = (page: Page, selector: string) =>
    page.evaluate((sel) => {
      const el = document.querySelector<HTMLElement>(sel)!;
      const b = getComputedStyle(el, "::before");
      const c = getComputedStyle(el);
      return { content: b.content.replace(/^"|"$/g, ""), color: b.color, background: b.backgroundColor, outline: `${c.outlineWidth} ${c.outlineStyle} ${c.outlineColor}`, text: el.textContent ?? "" };
    }, selector);

  for (const [name, vw, vh] of [["pc", 1100, 900], ["390", 390, 844]] as const) {
    test(`M5: 空の推奨の欄は、琥珀の「ここを入れてください」と濃い黄土色の破線の枠(ホバーでも保つ。強調色の帯の上だけは橙のまま = polish-d.spec.ts の D8)。入力すると消え、推奨でない空の欄は灰色の案内文のまま(${name})`, async ({ page }) => {
      const id = await startWith(page, "salon-luxe");
      await editDraft(id, (d) => {
        const hero = d.sections.find((x) => x.type === "hero" && !x.hidden)!;
        hero.props.title = "";
        hero.props.lead = "";
      });
      await page.setViewportSize({ width: vw, height: vh });
      await page.goto(`/admin/lp-editor/${id}`);
      const need = "[data-lp-canvas] .lp-need-mark";
      await expect(page.locator(need).first()).toBeVisible();
      const AMBER = { content: "ここを入れてください", color: "rgb(133, 86, 0)", background: "rgb(255, 246, 229)", outline: "2px dashed rgb(133, 86, 0)" };
      expect(await styleOf(page, need)).toMatchObject(AMBER);
      // 推奨でない空の欄(説明文など): 琥珀の文・枠は付かず、灰色の案内文のまま
      const others = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("[data-lp-canvas] [data-placeholder]:empty:not(.lp-need-mark)")].map((el) => {
          const b = getComputedStyle(el, "::before");
          return { content: b.content, color: b.color, background: b.backgroundColor };
        }),
      );
      expect(others.length).toBeGreaterThan(0);
      for (const o of others) {
        expect(o.content).not.toContain("ここを入れてください");
        expect(o.color).not.toBe("rgb(133, 86, 0)");
        expect(o.background).not.toBe("rgb(255, 246, 229)");
      }
      expect(others.some((o) => o.content !== "none" && o.content !== "normal")).toBe(true);
      await shot(page, `m5-empty-${name}.png`, false);
      if (name === "pc") {
        // マウスを乗せている間も、橙の破線の枠(細い薄紫の枠に変わらない)
        await page.locator(need).first().hover();
        expect(await styleOf(page, need)).toMatchObject({ outline: AMBER.outline, content: AMBER.content });
        await shot(page, "m5-empty-hover-pc.png", false);
      }
      // 公開前の確認
      await page.getByRole("button", { name: "公開する" }).first().click();
      await expect(page.getByTestId("publish-check")).toBeVisible();
      await shot(page, `m5-publish-check-${name}.png`, false);
      await page.getByTestId("publish-check").getByRole("button", { name: "先に直す(一覧へ)" }).click();
      // 一覧の見出しへフォーカスが移る(短いタイマー)のを待ってから欄を押す。先に押すと、フォーカスを見出しに奪われ、打った文字が入らない
      await expect(page.locator("[data-fix-list-title]")).toBeFocused();
      // 入力すると、琥珀の文は消える(欄に打った文字だけが残る)
      const field = page.locator(need).first();
      const handle = await field.elementHandle();
      await field.click();
      await page.keyboard.type("あ");
      await expect.poll(() => handle!.evaluate((el) => `${getComputedStyle(el, "::before").content}|${el.textContent}|${el.classList.contains("lp-need-mark")}`)).toBe("none|あ|false");
      await shot(page, `m5-after-typing-${name}.png`, false);
    });
  }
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

// T3(まとめの直し B): かんたん開設の画面と言葉(B2・B3・B7・B8・B9・B10・B12・B13・B15)
test.describe("まとめの直し B(かんたん開設)", () => {
  const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const box = async (loc: ReturnType<Page["locator"]>) => (await loc.boundingBox())!;

  test("B13: 幅 1100・1280・1440 で、手順の帯と見出しの左端が、手順 1・2・3 で同じ x", async ({ page }) => {
    const left = async () => ({ stepper: (await box(page.getByTestId("setup-stepper"))).x, heading: (await box(page.getByRole("heading", { name: "かんたん開設" }))).x });
    const id = await startWith(page, "salon-luxe");
    for (const w of [1100, 1280, 1440]) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto("/admin/lp/setup?industry=all&template=salon-luxe");
      await expect(page.getByTestId("setup-picker")).toBeVisible();
      const first = await left();
      await page.goto(`/admin/lp/setup/${id}?step=2`);
      await expect(page.getByTestId("setup-stepper")).toBeVisible();
      expect(await left(), `幅 ${w}: 手順 2`).toEqual(first);
      await page.goto(`/admin/lp/setup/${id}?step=3`);
      await expect(page.getByTestId("fix-sections")).toBeVisible();
      expect(await left(), `幅 ${w}: 手順 3`).toEqual(first);
    }
  });

  test("B2: 幅 1100 の手順の最後の画面で、名前の列は 200px 以上。名前が 14 字までの行は 1 行(高さ 24px 以下)", async ({ page }) => {
    const id = await startWith(page, "salon-luxe");
    await page.getByRole("link", { name: "次へ(下書きを確かめる)" }).click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    await expect(page.getByTestId("fix-sections")).toBeVisible();
    await page.setViewportSize({ width: 1100, height: 900 });
    const names = page.getByTestId("fix-sections").locator("li > span.font-medium");
    const n = await names.count();
    expect(n).toBeGreaterThan(5);
    for (let i = 0; i < n; i++) {
      const s = names.nth(i);
      const text = (await s.innerText()).trim();
      const b = await box(s);
      expect(b.width, text).toBeGreaterThanOrEqual(200);
      if (Array.from(text).length <= 14) expect(b.height, `${text}: 1 行`).toBeLessThanOrEqual(24);
    }
  });

  test("B3: 幅 390 の手順の最後の画面で、最初の行の見出しは画面の上から 420px 以内。「札の見かた」を開くと、札の意味の文が読める", async ({ page }) => {
    const id = await startWith(page, "salon-luxe");
    await page.getByRole("link", { name: "次へ(下書きを確かめる)" }).click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    await expect(page.getByTestId("fix-sections")).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByTestId("fix-intro-short")).toContainText("下書きができました。まだ公開されていません。");
    await expect(page.getByTestId("fix-intro-short")).toContainText("直す所を上から確かめましょう。直すのは、次の編集画面です。");
    const firstHeading = page.getByTestId("shop-info").getByRole("heading").first(); // 最初の行(店舗情報の枠)の見出し
    expect((await box(firstHeading)).y, "最初の行の見出し").toBeLessThanOrEqual(420);
    const legend = page.getByTestId("fix-legend");
    const text = legend.locator("p");
    await expect(text).toBeHidden();
    const summary = legend.locator("summary");
    expect((await box(summary)).height).toBeGreaterThanOrEqual(44);
    await summary.click();
    await expect(text).toContainText("「見本の文」は、見本にもとから入っている文章です。");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    // 幅 1100 では、これまでの長い説明のまま(「札の見かた」は出ない)
    await page.setViewportSize({ width: 1100, height: 900 });
    await expect(legend).toBeHidden();
    await expect(page.getByText("直す所を、上から順に確かめましょう。")).toBeVisible();
  });

  test("B7: 幅 390 の見本を選ぶ画面の固定の帯は 90px 以下・名前が見える・ボタンは 44px 以上 / 幅 1100 は今のまま", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/admin/lp/setup?industry=all&template=salon-luxe");
    const form = page.getByTestId("setup-picker");
    await expect(form).toBeVisible();
    const bar = form.locator("div.sticky");
    const big = bar.getByRole("button", { name: "大きく見る" });
    const go = bar.getByRole("button", { name: "これで作る" });
    await expect(go).toBeVisible();
    const b = await box(bar);
    expect(b.height, "帯の高さ").toBeLessThanOrEqual(90);
    for (const [label, l] of [["大きく見る", big], ["これで作る", go]] as const) expect((await box(l)).height, label).toBeGreaterThanOrEqual(44);
    await expect(bar.locator("p").first()).toContainText("ラグジュアリー");
    expect((await box(bar.locator("p").first())).height).toBeLessThanOrEqual(24);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    // 何も選んでいないとき: 「見本を選んでください」が、同じ 1 行
    await page.goto("/admin/lp/setup?industry=all");
    await expect(page.getByText("見本を選んでください")).toBeVisible();
    expect((await box(form.locator("div.sticky"))).height).toBeLessThanOrEqual(90);
    await page.setViewportSize({ width: 320, height: 700 });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    // 幅 1100: これまでの文・1 行
    await page.setViewportSize({ width: 1100, height: 900 });
    await expect(form.getByRole("button", { name: "次へ(材料を集める)" })).toBeVisible();
    await expect(form.getByRole("button", { name: "これで作る" })).toBeHidden();
  });

  test("B12: 幅 390 の見本を選ぶ画面で、モノトーンの要約は新しい文・2 行まで", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/admin/lp/setup?industry=all");
    const sum = page.getByText("無彩色で整える、写真が映える静かな一軒", { exact: true });
    await expect(sum).toBeVisible();
    expect(Array.from("無彩色で整える、写真が映える静かな一軒").length).toBeLessThanOrEqual(30);
    const lh = await sum.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight));
    expect((await box(sum)).height).toBeLessThanOrEqual(lh * 2 + 1);
    await expect(page.getByText("無彩色と写真が主役の、静かな一軒")).toHaveCount(0);
  });

  test("B10: 管理画面の上の戻る矢印は、幅 320・390 で押せる範囲が 44×44 以上 / 幅 1280 は今のまま(30px)/ 位置は 4px 以内", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/admin/lp/setup?industry=all");
    const back = page.getByRole("link", { name: "戻る", exact: true }).first();
    const pc = await box(back);
    expect(pc.width).toBe(30);
    expect(pc.height).toBe(30);
    for (const w of [390, 320]) {
      await page.setViewportSize({ width: w, height: 800 });
      const b = await box(back);
      expect(b.width, `幅 ${w}`).toBeGreaterThanOrEqual(44);
      expect(b.height, `幅 ${w}`).toBeGreaterThanOrEqual(44);
      expect(b.x, `幅 ${w}: 画面の中`).toBeGreaterThanOrEqual(0);
      // 見出しの文字の位置は動かない(戻る矢印の見た目の中心は、これまでの 36px の丸と同じ所)
      const h = await box(page.getByRole("heading", { name: "かんたん開設" }));
      expect(h.x, `幅 ${w}`).toBeLessThanOrEqual(b.x + b.width + 8);
    }
    // 設定画面の同じ部品
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto("/admin/settings");
    const links = page.getByRole("link", { name: "戻る", exact: true });
    if ((await links.count()) > 0) expect((await box(links.first())).height).toBeGreaterThanOrEqual(44);
  });

  test("B15: 写真が上限(20 枚)のとき、「N / 20 枚」の行に上限の文が出る。入れられなかった知らせは、写真の並びの上に出る", async ({ page }) => {
    await startWith(page, "salon-luxe");
    const count = page.getByTestId("photo-count");
    await expect(page.getByTestId("photo-full")).toHaveCount(0);
    await page.getByTestId("photo-input").setInputFiles(Array.from({ length: 19 }, (_, i) => manyPhoto(i + 1)));
    await expect(count).toContainText("19 / 20 枚");
    await page.getByTestId("photo-input").setInputFiles(Array.from({ length: 3 }, (_, i) => manyPhoto(i + 40)));
    await expect(count).toContainText("20 / 20 枚");
    await expect(page.getByTestId("photo-full")).toHaveText("写真は 20 枚までです");
    const errors = page.getByTestId("photo-errors");
    await expect(errors).toContainText("写真は 20 枚までです。2 枚は入れていません");
    await expect(errors).toHaveAttribute("role", "alert");
    const e = await box(errors);
    const list = await box(page.getByTestId("photo-list"));
    const c = await box(count);
    expect(e.y + e.height, "知らせは写真の並びの上").toBeLessThanOrEqual(list.y);
    expect(e.y - (c.y + c.height), "「N / 20 枚」の行の近く").toBeLessThan(120);
  });

  test("B14: 公開前の確認の文に「要改善」の字が出ない", async ({ page }) => {
    const id = await startWith(page, "salon-natural");
    await page.goto(`/admin/lp-editor/${id}`);
    await page.getByRole("button", { name: "公開する" }).first().click();
    const dlg = page.getByTestId("publish-check");
    await expect(dlg).toBeVisible();
    await expect(dlg).not.toContainText("要改善");
    await expect(dlg).toContainText("検索で見つかりやすくするために、先に直したい点が");
  });
});
