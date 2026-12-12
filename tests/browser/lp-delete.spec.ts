// LP のページの削除の入口(T1)を、本物の Chromium で確かめる。外(AI・SNS・Google)へは通信しない:
//  ・一覧(/admin/lp): 各行の「削除」(名前に「削除」を含む button が、その行にちょうど 1 つ)/ 確認でやめる → 何も変わらない / OK → 一覧へ戻り、その行だけ消える
//  ・確認の文(一覧・編集画面・設定画面で同じ。文ごとに改行): 1 行目に「ページの名前」/ 公開中だけ「公開中のページも見られなくなります」/ ナビに出ているページだけ「ナビからも外れます」/ 最後は「元に戻せません」
//  ・編集画面(/admin/lp-editor/[id]): ページのメニュー(1 回押すと開く)→「このページを削除」/ やめる → 編集画面のまま / OK → 一覧へ
//  ・編集画面で保存していない変更(保存が失敗している状態)があっても、削除を OK したら、保存の失敗の表示も「ページを離れますか」の確認も出さずに一覧へ
//  ・公開の権限がない人には、一覧にも編集画面にも、削除(の無効の形も)出ない
//  ・スマホ幅(390px): 一覧・編集画面とも横にはみ出さず、押せる所は 44px 以上
// 作るページは、この spec が作った id だけを消す。設定(権限・ナビ)は、あったか・値まで控えて、終わりに(途中で失敗しても)元へ戻す。
import type { Dialog, Page, Route } from "@playwright/test";
import { type PageKind, pageDoc } from "./docs";
import { expect, field, openDb, test } from "./fixtures";
import { restoreSteps, SEO_CHECK_SETTING_KEYS, type SavedSetting, takeBaseline, writeSetting } from "./settings-baseline";
import { runAll } from "./teardown";

const KEYS = SEO_CHECK_SETTING_KEYS;
let baseline: Record<(typeof KEYS)[number], SavedSetting> | null = null;
let auditFloor: number | null = null;
const created: number[] = [];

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
      "作ったページの削除(消えていなければ。作ったときの id だけ)",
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
          await c.execute({ sql: "delete from audit_logs where id > ? and action in ('lp.delete')", args: [auditFloor] });
        } finally {
          c.close();
        }
      },
    ],
    ...restoreSteps(KEYS, () => baseline),
  ]);
});

let seq = 0;
/** 使い捨てのページを DB に直接入れる(画面を通さない)。published = 公開中の形にする */
async function makePage(title: string, opts: { published?: boolean; kind?: PageKind } = {}): Promise<number> {
  const doc = JSON.stringify(pageDoc(opts.kind ?? "input"));
  const now = new Date().toISOString();
  const c = await openDb();
  try {
    const r = await c.execute({
      sql: "insert into lp_pages (title, slug, is_home, draft, published, published_at, updated_at) values (?, ?, 0, ?, ?, ?, ?)",
      args: [title, `t1-del-${process.pid}-${++seq}`, doc, opts.published ? doc : null, opts.published ? now : null, now],
    });
    const id = Number(r.lastInsertRowid);
    created.push(id);
    return id;
  } finally {
    c.close();
  }
}
async function exists(id: number): Promise<boolean> {
  const c = await openDb();
  try {
    return (await c.execute({ sql: "select 1 from lp_pages where id = ?", args: [id] })).rows.length === 1;
  } finally {
    c.close();
  }
}

/** ブラウザ標準のダイアログ(確認・離れる確認)を記録し、answer のとおりに答える */
function watchDialogs(page: Page) {
  const seen: { type: string; message: string }[] = [];
  const state = { accept: false };
  page.on("dialog", (d: Dialog) => {
    seen.push({ type: d.type(), message: d.message() });
    void (state.accept ? d.accept() : d.dismiss());
  });
  return { seen, answer: (accept: boolean) => (state.accept = accept) };
}

const row = (page: Page, title: string) => page.locator("ul.list > li").filter({ hasText: title });
const deleteIn = (page: Page, title: string) => row(page, title).getByRole("button", { name: /削除/ });

test.describe("一覧から削除", () => {
  test("各行に「削除」が 1 つずつ / やめると何も変わらない / OK でその行だけ消えて一覧に戻る", async ({ page }) => {
    const a = await makePage("T1 一覧 A");
    const b = await makePage("T1 一覧 B");
    const dialogs = watchDialogs(page);
    await page.goto("/admin/lp");
    for (const t of ["T1 一覧 A", "T1 一覧 B"]) {
      await expect(row(page, t)).toHaveCount(1);
      await expect(deleteIn(page, t)).toHaveCount(1);
    }

    // やめる
    dialogs.answer(false);
    await deleteIn(page, "T1 一覧 A").click();
    await expect.poll(() => dialogs.seen.length).toBe(1);
    expect(dialogs.seen[0].type).toBe("confirm");
    expect(dialogs.seen[0].message).toBe("「T1 一覧 A」を削除しますか？\n元に戻せません。");
    await expect(page).toHaveURL(/\/admin\/lp$/);
    await expect(row(page, "T1 一覧 A")).toHaveCount(1);
    expect(await exists(a)).toBe(true);

    // OK
    dialogs.answer(true);
    await deleteIn(page, "T1 一覧 A").click();
    await expect(row(page, "T1 一覧 A")).toHaveCount(0);
    await expect(page).toHaveURL(/\/admin\/lp$/);
    expect(await exists(a)).toBe(false);
    // ほかのページは残る
    await expect(row(page, "T1 一覧 B")).toHaveCount(1);
    expect(await exists(b)).toBe(true);
    expect(dialogs.seen.map((d) => d.type)).toEqual(["confirm", "confirm"]);
  });

  test("確認の文: 公開中は「見られなくなります」/ ナビに出ているページは「ナビからも外れます」", async ({ page }) => {
    const pub = await makePage("T1 公開中", { published: true });
    const inNav = await makePage("T1 ナビあり", { published: true });
    // ナビの設定(ページの一覧)に、ナビありのページを入れる(終わりに、控えから元へ戻す)
    await writeSetting("lp-site", { nav: { kind: "pages", homeLabel: "ホーム", items: [{ to: `page:${inNav}`, label: "ナビの名前" }], autoAdd: false } });
    const dialogs = watchDialogs(page);
    dialogs.answer(false);
    await page.goto("/admin/lp");

    await deleteIn(page, "T1 公開中").click();
    await expect.poll(() => dialogs.seen.length).toBe(1);
    expect(dialogs.seen[0].message).toBe("「T1 公開中」を削除しますか？\n公開中のページも見られなくなります。\n元に戻せません。");

    await deleteIn(page, "T1 ナビあり").click();
    await expect.poll(() => dialogs.seen.length).toBe(2);
    expect(dialogs.seen[1].message).toBe("「T1 ナビあり」を削除しますか？\n公開中のページも見られなくなります。\nナビにも出ているページです。ナビからも外れます。\n元に戻せません。");
    expect(dialogs.seen[1].message).not.toContain("LP");

    // 設定画面(各ページの詳細)でも、同じ文
    await page.goto(`/admin/lp/${inNav}`);
    await page.getByRole("button", { name: "削除", exact: true }).click();
    await expect.poll(() => dialogs.seen.length).toBe(3);
    expect(dialogs.seen[2].message).toBe(dialogs.seen[1].message);

    // どちらもやめたので、残っている
    expect(await exists(pub)).toBe(true);
    expect(await exists(inNav)).toBe(true);
  });
});

test.describe("編集画面から削除", () => {
  test("メニューは 1 回で開く / やめると編集画面のまま / OK で一覧へ", async ({ page }) => {
    const id = await makePage("T1 編集 A");
    const dialogs = watchDialogs(page);
    await page.goto(`/admin/lp-editor/${id}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    const del = page.locator("[data-lp-delete-page]");
    await expect(del).toHaveCount(0); // メニューを開くまでは出ない
    await page.locator("[data-lp-page-menu]").click(); // 1 回押すと開く
    await expect(del).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "このページを削除" })).toBeVisible();

    // Esc で閉じる → 開き直せる
    await page.keyboard.press("Escape");
    await expect(del).toHaveCount(0);
    await page.locator("[data-lp-page-menu]").click();

    // やめる
    dialogs.answer(false);
    await del.click();
    await expect.poll(() => dialogs.seen.length).toBe(1);
    expect(dialogs.seen[0].type).toBe("confirm");
    expect(dialogs.seen[0].message).toBe("「T1 編集 A」を削除しますか？\n元に戻せません。");
    await expect(page).toHaveURL(new RegExp(`/admin/lp-editor/${id}$`));
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    expect(await exists(id)).toBe(true);

    // OK
    dialogs.answer(true);
    await page.locator("[data-lp-page-menu]").click();
    await page.locator("[data-lp-delete-page]").click();
    await page.waitForURL(/\/admin\/lp$/);
    expect(await exists(id)).toBe(false);
    await expect(row(page, "T1 編集 A")).toHaveCount(0);
  });

  test("保存していない変更(保存が失敗している)があっても、OK したら失敗の表示も「離れますか」も出さずに一覧へ", async ({ page }) => {
    const id = await makePage("T1 編集 B");
    const dialogs = watchDialogs(page);
    await page.goto(`/admin/lp-editor/${id}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    // 下書きの保存(Server Action の送信で、本文に文書の「sections」が入るもの)だけを、通信の失敗にする。削除などほかの送信は通す
    await page.route(/\/admin\/lp-editor\//, async (route) => {
      const req = route.request();
      if (req.method() === "POST" && (req.postData() ?? "").includes('"sections"')) return route.abort("failed");
      return route.fallback();
    });
    const heading = field(page, "見出しを入力");
    await heading.click();
    await page.keyboard.press("End");
    await page.keyboard.type("です");
    // 保存の失敗が出て、変更が残ったままの状態
    await expect(page.getByText("保存できませんでした")).toBeVisible();

    dialogs.answer(true);
    await page.locator("[data-lp-page-menu]").click();
    await page.locator("[data-lp-delete-page]").click();
    await page.waitForURL(/\/admin\/lp$/);
    expect(await exists(id)).toBe(false);
    await expect(page.getByText("保存できませんでした")).toHaveCount(0);
    // 出たダイアログは、削除の確認 1 つだけ(「このページを離れますか」の確認は出ない)
    expect(dialogs.seen.map((d) => d.type)).toEqual(["confirm"]);
    await page.unroute(/\/admin\/lp-editor\//);
  });

  test("保存の返事待ちで削除を OK し、保存が失敗で返っても、削除の返事待ちのあいだ「保存できませんでした」を出さず、そのあと一覧へ", async ({ page }) => {
    const id = await makePage("T1 編集 C");
    const dialogs = watchDialogs(page);
    await page.goto(`/admin/lp-editor/${id}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    // 下書きの保存の送信と、削除の送信を、それぞれ明示的に止めておく(返事は、このテストが出す)
    let save: Route | undefined;
    let deletion: Route | undefined;
    const hold = async (route: Route) => {
      const req = route.request();
      if (req.method() !== "POST") return route.fallback();
      if ((req.postData() ?? "").includes('"sections"')) save = route;
      else deletion = route;
    };
    await page.route(/\/admin\/lp-editor\//, hold);
    try {
      const heading = field(page, "見出しを入力");
      await heading.click();
      await page.keyboard.press("End");
      await page.keyboard.type("です");
      await expect.poll(() => Boolean(save)).toBe(true);

      // 保存の返事を待っているところで、削除を OK する
      dialogs.answer(true);
      await page.locator("[data-lp-page-menu]").click();
      await page.locator("[data-lp-delete-page]").click();
      // 保存だけを通信の失敗で返す → 削除は、保存が終わったあとに送られ、その返事を待つ
      await save!.abort("failed");
      await expect.poll(() => Boolean(deletion)).toBe(true);
      // 保存の失敗の結果が画面に反映される時間(描画 2 回分)を待ってから確かめる
      await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
      await expect(page.getByText("保存できませんでした")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "もう一度保存" })).toHaveCount(0);

      // 削除の返事を返すと、一覧へ進む
      await deletion!.fallback();
      await page.waitForURL(/\/admin\/lp$/);
      expect(await exists(id)).toBe(false);
      expect(dialogs.seen.map((d) => d.type)).toEqual(["confirm"]);
    } finally {
      await page.unroute(/\/admin\/lp-editor\//, hold).catch(() => {});
    }
  });
});

test.describe("権限・スマホ幅", () => {
  test("公開の権限がない人には、一覧にも編集画面にも、削除が(無効の形でも)出ない", async ({ page }) => {
    const id = await makePage("T1 権限");
    const staff = process.env.BROWSER_TEST_STAFF_PASSWORD;
    expect(staff, "スタッフ用のパスワードが渡されている").toBeTruthy();
    await writeSetting("permissions", { staffCanEditLp: true, staffCanPublishLp: false });
    await page.context().clearCookies();
    await page.goto("/admin/login");
    await page.getByLabel("パスワード").fill(staff!);
    await page.getByRole("button", { name: "ログイン" }).click();
    await page.waitForURL((u) => !u.pathname.endsWith("/admin/login"));

    await page.goto("/admin/lp");
    await expect(row(page, "T1 権限")).toHaveCount(1);
    await expect(page.getByRole("button", { name: /削除/ })).toHaveCount(0);

    await page.goto(`/admin/lp-editor/${id}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    await expect(page.locator("[data-lp-page-menu]")).toHaveCount(0);
    await expect(page.locator("[data-lp-delete-page]")).toHaveCount(0);
    await expect(page.getByText("このページを削除")).toHaveCount(0);
    expect(await exists(id)).toBe(true);

    // 公開の権限を戻すと出る(同じログインのまま)
    await writeSetting("permissions", { staffCanEditLp: true, staffCanPublishLp: true });
    await page.goto("/admin/lp");
    await expect(deleteIn(page, "T1 権限")).toHaveCount(1);
  });

  test("390px: 一覧も編集画面も横にはみ出さず、削除まわりの押せる所は 44px 以上", async ({ page }) => {
    const id = await makePage("T1 スマホ");
    await page.setViewportSize({ width: 390, height: 844 });
    const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    const size = async (loc: ReturnType<Page["locator"]>) => {
      const box = await loc.boundingBox();
      expect(box, "画面に出ている").not.toBeNull();
      return box!;
    };

    await page.goto("/admin/lp");
    await expect(deleteIn(page, "T1 スマホ")).toBeVisible();
    expect(await noOverflow()).toBe(true);
    const listBtn = await size(deleteIn(page, "T1 スマホ"));
    expect(listBtn.height).toBeGreaterThanOrEqual(44);
    expect(listBtn.x + listBtn.width).toBeLessThanOrEqual(390);

    await page.goto(`/admin/lp-editor/${id}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    expect(await noOverflow()).toBe(true);
    const menu = await size(page.locator("[data-lp-page-menu]"));
    expect(menu.width).toBeGreaterThanOrEqual(44);
    expect(menu.height).toBeGreaterThanOrEqual(44);
    expect(menu.x + menu.width).toBeLessThanOrEqual(390);
    await page.locator("[data-lp-page-menu]").click();
    const item = await size(page.locator("[data-lp-delete-page]"));
    expect(item.height).toBeGreaterThanOrEqual(44);
    expect(item.x).toBeGreaterThanOrEqual(0);
    expect(item.x + item.width).toBeLessThanOrEqual(390);
    expect(await noOverflow()).toBe(true);
  });

  test("320px: 公開の権限がある人の編集画面が横にはみ出さず、メニューを開いて項目を押せる(上の帯に「未入力」の札が出ているときも)", async ({ page }) => {
    // 札(「未入力 N」の数だけ)が出る = 上の帯がいちばん混む。ページ名は縮められる所まで縮んでいる
    const id = await makePage("T1 とても長いページの名前でも帯がはみ出さないことを確かめる", { kind: "style" });
    const dialogs = watchDialogs(page);
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(`/admin/lp-editor/${id}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    await expect(page.getByTestId("fix-tag")).toBeVisible();
    const over = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await over()).toBeLessThanOrEqual(0);
    const trigger = page.locator("[data-lp-page-menu]");
    const t = (await trigger.boundingBox())!;
    expect(t.x + t.width).toBeLessThanOrEqual(320);
    await trigger.click();
    const item = page.locator("[data-lp-delete-page]");
    await expect(item).toBeVisible();
    const b = (await item.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(320);
    expect(await over()).toBeLessThanOrEqual(0);
    dialogs.answer(false);
    await item.click(); // 隠れていれば、Playwright の click は失敗する
    await expect.poll(() => dialogs.seen.map((d) => d.type)).toEqual(["confirm"]);
    expect(await exists(id)).toBe(true);
  });

  test("390px: サイトのヘッダーがキャンバスに出ているときも、開いた「このページを削除」は一番上にあり、指で押せる", async ({ page }) => {
    // 公開中のページが 2 つ以上 → キャンバスにサイト共通のヘッダー(.lp-header、z-index 40)が出る
    const id = await makePage("T1 ヘッダー A", { published: true });
    await makePage("T1 ヘッダー B", { published: true });
    const dialogs = watchDialogs(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/admin/lp-editor/${id}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    await expect(page.locator("[data-lp-canvas] .lp-header").first()).toBeVisible();

    await page.locator("[data-lp-page-menu]").click();
    const item = page.locator("[data-lp-delete-page]");
    await expect(item).toBeVisible();
    // 開いた項目の真ん中で、一番上にあるのは項目自身(またはその中)
    const topIsItem = await item.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return top !== null && el.contains(top);
    });
    expect(topIsItem).toBe(true);
    // 指(タッチ)で押すと、確認が出る(Playwright の click は、ほかの要素に隠れていれば失敗する)
    dialogs.answer(false);
    await item.click();
    await expect.poll(() => dialogs.seen.map((d) => d.type)).toEqual(["confirm"]);
    expect(await exists(id)).toBe(true);
  });
});
