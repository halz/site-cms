// LP のページの削除の入口(T1)を、本物の Chromium で確かめる。外(AI・SNS・Google)へは通信しない:
//  ・一覧(/admin/lp): 各行の「削除」(名前に「削除」を含む button が、その行にちょうど 1 つ)/ 確認でやめる → 何も変わらない / OK → 一覧へ戻り、その行だけ消える
//  ・確認の文(一覧・編集画面・設定画面で同じ。文ごとに改行): 1 行目に「ページの名前」/ 公開中だけ「公開中のページも見られなくなります」/ ナビに出ているページだけ「ナビからも外れます」/ 最後は「元に戻せません」
//  ・編集画面(/admin/lp-editor/[id]): ページのメニュー(1 回押すと開く)→「このページを削除」/ やめる → 編集画面のまま / OK → 一覧へ
//  ・編集画面で保存していない変更(保存が失敗している状態)があっても、削除を OK したら、保存の失敗の表示も「ページを離れますか」の確認も出さずに一覧へ
//  ・公開の権限がない人には、一覧にも編集画面にも、削除(の無効の形も)出ない
//  ・スマホ幅(390px): 一覧・編集画面とも横にはみ出さず、押せる所は 44px 以上
// T2(あとでよいのまとめ): 一覧の行の操作は幅 640 未満で全部 44px / 「ページのメニュー」に title・PC で 32px 以上 / やめたあとキーボードの位置が戻る /
//  メニューを開いた直後はボタンのまま(↓・Tab で項目へ) / 削除のあと一覧に「ページを削除しました。」(?deleted=1 のときだけ) / 失敗の知らせは固定の日本語 /
//  編集画面で初めて公開した直後の確認の文(ナビ) / 幅 320 の「変更を公開」
// T3(まとめの直し B): 上の帯(幅 320・390 の押せる大きさ・「···」の中の行・幅 640〜1279 のはみ出し・Tab で外へ出ると閉じる)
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
          await c.execute({ sql: "delete from audit_logs where id > ? and action in ('lp.delete', 'lp.publish')", args: [auditFloor] });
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
async function makePage(title: string, opts: { published?: boolean; kind?: PageKind; publishedKind?: PageKind } = {}): Promise<number> {
  const doc = JSON.stringify(pageDoc(opts.kind ?? "input"));
  // 公開中の内容を下書きと変えたいとき(= 「変更を公開」の状態)は publishedKind
  const pub = opts.publishedKind ? JSON.stringify(pageDoc(opts.publishedKind)) : doc;
  const now = new Date().toISOString();
  const c = await openDb();
  try {
    const r = await c.execute({
      sql: "insert into lp_pages (title, slug, is_home, draft, published, published_at, updated_at) values (?, ?, 0, ?, ?, ?, ?)",
      args: [title, `t1-del-${process.pid}-${++seq}`, doc, opts.published ? pub : null, opts.published ? now : null, now],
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
    // やめたあとも、キーボードの位置は押した「削除」のボタンのまま。「削除しました」は出ない
    await expect(deleteIn(page, "T1 一覧 A")).toBeFocused();
    await expect(page.locator("[data-lp-deleted]")).toHaveCount(0);

    // OK
    dialogs.answer(true);
    await deleteIn(page, "T1 一覧 A").click();
    await expect(row(page, "T1 一覧 A")).toHaveCount(0);
    // 知らせは 1 回だけ。出たあとは URL から ?deleted=1 が消える(再読み込みで出ない: D2 の E1)
    await expect(page).toHaveURL(/\/admin\/lp$/);
    // 一覧の上に、緑の知らせが 1 つ
    const done = page.locator("[data-lp-deleted]");
    await expect(done).toHaveCount(1);
    await expect(done).toHaveText("ページを削除しました。");
    await expect(done).toHaveAttribute("role", "status");
    await expect(done).toHaveClass(/banner-success/);
    expect(await exists(a)).toBe(false);
    // ほかのページは残る
    await expect(row(page, "T1 一覧 B")).toHaveCount(1);
    expect(await exists(b)).toBe(true);
    expect(dialogs.seen.map((d) => d.type)).toEqual(["confirm", "confirm"]);
  });

  test("「削除しました」の知らせは ?deleted=1 のときだけ。ほかの値・値なしでは出ず、値は画面に出さない", async ({ page }) => {
    await page.goto("/admin/lp?deleted=1");
    await expect(page.locator("[data-lp-deleted]")).toHaveCount(1);
    await expect(page.locator("[data-lp-deleted]")).toBeVisible();
    for (const q of ["?deleted=abc", "?deleted=", "?deleted=0", "?deleted=1&deleted=2", ""]) {
      await page.goto(`/admin/lp${q}`);
      await expect(page.getByText(/公開先/).first()).toBeVisible();
      await expect(page.locator("[data-lp-deleted]"), q).toHaveCount(0);
    }
    await page.goto("/admin/lp?deleted=%3Cb%3Ex%3C%2Fb%3E");
    await expect(page.locator("[data-lp-deleted]")).toHaveCount(0);
    await expect(page.getByText("<b>x</b>")).toHaveCount(0);
  });

  test("設定画面(詳細)から OK で削除しても、一覧の上に「ページを削除しました。」が出る / やめたあとは、押したボタンにキーボードの位置が残る", async ({ page }) => {
    const id = await makePage("T2 設定から");
    const dialogs = watchDialogs(page);
    await page.goto(`/admin/lp/${id}`);
    const btn = page.getByRole("button", { name: "削除", exact: true });
    dialogs.answer(false);
    await btn.click();
    await expect.poll(() => dialogs.seen.length).toBe(1);
    await expect(btn).toBeFocused();
    expect(await exists(id)).toBe(true);
    dialogs.answer(true);
    await btn.click();
    await page.waitForURL(/\/admin\/lp$/);
    await expect(page.locator("[data-lp-deleted]")).toHaveText("ページを削除しました。");
    expect(await exists(id)).toBe(false);
  });

  test("削除の通信が失敗したら、一覧にも日本語の知らせ(role=alert)が出て、ボタンをもう一度押せる", async ({ page }) => {
    const id = await makePage("T2 失敗 一覧");
    const dialogs = watchDialogs(page);
    dialogs.answer(true);
    await page.goto("/admin/lp");
    // 一覧への Server Action の送信(削除)だけを、通信の失敗にする
    // (途中で道を外すと、通信の途中のものと重なって「Route is already handled」になることがあるので、道は付けたままにして、失敗させるかどうかを旗で切り替える)
    let failing = true;
    const fail = async (route: Route) => (failing && route.request().method() === "POST" ? route.abort("failed") : route.fallback());
    const listUrl = (u: URL) => u.pathname === "/admin/lp";
    await page.route(listUrl, fail);
    await deleteIn(page, "T2 失敗 一覧").click();
    const alert = row(page, "T2 失敗 一覧").getByRole("alert");
    await expect(alert).toHaveText("削除できませんでした。通信の状態を確かめて、もう一度お試しください。");
    await expect(alert).not.toContainText(/[A-Za-z]{3,}/);
    await expect(page).toHaveURL(/\/admin\/lp$/);
    await expect(page.locator("[data-lp-deleted]")).toHaveCount(0);
    expect(await exists(id)).toBe(true);
    // ボタンはまた押せる(通信が戻れば消える)。キーボードの位置は、押したこのボタンへ戻っている(画面の先頭へ落ちない)
    await expect(deleteIn(page, "T2 失敗 一覧")).toBeEnabled();
    await expect(deleteIn(page, "T2 失敗 一覧")).toBeFocused();
    failing = false;
    await deleteIn(page, "T2 失敗 一覧").click();
    await expect(page.locator("[data-lp-deleted]")).toHaveCount(1);
    expect(await exists(id)).toBe(false);
  });

  test("390px・320px: 一覧の行の操作は高さが全部 44px で、「削除」だけの行にならない / 1280(PC)も 44px", async ({ page }) => {
    await makePage("T2 行");
    for (const w of [390, 320]) {
      await page.setViewportSize({ width: w, height: 844 });
      await page.goto("/admin/lp");
      const r = row(page, "T2 行");
      const ops = [r.getByRole("link", { name: "プレビュー" }), r.getByRole("link", { name: "公開・設定" }), r.getByRole("link", { name: "編集" }), deleteIn(page, "T2 行")];
      const boxes = [];
      for (const o of ops) {
        await expect(o).toBeVisible();
        boxes.push((await o.boundingBox())!);
      }
      for (const b of boxes) {
        expect(b.height, `幅 ${w}: 高さ`).toBeGreaterThanOrEqual(44);
        expect(b.height, `幅 ${w}: 高さ(そろっている)`).toBeLessThan(45);
        expect(b.x + b.width, `幅 ${w}: はみ出さない`).toBeLessThanOrEqual(w);
      }
      const del = boxes[3];
      expect(boxes.slice(0, 3).some((b) => Math.abs(b.y - del.y) < 4), `幅 ${w}: 「削除」と同じ行にほかの操作がある`).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `幅 ${w}: 横にはみ出さない`).toBe(true);
    }
    // 幅 1280(PC)も、管理画面のボタンは 44px(MyCRM と同じ)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/admin/lp");
    for (const o of [row(page, "T2 行").getByRole("link", { name: "編集" }), deleteIn(page, "T2 行")]) {
      expect((await o.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect((await o.boundingBox())!.height).toBeLessThan(45);
    }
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
    // やめたあと: メニューは閉じ、キーボードの位置は「ページのメニュー」のボタンへ戻る
    await expect(del).toHaveCount(0);
    await expect(page.locator("[data-lp-page-menu]")).toBeFocused();

    // OK
    dialogs.answer(true);
    await page.locator("[data-lp-page-menu]").click();
    await page.locator("[data-lp-delete-page]").click();
    await page.waitForURL(/\/admin\/lp$/);
    expect(await exists(id)).toBe(false);
    await expect(row(page, "T1 編集 A")).toHaveCount(0);
    await expect(page.locator("[data-lp-deleted]")).toHaveText("ページを削除しました。");
  });

  test("「ページのメニュー」: title がある / 開いた直後のキーボードの位置はボタンのまま / ↓ か Tab で項目へ / Esc でボタンへ戻る", async ({ page }) => {
    const id = await makePage("T1 メニュー");
    await page.goto(`/admin/lp-editor/${id}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    const trigger = page.locator("[data-lp-page-menu]");
    const item = page.locator("[data-lp-delete-page]");
    await expect(trigger).toHaveAttribute("title", "ページのメニュー");

    await trigger.click();
    await expect(item).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(trigger).toBeFocused(); // 開いた直後は「このページを削除」へ当てない
    await expect(item).not.toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(item).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(item).toHaveCount(0);
    await expect(trigger).toBeFocused();

    // Tab でも項目へ移れる
    await trigger.click();
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(item).toBeFocused();
    // 外を押すと閉じる
    await page.locator("[data-lp-canvas]").click({ position: { x: 5, y: 200 } });
    await expect(item).toHaveCount(0);
    expect(await exists(id)).toBe(true);
  });

  test("保存していない変更(保存が失敗している)があっても、OK したら失敗の表示も「離れますか」も出さずに一覧へ", async ({ page }) => {
    const id = await makePage("T1 編集 B");
    const dialogs = watchDialogs(page);
    await page.goto(`/admin/lp-editor/${id}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    // 下書きの保存(Server Action の送信で、本文に文書の「sections」が入るもの)だけを、通信の失敗にする。削除の送信は、返事を止めておく(このテストが返す)
    let deletion: Route | undefined;
    await page.route(/\/admin\/lp-editor\//, async (route) => {
      const req = route.request();
      if (req.method() !== "POST") return route.fallback();
      if ((req.postData() ?? "").includes('"sections"')) return route.abort("failed");
      deletion = route;
    });
    const heading = field(page, "見出しを入力");
    await heading.click();
    await page.keyboard.press("End");
    await page.keyboard.type("です");
    // 保存の失敗が出て、変更が残ったままの状態
    await expect(page.getByText("保存できませんでした")).toBeVisible();
    // 「ページを離れますか」の確認は、保存していない変更があると出る状態(ここで出る = あとの「出ない」が意味を持つ)
    const leaveGuard = () =>
      page.evaluate(() => {
        const e = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(e);
        return e.defaultPrevented;
      });
    expect(await leaveGuard()).toBe(true);

    dialogs.answer(true);
    await page.locator("[data-lp-page-menu]").click();
    await page.locator("[data-lp-delete-page]").click();
    // 削除の返事を待っているあいだ(一覧へ移る前): 保存の失敗の表示も、「ページを離れますか」の確認も出ない
    await expect.poll(() => Boolean(deletion)).toBe(true);
    await expect(page.getByText("保存できませんでした")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "もう一度保存" })).toHaveCount(0);
    expect(await leaveGuard()).toBe(false);
    expect(dialogs.seen.map((d) => d.type)).toEqual(["confirm"]);

    // 返事を返すと、一覧へ
    await deletion!.fallback();
    await page.waitForURL(/\/admin\/lp$/);
    expect(await exists(id)).toBe(false);
    await expect(page.getByText("保存できませんでした")).toHaveCount(0);
    // 出たダイアログは、削除の確認 1 つだけ(「このページを離れますか」の確認は出ない)
    expect(dialogs.seen.map((d) => d.type)).toEqual(["confirm"]);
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
  });
});

test.describe("編集画面のあとでよいの直し", () => {
  test("「ページのメニュー」は PC(1280)で 32px 以上・本文の色 / 幅 640・700 でも帯が横にはみ出さない", async ({ page }) => {
    const id = await makePage("T2 メニューの大きさ", { published: true, kind: "style", publishedKind: "input" });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/admin/lp-editor/${id}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    const trigger = page.locator("[data-lp-page-menu]");
    const box = (await trigger.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(32);
    expect(box.height).toBeGreaterThanOrEqual(32);
    // 点の色は、帯の本文(ページ名)と同じ
    const same = await page.evaluate(() => {
      const t = document.querySelector("[data-lp-page-menu]")!;
      const name = document.querySelector("header p")!;
      return getComputedStyle(t).color === getComputedStyle(name).color;
    });
    expect(same).toBe(true);
    // (幅 768〜800 の「変更を公開」+「未入力」の札の組み合わせは、T3 B16 で直した。測りは「上の帯」の B16 のテスト)
    for (const w of [640, 700]) {
      await page.setViewportSize({ width: w, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `幅 ${w}`).toBeLessThanOrEqual(0);
      const b = (await trigger.boundingBox())!;
      expect(b.x + b.width, `幅 ${w}: ボタンが画面の中`).toBeLessThanOrEqual(w);
    }
    // 幅 390 の 44px は変えない
    await page.setViewportSize({ width: 390, height: 844 });
    const b390 = (await trigger.boundingBox())!;
    expect(b390.width).toBeGreaterThanOrEqual(44);
    expect(b390.height).toBeGreaterThanOrEqual(44);
  });

  test("削除の通信が失敗したら、編集画面には決まった日本語の知らせだけが出る(英語の文を付けない)", async ({ page }) => {
    const id = await makePage("T2 失敗 編集");
    const dialogs = watchDialogs(page);
    dialogs.answer(true);
    await page.goto(`/admin/lp-editor/${id}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    // 削除の送信(下書きの保存ではない Server Action)だけを、通信の失敗にする
    let failing = true;
    const fail = async (route: Route) => {
      const req = route.request();
      if (failing && req.method() === "POST" && !(req.postData() ?? "").includes('"sections"')) return route.abort("failed");
      return route.fallback();
    };
    await page.route(/\/admin\/lp-editor\//, fail);
    await page.locator("[data-lp-page-menu]").click();
    await page.locator("[data-lp-delete-page]").click();
    await expect(page.locator("[data-lp-notice]")).toHaveText("削除できませんでした。通信の状態を確かめて、もう一度お試しください。");
    await expect(page).toHaveURL(new RegExp(`/admin/lp-editor/${id}$`));
    expect(await exists(id)).toBe(true);
    // キーボードの位置は、押した「ページのメニュー」のボタンへ戻っている(メニューは閉じていて、画面の先頭へ落ちない)
    await expect(page.locator("[data-lp-page-menu]")).toBeFocused();
    await expect(page.locator("[data-lp-delete-page]")).toHaveCount(0);
    // 失敗のあと、保存の失敗の表示も出ず、もう一度消せる(通信が戻れば)
    failing = false;
    await page.locator("[data-lp-page-menu]").click();
    await page.locator("[data-lp-delete-page]").click();
    await page.waitForURL(/\/admin\/lp$/);
    expect(await exists(id)).toBe(false);
  });

  test("削除の通信が失敗しても、PC の幅(1280・700)では、一覧の行も設定画面も、ボタンと URL の位置・幅が動かない / 知らせは全部読める", async ({ page }) => {
    const id = await makePage("T2 位置", { published: true });
    const dialogs = watchDialogs(page);
    dialogs.answer(true);
    const MSG = "削除できませんでした。通信の状態を確かめて、もう一度お試しください。";
    // 削除の送信(POST)だけを、通信の失敗にする。一覧は /admin/lp へ、設定画面は /admin/lp/[id] へ送る
    let failing = false; // 道は付けたままにして、旗で切り替える(途中で道を外すと、通信の途中のものと重なることがある)
    const fail = async (route: Route) => (failing && route.request().method() === "POST" ? route.abort("failed") : route.fallback());
    const listUrl = (u: URL) => u.pathname === "/admin/lp";
    const detailUrl = (u: URL) => u.pathname === `/admin/lp/${id}`;
    type Rect = { x: number; y: number; width: number; height: number };
    const boxes = async (locs: ReturnType<Page["locator"]>[]): Promise<Rect[]> => {
      const out: Rect[] = [];
      for (const l of locs) out.push((await l.boundingBox())!);
      return out;
    };
    // 前後で、左端(x)・上端(y)・幅が 1px 以内で同じ
    const same = (a: Rect[], b: Rect[], what: string) => {
      expect(b.length).toBe(a.length);
      a.forEach((r, i) => {
        expect(Math.abs(b[i].x - r.x), `${what} #${i}: x`).toBeLessThanOrEqual(1);
        expect(Math.abs(b[i].y - r.y), `${what} #${i}: y`).toBeLessThanOrEqual(1);
        expect(Math.abs(b[i].width - r.width), `${what} #${i}: 幅`).toBeLessThanOrEqual(1);
      });
    };
    // 知らせが全部読める: 切れていない(文字が箱に収まる)/ 画面の中 / ほかのボタンに重ならない
    const readable = async (alert: ReturnType<Page["locator"]>, others: Rect[], w: number, what: string) => {
      await expect(alert).toHaveText(MSG);
      expect(await alert.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1), `${what}: 文が切れていない`).toBe(true);
      const a = (await alert.boundingBox())!;
      expect(a.x, `${what}: 左が画面の中`).toBeGreaterThanOrEqual(0);
      expect(a.x + a.width, `${what}: 右が画面の中`).toBeLessThanOrEqual(w);
      for (const o of others) {
        const hit = a.x < o.x + o.width && o.x < a.x + a.width && a.y < o.y + o.height && o.y < a.y + a.height;
        expect(hit, `${what}: ほかのボタンに重ならない`).toBe(false);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${what}: 横にはみ出さない`).toBe(true);
    };

    await page.route(listUrl, fail);
    await page.route(detailUrl, fail);
    for (const w of [1280, 700]) {
      // --- 一覧の行 ---
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto("/admin/lp");
      const r = row(page, "T2 位置");
      const ops = () => [r.getByRole("link", { name: "プレビュー" }), r.getByRole("link", { name: "公開・設定" }), r.getByRole("link", { name: "編集" }), deleteIn(page, "T2 位置")];
      const url = () => r.locator("p.truncate");
      await expect(deleteIn(page, "T2 位置")).toBeVisible();
      const opsBefore = await boxes(ops());
      const urlBefore = await boxes([url()]);
      failing = true;
      try {
        await deleteIn(page, "T2 位置").click();
        const alert = r.getByRole("alert");
        await expect(alert).toBeVisible();
        same(opsBefore, await boxes(ops()), `一覧 ${w}: ボタン`);
        same(urlBefore, await boxes([url()]), `一覧 ${w}: URL`);
        await readable(alert, await boxes(ops()), w, `一覧 ${w}`);
        // URL の文字が「…」で切れていない(前も後も、全部収まっている)
        expect(await url().evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `一覧 ${w}: URL が切れていない`).toBe(true);
        await expect(deleteIn(page, "T2 位置")).toBeFocused();
      } finally {
        failing = false;
      }

      // --- 設定画面 ---
      await page.goto(`/admin/lp/${id}`);
      const del = page.getByRole("button", { name: /削除/ });
      const others = () => [page.getByRole("button", { name: "ホームに指定" }), page.getByRole("button", { name: "非公開にする" }), page.getByRole("button", { name: "URL をコピー" })];
      await expect(del).toBeVisible();
      const detailBefore = await boxes([del, ...others()]);
      failing = true;
      try {
        await del.click();
        const alert = page.getByRole("alert").filter({ hasText: MSG });
        await expect(alert).toBeVisible();
        same(detailBefore, await boxes([del, ...others()]), `設定画面 ${w}: ボタン`);
        await readable(alert, await boxes([del, ...others()]), w, `設定画面 ${w}`);
        await expect(del).toBeFocused();
      } finally {
        failing = false;
      }
    }
  });

  test("編集画面の中で初めて公開した直後に「このページを削除」を押すと、確認の文に「ナビにも出ている」が出る", async ({ page }) => {
    // 公開すると、ナビの最後に自動で足される設定(終わりに、控えから元へ戻す)
    await writeSetting("lp-site", { nav: { kind: "pages", homeLabel: "ホーム", items: [], autoAdd: true } });
    const id = await makePage("T2 公開直後");
    const dialogs = watchDialogs(page);
    dialogs.answer(false);
    // 公開の返事から「画面の再描画のデータ」(サーバーが返す、開いているページの新しい中身)だけを抜く。
    // 公開の結果は返るが、画面を開いたときにサーバーが渡した「ナビでの名前」は、公開のあとも古い(= ナビに出ていない)ままになる。
    // 画面を開いたときの値で確認の文を作る作りだと、ここで「ナビにも出ている」が抜けて落ちる(直す前のコードで落ちることを確かめた)
    let stripped = 0;
    const editorUrl = (u: URL) => u.pathname === `/admin/lp-editor/${id}`;
    const strip = async (route: Route) => {
      if (route.request().method() !== "POST") return route.fallback();
      const res = await route.fetch();
      let body = await res.text();
      const headers = { ...res.headers() };
      delete headers["content-encoding"];
      delete headers["content-length"];
      delete headers["transfer-encoding"];
      if (body.includes('"inNav"')) {
        // 0 行目 = 結果の入れ物 + 新しい画面のデータ。新しい画面のデータを外し、「更新なし」の返事にする
        body = body.split("\n").map((l) => (l.startsWith("0:") ? '0:{"a":"$@1","i":false}' : l)).join("\n");
        delete headers["x-action-revalidated"];
        stripped++;
      }
      return route.fulfill({ status: res.status(), headers, body });
    };
    await page.goto(`/admin/lp-editor/${id}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    await page.route(editorUrl, strip);
    // 開いたときは下書き: ナビには出ていない
    await page.getByRole("button", { name: "公開する", exact: true }).click();
    await expect(page.getByRole("button", { name: "公開中", exact: true })).toBeVisible();
    expect(stripped, "公開の返事から、画面の再描画のデータを抜いた").toBe(1);
    await page.locator("[data-lp-page-menu]").click();
    await page.locator("[data-lp-delete-page]").click();
    await expect.poll(() => dialogs.seen.length).toBe(1);
    expect(dialogs.seen[0].message).toBe("「T2 公開直後」を削除しますか？\n公開中のページも見られなくなります。\nナビにも出ているページです。ナビからも外れます。\n元に戻せません。");
    expect(await exists(id)).toBe(true);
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
    // 幅 1280: 「···」は見えない(幅 640 未満では、やり直す・履歴・一覧が入るので誰にでも出る。そのとき削除の行は出ない = 下の B1 のテスト)
    await expect(page.locator("[data-lp-page-menu]")).toBeHidden();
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
    // 幅 640 未満では、札は帯に出さず、「···」の中の行(未入力・見本の文の一覧)にする(T3 B1)
    await expect(page.getByTestId("fix-tag")).toBeHidden();
    const over = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await over()).toBeLessThanOrEqual(0);
    const trigger = page.locator("[data-lp-page-menu]");
    const t = (await trigger.boundingBox())!;
    expect(t.x + t.width).toBeLessThanOrEqual(320);
    await trigger.click();
    const item = page.locator("[data-lp-delete-page]");
    await expect(item).toBeVisible();
    await expect(page.getByRole("menuitem", { name: /^未入力・見本の文の一覧/ })).toBeVisible();
    const b = (await item.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(320);
    expect(await over()).toBeLessThanOrEqual(0);
    dialogs.answer(false);
    await item.click(); // 隠れていれば、Playwright の click は失敗する
    await expect.poll(() => dialogs.seen.map((d) => d.type)).toEqual(["confirm"]);
    expect(await exists(id)).toBe(true);
  });

  test("320px: 公開したあとに内容を変えた状態(「変更を公開」)で、「未入力」の札が出ていても、編集画面が横にはみ出さない", async ({ page }) => {
    const id = await makePage("T2 とても長いページの名前でも帯がはみ出さないことを確かめる", { published: true, kind: "style", publishedKind: "input" });
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(`/admin/lp-editor/${id}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    const publish = page.getByRole("button", { name: "変更を公開", exact: true });
    await expect(publish).toBeVisible();
    await expect(page.getByTestId("fix-tag")).toBeHidden(); // 幅 640 未満: 札は「···」の中(T3 B1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    for (const loc of [publish, page.locator("[data-lp-page-menu]")]) {
      const b = (await loc.boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(320);
    }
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

// T3(まとめの直し B): 編集画面の上の帯(B1・B16・B17)
test.describe("上の帯(スマホ幅と、640〜1279)", () => {
  const LONG = "とても長いページの名前でも帯がはみ出さないことを確かめる";
  type State = { label: string; publish: string; opts: Parameters<typeof makePage>[1] };
  const STATES: State[] = [
    { label: "未公開(札あり)", publish: "公開する", opts: { kind: "style" } },
    { label: "公開中", publish: "公開中", opts: { published: true, kind: "style" } },
    { label: "公開したあとに変更", publish: "変更を公開", opts: { published: true, kind: "style", publishedKind: "input" } },
  ];
  const header = (page: Page) => page.locator("header").first();
  const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  /** 帯の中の、いま見えているボタン・リンクの大きさ */
  const visibleControls = (page: Page) =>
    header(page)
      .locator("button, a")
      .evaluateAll((els) =>
        els
          .map((e) => {
            const r = e.getBoundingClientRect();
            return { name: e.getAttribute("aria-label") ?? (e.textContent ?? "").trim(), x: r.x, w: r.width, h: r.height };
          })
          .filter((b) => b.w > 0 && b.h > 0),
      );

  for (const w of [320, 390]) {
    test(`B1(幅 ${w}): 帯の押せる所は全部 44px 以上・ページ名は 88px 以上・状態は 1 行・高さ 56・横にはみ出さない(3 つの状態)`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 700 });
      for (const s of STATES) {
        const id = await makePage(`B1 ${LONG}`, s.opts);
        await page.goto(`/admin/lp-editor/${id}`);
        await expect(page.locator("[data-lp-canvas]")).toBeVisible();
        const publish = page.getByRole("button", { name: s.publish, exact: true });
        await expect(publish, s.label).toBeVisible();
        expect(await noOverflow(page), `${s.label}: 横にはみ出さない`).toBeLessThanOrEqual(0);
        expect((await header(page).boundingBox())!.height, `${s.label}: 帯の高さ`).toBe(56);
        for (const b of await visibleControls(page)) {
          expect(b.w, `${s.label}: ${b.name} の幅`).toBeGreaterThanOrEqual(44);
          expect(b.h, `${s.label}: ${b.name} の高さ`).toBeGreaterThanOrEqual(44);
          expect(b.x + b.w, `${s.label}: ${b.name} が画面の中`).toBeLessThanOrEqual(w);
        }
        const name = (await header(page).locator("p.truncate").boundingBox())!;
        expect(name.width, `${s.label}: ページ名の幅`).toBeGreaterThanOrEqual(88);
        const status = (await header(page).locator("p[aria-live]").boundingBox())!;
        expect(status.height, `${s.label}: 状態は 1 行`).toBeLessThanOrEqual(14);
        // 札(幅 640 未満では帯に出さない)・「やり直す」・「履歴」も帯に無い
        await expect(page.getByTestId("fix-tag")).toBeHidden();
        await expect(header(page).getByRole("button", { name: "やり直す", exact: true })).toBeHidden();
        await expect(header(page).getByRole("button", { name: "履歴", exact: true })).toBeHidden();
      }
    });
  }

  test("B1(幅 390): 「···」の中の行は全部 44px 以上。「やり直す」「履歴」「未入力・見本の文の一覧」「このページを削除」が働く", async ({ page }) => {
    const id = await makePage("B1 メニュー", { kind: "style" });
    const dialogs = watchDialogs(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/admin/lp-editor/${id}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    const trigger = page.locator("[data-lp-page-menu]");
    const items = page.getByRole("menuitem");
    await trigger.click();
    await expect(items.filter({ hasText: "やり直す" })).toBeDisabled(); // やり直すものが無い
    await expect(items.filter({ hasText: "履歴" })).toBeVisible();
    await expect(items.filter({ hasText: "未入力・見本の文の一覧" })).toBeVisible();
    await expect(items.filter({ hasText: "このページを削除" })).toBeVisible();
    for (const it of await items.all()) {
      const b = (await it.boundingBox())!;
      expect(b.height, await it.innerText()).toBeGreaterThanOrEqual(44);
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(390);
    }
    // 一覧
    await items.filter({ hasText: "未入力・見本の文の一覧" }).click();
    await expect(items).toHaveCount(0); // 項目を選ぶと閉じる
    await expect(page.locator("[data-fix-list-title]")).toBeFocused(); // 開いたあと、編集画面は見出しへフォーカスを移す(その前に次の操作をしない)
    // 履歴
    await trigger.click();
    await items.filter({ hasText: "履歴" }).click();
    await expect(page.getByRole("heading", { name: "履歴", level: 2 })).toBeVisible();
    await page.getByRole("button", { name: "履歴を閉じる" }).click();
    // やり直す: 1 つ編集して、元に戻す → メニューの「やり直す」で戻る
    await field(page, "見出しを入力").click();
    await page.keyboard.press("End");
    await page.keyboard.type("です");
    const undo = page.getByRole("button", { name: "元に戻す", exact: true });
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect(undo).toBeDisabled();
    await trigger.click();
    await expect(items.filter({ hasText: "やり直す" })).toBeEnabled();
    await items.filter({ hasText: "やり直す" }).click();
    await expect(undo).toBeEnabled();
    await trigger.click();
    await expect(items.filter({ hasText: "やり直す" })).toBeDisabled();
    // 削除は、いままでどおり確認が出る(やめると何も変わらない)
    dialogs.answer(false);
    await items.filter({ hasText: "このページを削除" }).click();
    await expect.poll(() => dialogs.seen.map((d) => d.type)).toEqual(["confirm"]);
    expect(await exists(id)).toBe(true);
  });

  test("B1(幅 390): 公開の権限がない人にも「···」が出る(やり直す・履歴・一覧)。削除の行は出ない", async ({ page }) => {
    const id = await makePage("B1 権限", { kind: "style" });
    const staff = process.env.BROWSER_TEST_STAFF_PASSWORD;
    expect(staff, "スタッフ用のパスワードが渡されている").toBeTruthy();
    await writeSetting("permissions", { staffCanEditLp: true, staffCanPublishLp: false });
    try {
      await page.context().clearCookies();
      await page.goto("/admin/login");
      await page.getByLabel("パスワード").fill(staff!);
      await page.getByRole("button", { name: "ログイン" }).click();
      await page.waitForURL((u) => !u.pathname.endsWith("/admin/login"));
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/admin/lp-editor/${id}`);
      await expect(page.locator("[data-lp-canvas]")).toBeVisible();
      await page.locator("[data-lp-page-menu]").click();
      await expect(page.getByRole("menuitem", { name: /履歴/ })).toBeVisible();
      await expect(page.getByRole("menuitem", { name: /未入力・見本の文の一覧/ })).toBeVisible();
      await expect(page.locator("[data-lp-delete-page]")).toHaveCount(0);
      // 幅 1280 では、権限のない人に「···」は要らない(帯に、やり直す・履歴・札が出ている)
      await page.setViewportSize({ width: 1280, height: 800 });
      await expect(page.locator("[data-lp-page-menu]")).toBeHidden();
      await expect(header(page).getByRole("button", { name: "やり直す", exact: true })).toBeVisible();
    } finally {
      await writeSetting("permissions", { staffCanEditLp: true, staffCanPublishLp: true });
      await page.context().clearCookies();
    }
  });

  test("B1(幅 320): 保存に失敗すると、帯には短い文だけ(1 行・名前は 88px 以上)・「···」に赤い点・メニューの「もう一度保存」で保存できる", async ({ page }) => {
    const id = await makePage(`B1 ${LONG}`, { kind: "style" });
    await page.setViewportSize({ width: 320, height: 700 });
    let failing = true;
    await page.route(/\/admin\/lp-editor\//, async (route) => {
      const req = route.request();
      if (failing && req.method() === "POST" && (req.postData() ?? "").includes('"sections"')) return route.abort("failed");
      return route.fallback();
    });
    await page.goto(`/admin/lp-editor/${id}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    await field(page, "見出しを入力").click();
    await page.keyboard.press("End");
    await page.keyboard.type("です");
    await expect(page.getByTestId("menu-save-error-dot")).toBeVisible();
    expect(await noOverflow(page)).toBeLessThanOrEqual(0);
    expect((await header(page).boundingBox())!.height).toBe(56);
    expect((await header(page).locator("p.truncate").boundingBox())!.width).toBeGreaterThanOrEqual(88);
    expect((await header(page).locator("p[aria-live]").boundingBox())!.height).toBeLessThanOrEqual(14);
    await expect(header(page).getByRole("button", { name: "もう一度保存" })).toBeHidden(); // 帯には出さない
    for (const b of await visibleControls(page)) {
      expect(b.h, b.name).toBeGreaterThanOrEqual(44);
      expect(b.x + b.w, b.name).toBeLessThanOrEqual(320);
    }
    // メニューの中から、もう一度保存
    failing = false;
    await page.locator("[data-lp-page-menu]").click();
    const retry = page.getByRole("menuitem", { name: "もう一度保存" });
    expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await retry.click();
    await expect(page.getByTestId("menu-save-error-dot")).toHaveCount(0);
    await expect(header(page).getByText("下書きに保存済み")).toBeVisible();
  });

  /**
   * 保存を失敗させて(POST の送信を止める)、見出しを 1 字足す。失敗の状態になるまで待つ。
   * 失敗をやめる切り替え(stopFailing)を返す。道は付けたままにして、旗で切り替える(途中で外すと、通信の途中のものと重なって「Route is already handled」になることがある)
   */
  async function failSave(page: Page, id: number): Promise<() => void> {
    let failing = true;
    await page.route(/\/admin\/lp-editor\//, async (route) => {
      const req = route.request();
      if (failing && req.method() === "POST" && (req.postData() ?? "").includes('"sections"')) return route.abort("failed");
      return route.fallback();
    });
    await page.goto(`/admin/lp-editor/${id}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    await field(page, "見出しを入力").click();
    await page.keyboard.press("End");
    await page.keyboard.type("です");
    await expect(page.locator("header p[aria-live]")).toContainText("保存できません");
    return () => {
      failing = false;
    };
  }
  const FULL_ERROR = "保存できませんでした。通信の状態を確かめてください";
  const PUBLISH_LABELS: { publish: string; opts: Parameters<typeof makePage>[1] }[] = [
    { publish: "公開する", opts: { kind: "style" } },
    { publish: "変更を公開", opts: { published: true, kind: "style", publishedKind: "input" } },
  ];

  for (const w of [320, 390]) {
    for (const s of PUBLISH_LABELS) {
      test(`F1(幅 ${w}・「${s.publish}」): 保存に失敗しても、帯の文は切れずに 1 行 / 理由の全部は「···」の中の「もう一度保存」の上にあり、読み上げにも届く`, async ({ page }) => {
        const id = await makePage(`F1 ${LONG}`, s.opts);
        await page.setViewportSize({ width: w, height: 700 });
        const stopFailing = await failSave(page, id);
        await expect(page.getByTestId("menu-save-error-dot")).toBeVisible();
        // 帯に見えている文(読み上げ専用の 1px の箱は除く)は、どれも切れていない
        const shown = await header(page)
          .locator("p[aria-live] span")
          .evaluateAll((els) =>
            els
              .map((e) => ({ text: (e.textContent ?? "").trim(), w: e.getBoundingClientRect().width, scroll: (e as HTMLElement).scrollWidth, client: (e as HTMLElement).clientWidth }))
              .filter((x) => x.w > 4 && x.text),
          );
        expect(shown.length, "見えている文").toBeGreaterThan(0);
        for (const x of shown) {
          expect(x.scroll, `${x.text}: 切れていない(scrollWidth ≦ clientWidth)`).toBeLessThanOrEqual(x.client);
          expect(x.text, "「…」を含まない").not.toContain("…");
        }
        expect(shown.map((x) => x.text).filter((t) => t.includes("保存")), "帯に出す文は、短い決まった文").toEqual(["保存できません"]);
        // 読み上げ(アクセシブルな文)には、全部の理由が届く
        expect(await header(page).locator("p[aria-live]").evaluate((e) => (e as HTMLElement).innerText + "|" + e.textContent)).toContain(FULL_ERROR);
        // 全文を持つ箱(save-error-text)は、その親をたどっても、読み上げから隠されていない(aria-hidden="true"・display:none・visibility:hidden・hidden が無い)
        const full = header(page).getByTestId("save-error-text");
        await expect(full).toHaveText(FULL_ERROR);
        const hidden = await full.evaluate((el) => {
          const found: string[] = [];
          for (let n: Element | null = el; n; n = n.parentElement) {
            const cs = getComputedStyle(n);
            const name = `${n.tagName.toLowerCase()}${n.getAttribute("data-testid") ? `[${n.getAttribute("data-testid")}]` : ""}`;
            if (n.getAttribute("aria-hidden") === "true") found.push(`${name}: aria-hidden="true"`);
            if (cs.display === "none") found.push(`${name}: display:none`);
            if (cs.visibility === "hidden") found.push(`${name}: visibility:hidden`);
            if (n.hasAttribute("hidden")) found.push(`${name}: hidden`);
          }
          return found;
        });
        expect(hidden, "全部の理由の文の箱とその親が、読み上げから隠されていない").toEqual([]);
        expect(await noOverflow(page)).toBeLessThanOrEqual(0);
        expect((await header(page).boundingBox())!.height).toBe(56);
        expect((await header(page).locator("p.truncate").boundingBox())!.width).toBeGreaterThanOrEqual(88);
        expect((await header(page).locator("p[aria-live]").boundingBox())!.height).toBeLessThanOrEqual(14);
        await expect(header(page).getByRole("button", { name: s.publish, exact: true })).toBeVisible();
        for (const b of await visibleControls(page)) expect(b.x + b.w, b.name).toBeLessThanOrEqual(w);
        // 「···」の中: 理由の全部の文が「もう一度保存」のすぐ上。押すと保存をやり直す
        stopFailing();
        await page.locator("[data-lp-page-menu]").click();
        const reason = page.getByTestId("menu-save-error-reason");
        await expect(reason).toHaveText(FULL_ERROR);
        const retry = page.getByRole("menuitem", { name: "もう一度保存" });
        const rb = (await reason.boundingBox())!;
        const tb = (await retry.boundingBox())!;
        expect(rb.y + rb.height, "理由は「もう一度保存」の上").toBeLessThanOrEqual(tb.y + 1);
        expect(tb.y - (rb.y + rb.height), "すぐ上(すき間 8px 以内)").toBeLessThanOrEqual(8);
        expect(rb.x + rb.width, "メニューからはみ出さない").toBeLessThanOrEqual(w);
        await retry.click();
        await expect(page.getByTestId("menu-save-error-dot")).toHaveCount(0);
        await expect(header(page).getByText("下書きに保存済み")).toBeVisible();
      });
    }
  }

  test("F5(幅 390): メニューの「もう一度保存」にも、ほかの行と同じ大きさのアイコンがある(行の高さは 44px)", async ({ page }) => {
    const id = await makePage("F5 アイコン", { kind: "style" });
    await page.setViewportSize({ width: 390, height: 844 });
    await failSave(page, id);
    await page.locator("[data-lp-page-menu]").click();
    const size = (name: string) =>
      page
        .getByRole("menuitem", { name })
        .locator("svg")
        .evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
    const retry = await size("もう一度保存");
    expect(retry.length, "アイコンが 1 つ").toBe(1);
    expect(retry[0]).toEqual((await size("やり直す"))[0]);
    expect((await page.getByRole("menuitem", { name: "もう一度保存" }).boundingBox())!.height).toBe(44);
  });

  test("F3: 保存に失敗した状態でも、幅 640〜1279 で「スマホ」は 1 行・横にはみ出さず・「もう一度保存」「変更を公開」「···」は画面の中", async ({ page }) => {
    const id = await makePage(`F3 ${LONG}`, { published: true, kind: "style", publishedKind: "input" });
    await page.setViewportSize({ width: 1024, height: 800 });
    await failSave(page, id);
    for (const w of [1024, 768, 640, 1100, 1279]) {
      await page.setViewportSize({ width: w, height: 800 });
      expect(await noOverflow(page), `幅 ${w}: 横にはみ出さない`).toBeLessThanOrEqual(0);
      const sp = page.getByRole("button", { name: "スマホ", exact: true });
      const lines = await sp.evaluate((e) => {
        // 文字だけの行の数(アイコンの箱は数えない)
        const tops = new Set<number>();
        const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const rg = document.createRange();
          rg.selectNodeContents(n);
          for (const r of Array.from(rg.getClientRects())) if (r.width > 0) tops.add(Math.round(r.top));
        }
        return tops.size;
      });
      expect(lines, `幅 ${w}: 「スマホ」は 1 行`).toBe(1);
      for (const name of ["もう一度保存", "変更を公開", "ページのメニュー"]) {
        const b = (await header(page).getByRole("button", { name, exact: true }).boundingBox())!;
        expect(b.x, `幅 ${w}: ${name} が画面の中(左)`).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width, `幅 ${w}: ${name} が画面の中(右)`).toBeLessThanOrEqual(w);
      }
      expect((await header(page).boundingBox())!.height, `幅 ${w}: 帯の高さ`).toBe(56);
    }
  });

  test("B16: 幅 640〜1279 でも、「変更を公開」+ 札(未入力と見本の文)+ 「···」が、帯の中に収まって横にはみ出さない / 640 以上では「やり直す」「履歴」が帯に残る", async ({ page }) => {
    const id = await makePage(`B16 ${LONG}`, { published: true, kind: "style", publishedKind: "input" });
    await page.goto(`/admin/lp-editor/${id}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    for (const w of [640, 700, 768, 800, 900, 1023, 1024, 1100, 1279, 1280]) {
      await page.setViewportSize({ width: w, height: 800 });
      await expect(page.getByRole("button", { name: "変更を公開", exact: true })).toBeVisible();
      await expect(page.getByTestId("fix-tag")).toBeVisible();
      expect(await noOverflow(page), `幅 ${w}: 横にはみ出さない`).toBeLessThanOrEqual(0);
      for (const b of await visibleControls(page)) expect(b.x + b.w, `幅 ${w}: ${b.name} が画面の中`).toBeLessThanOrEqual(w);
      const h = await header(page).boundingBox();
      expect(h!.height).toBe(56);
      await expect(header(page).getByRole("button", { name: "やり直す", exact: true })).toBeVisible();
      await expect(header(page).getByRole("button", { name: "履歴", exact: true })).toBeVisible();
      // 「···」の中は、削除だけ(帯にあるものを重ねて入れない)
      await page.locator("[data-lp-page-menu]").click();
      await expect(page.getByRole("menuitem")).toHaveCount(1);
      await expect(page.locator("[data-lp-delete-page]")).toBeVisible();
      await page.keyboard.press("Escape");
    }
  });

  for (const w of [1280, 390]) {
    test(`B17(幅 ${w}): 「···」の中でキーボードの Tab を進めて外へ出ると、メニューが閉じる`, async ({ page }) => {
      const id = await makePage("B17 Tab", { kind: "style" });
      await page.setViewportSize({ width: w, height: 800 });
      await page.goto(`/admin/lp-editor/${id}`);
      await expect(page.locator("[data-lp-canvas]")).toBeVisible();
      const trigger = page.locator("[data-lp-page-menu]");
      await trigger.focus();
      await page.keyboard.press("Enter");
      await expect(trigger).toHaveAttribute("aria-expanded", "true");
      // 最後の行(削除)まで ↓ で進み、もう 1 回 Tab で外へ
      const last = page.locator("[data-lp-delete-page]");
      for (let i = 0; i < 6 && !(await last.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("ArrowDown");
      await expect(last).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(trigger).toHaveAttribute("aria-expanded", "false");
      await expect(page.getByRole("menuitem")).toHaveCount(0);
    });
  }
});
