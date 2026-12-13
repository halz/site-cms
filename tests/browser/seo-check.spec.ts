// 検索での見つかりやすさ(P9b)を、本物の Chromium で確かめる:
//  ・ページの詳細のカード / 編集画面のパネル / 一覧の札 / 公開後の知らせ の 4 か所で、「あと N 件」の N が同じ
//  ・「直す」の動き(欄へ移ってフォーカス・追加パネル・設定の画面へ ?from= つきで行き、戻る札で戻る・gbp のダイアログ)
//  ・?from= は決まった形(lp-数字・lpd-数字)だけ。ほかは戻る札を出さない
//  ・権限(公開できない人は、gbp の記録を残せない)・幅 390 でのはみ出しと 44px・明るい/暗い両方の文字の対比
//  ・写真の説明の欄(80 文字まで)
// 触る設定(shop・lp・lp-site・lp-share-image・permissions。key の一覧は settings-baseline.ts)は、あったか・値まで控えて、終わりに(途中で失敗しても)元へ戻す。作るページ(URL 名 p9b-a・p9b-b)は、作ったときの id だけを消す(前方一致のまとめ消しはしない。同じ URL 名が既にあれば、上書きも削除もせず、はっきり失敗する)。
// 共有のホーム用ページ(input)は触らない。外へは通信しない
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Locator, Page } from "@playwright/test";
import { contrast } from "@/lp/core/color";
import { normalizeLpDoc } from "@/lp/core/doc";
import { expect, openDb, test, waitSaved } from "./fixtures";
import { PIXEL_URL } from "./pixel";
import { readSetting, restoreSetting, restoreSteps, SEO_CHECK_SETTING_KEYS, type SavedSetting, takeBaseline, writeSetting } from "./settings-baseline";
import { runAll } from "./teardown";

const SHOTS = process.env.P9B_SHOTS ?? "";
const shot = async (page: Page, name: string, full = true) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, name), fullPage: full });
};

/** 画面全体ではなく、見せたいところだけを撮る(管理画面は中の枠が動くので、全体の撮影は欠けやすい) */
const shotEl = async (el: Locator, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await el.screenshot({ path: join(SHOTS, name) });
};

/** 明るい/暗いを切り替え、色の変わる動き(transition)が終わってから返す(途中の色を測らないため) */
const setTheme = async (page: Page, theme: string) => {
  await page.evaluate(async (t) => {
    document.documentElement.dataset.theme = t;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  }, theme);
};

const KEYS = SEO_CHECK_SETTING_KEYS;
let baseline: Record<(typeof KEYS)[number], SavedSetting> | null = null;
const createdIds: number[] = [];
const ID: { a: number; b: number } = { a: 0, b: 0 };

async function insertPage(slug: string, title: string, doc: object, published: boolean): Promise<number> {
  const c = await openDb();
  try {
    const taken = await c.execute({ sql: "select id from lp_pages where slug = ?", args: [slug] });
    if (taken.rows.length) throw new Error(`URL 名「${slug}」のページが、すでにある。上書きも削除もしない(前の実行が途中で止まったのなら、そのページを手で消す)`);
    const r = await c.execute({
      sql: "insert into lp_pages (title, slug, is_home, draft, published, published_at, updated_at) values (?, ?, 0, ?, ?, ?, ?)",
      args: [title, slug, JSON.stringify(doc), published ? JSON.stringify(doc) : null, published ? "2026-03-04T05:06:07.000Z" : null, new Date().toISOString()],
    });
    const id = Number(r.lastInsertRowid);
    createdIds.push(id);
    return id;
  } finally {
    c.close();
  }
}
async function setDraft(id: number, doc: object) {
  const c = await openDb();
  try {
    await c.execute({ sql: "update lp_pages set draft = ? where id = ?", args: [JSON.stringify(doc), id] });
  } finally {
    c.close();
  }
}

const IMG = (alt = "", caption = "") => ({ src: PIXEL_URL, caption, alt });
/** ページ A: 見出しが空・写真 2 枚に説明なし・FAQ なし(要改善が多い) */
const docA = () =>
  normalizeLpDoc({
    meta: { title: "", description: "" },
    sections: [
      { id: "h1", type: "hero", props: { title: "" } },
      { id: "g1", type: "gallery", props: { heading: "ギャラリー", images: [IMG(), IMG()] } },
    ],
  });
/** ページ B: 見出しも説明もそろった短いページ */
const docB = () =>
  normalizeLpDoc({
    meta: { title: "p9b 別のページ | テスト美容室", description: "テスト美容室のメニューのページです。カット・カラー・パーマの料金と、所要時間の目安をご案内します。はじめての方もどうぞ。" },
    sections: [{ id: "h1", type: "hero", props: { title: "メニューと料金" } }],
  });

test.beforeAll(async () => {
  const c = await openDb();
  try {
    for (const slug of ["p9b-a", "p9b-b"]) {
      const taken = await c.execute({ sql: "select id from lp_pages where slug = ?", args: [slug] });
      if (taken.rows.length) throw new Error(`URL 名「${slug}」のページが、すでにある。上書きも削除もしない(前の実行が途中で止まったのなら、そのページを手で消す)`);
    }
  } finally {
    c.close();
  }
  // 書くかもしれない設定の key を全部、あったか・値まで控える(終わりに必ず戻す。key の一覧と理由は settings-baseline.ts)
  const base = await takeBaseline(KEYS);
  baseline = base;
  const shop = base.shop.value ? (JSON.parse(base.shop.value) as object) : {};
  await writeSetting("shop", { ...shop, shopName: "テスト美容室", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" });
  const lp = base.lp.value ? (JSON.parse(base.lp.value) as Record<string, unknown>) : {};
  const { gbpCheck: _g, ...rest } = lp;
  void _g;
  await writeSetting("lp", { ...rest, indexable: true, googleVerification: "", bingVerification: "" });
  await writeSetting("permissions", { staffCanEditLp: true, staffCanPublishLp: true });
  ID.a = await insertPage("p9b-a", "p9b ページ A", docA(), false);
  ID.b = await insertPage("p9b-b", "p9b 別のページ", docB(), true);
});

test.afterAll(async () => {
  await runAll([
    [
      "作ったページの削除",
      async () => {
        const c = await openDb();
        try {
          for (const id of createdIds) {
            await c.execute({ sql: "delete from lp_page_versions where page_id = ?", args: [id] });
            await c.execute({ sql: "delete from lp_assets where page_id = ?", args: [id] });
            await c.execute({ sql: "delete from lp_pages where id = ?", args: [id] });
          }
        } finally {
          c.close();
        }
      },
    ],
    ...restoreSteps(KEYS, () => baseline),
  ]);
});

/** カードの「あと N 件」(要改善の行の数) */
const openCount = async (page: Page) => page.locator("[data-seo-card] [data-seo-item][data-ok='0']").count();
const idsOf = async (page: Page, scope: string, ok: "0" | "1") => page.locator(`${scope} [data-seo-item][data-ok='${ok}']`).evaluateAll((els) => els.map((e) => e.getAttribute("data-seo-item")));

test.describe("詳細のカード", () => {
  test("14 項目(Godmode)・並び・要改善が先に出る・直す人に合わせた表示", async ({ page }) => {
    await page.goto(`/admin/lp/${ID.a}`);
    const card = page.locator("section#seo[data-seo-card]");
    await expect(card).toBeVisible();
    // 「公開」のカードと「基本の設定」の間
    const heads = await page.locator("main h2, main .section-title").allTextContents();
    const at = (t: RegExp) => heads.findIndex((h) => t.test(h));
    expect(at(/検索での見つかりやすさ/)).toBeGreaterThan(-1);
    expect(at(/基本の設定/)).toBeGreaterThan(at(/検索での見つかりやすさ/));
    const open = await idsOf(page, "[data-seo-card]", "0");
    const good = await page.locator("[data-seo-card] [data-seo-good] [data-seo-item]").count();
    expect(open.length + good).toBe(14);
    for (const id of ["headline", "alt", "faq", "gbp"]) expect(open, `${id} は要改善`).toContain(id);
    for (const id of ["nap", "index"]) expect(await idsOf(page, "[data-seo-card] [data-seo-good]", "1"), `${id} は良い`).toContain(id);
    await expect(page.locator("[data-seo-card] [data-seo-summary]")).toContainText(`あと ${open.length} 件で整います`);
    // 「SEO」「OGP」「alt」などの専門の言葉を出さない・点数や順位の言葉を出さない
    const text = (await card.innerText()).replace(/\s+/g, " ");
    for (const w of ["SEO", "OGP", "alt", "クローラー", "順位", "アクセス数が増"]) expect(text, w).not.toContain(w);
    // K8: SNS の行の言葉(まだ登録していないとき)。シェア画像の言葉は、画像に描けない店名のときだけ出るので単体テストで確かめる
    const sns = page.locator("[data-seo-card] [data-seo-item='sns']");
    await expect(sns).toContainText("SNS のアカウントが登録されていません。登録すると、ページの下や、検索への情報にも使われます。");
    await shotEl(sns, "k8-sns-row.png");
    await shot(page, "card-1280.png");
  });

  test("幅 390: 横にはみ出さない・押せるものは 44px 以上・(良い項目は閉じている)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/admin/lp/${ID.a}`);
    const card = page.locator("section#seo[data-seo-card]");
    await expect(card).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const small = await card.locator("a, button, summary").evaluateAll((els) =>
      els
        .filter((e) => (e as HTMLElement).offsetParent !== null)
        .map((e) => ({ t: (e.textContent ?? "").trim().slice(0, 20), h: e.getBoundingClientRect().height }))
        .filter((x) => x.h < 43.5),
    );
    expect(small, "44px 未満の押すもの").toEqual([]);
    await expect(card.locator("[data-seo-good]")).not.toHaveAttribute("open", "");
    await shot(page, "card-390.png");
  });

  test("一覧の札: 詳細のカードと同じ N・詳細の #seo へのリンク", async ({ page }) => {
    await page.goto(`/admin/lp/${ID.a}`);
    const n = await openCount(page);
    await page.goto("/admin/lp");
    const badge = page.locator(`[data-seo-badge][href="/admin/lp/${ID.a}#seo"]`);
    await expect(badge).toBeVisible();
    await expect(badge).toContainText(`検索: 要改善 ${n}`);
    expect((await badge.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    await shot(page, "list-badge-1280.png", false);
    await badge.click();
    await expect(page).toHaveURL(new RegExp(`/admin/lp/${ID.a}#seo$`));
    await expect(page.locator("section#seo")).toBeInViewport();
  });

  test("カードの「タイトルを直す」: 下の欄へ移って 3 秒囲む(画面は動かさず)", async ({ page }) => {
    // ページ B にもタイトル等がそろっているので、A のタイトル(空 = ページ名+店名)で要改善かを見る
    await page.goto(`/admin/lp/${ID.a}`);
    const title = page.locator("[data-seo-card] [data-seo-item='title']");
    if ((await title.getAttribute("data-ok")) === "0") {
      await title.locator("[data-seo-fix='title']").click();
      await expect(page.locator("#metaTitle")).toBeFocused();
      await expect(page.locator("#metaTitle")).toHaveClass(/seo-hl/);
      await expect(page.locator("#metaTitle")).not.toHaveClass(/seo-hl/, { timeout: 8_000 });
    } else {
      await expect(title.locator("[data-seo-fix]")).toHaveCount(0);
    }
  });
});

test.describe("編集画面のパネルと 4 か所の N", () => {
  test("行 → パネル → 欄で直す → 300ms 後に数え直す。保存すると、カード・一覧の N も同じになる", async ({ page }) => {
    await page.goto(`/admin/lp/${ID.a}`);
    const nCard = await openCount(page);
    await page.goto(`/admin/lp-editor/${ID.a}`);
    const row = page.locator("[data-open-seo]");
    await expect(row).toBeVisible();
    await expect(row).toHaveAttribute("data-seo-open-count", String(nCard));
    await expect(row).toContainText(`あと ${nCard} 件`);
    expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    await row.click();
    const panel = page.locator("[data-seo-panel]");
    await expect(panel).toBeVisible();
    await expect(panel.locator("[data-seo-summary]")).toContainText(`あと ${nCard} 件で整います`);
    expect(await panel.locator("[data-seo-item][data-ok='0']").count()).toBe(nCard);
    await shot(page, "panel-1280.png", false);

    // タイトルをその場で直す(お店の名前が入っていないタイトル → 入れる)
    const titleInput = panel.locator("#lp-seo-title");
    if (await titleInput.count()) {
      await titleInput.fill("p9b ページ A | テスト美容室");
      await expect(panel.locator("[data-seo-item='title']")).toHaveAttribute("data-ok", "1"); // 数え直しを、状態の変化で待つ
      await expect(panel.locator("[data-seo-summary]")).toContainText(`あと ${nCard - 1} 件で整います`);
      await expect(page.locator("[data-open-seo]")).toHaveAttribute("data-seo-open-count", String(nCard - 1));
      await expect(titleInput).toBeFocused(); // 直し終えても、欄は消えず、フォーカスも外れない
      await waitSaved(page);
      await page.goto(`/admin/lp/${ID.a}`);
      expect(await openCount(page)).toBe(nCard - 1);
      await page.goto("/admin/lp");
      await expect(page.locator(`[data-seo-badge][href="/admin/lp/${ID.a}#seo"]`)).toContainText(`検索: 要改善 ${nCard - 1}`);
      // 元の下書きに戻す(以降のテストの前提)
      await setDraft(ID.a, docA());
    }
  });

  test("幅 390: パネルの行・ボタンは 44px 以上で、横にはみ出さない", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/admin/lp-editor/${ID.a}`);
    await page.locator("[data-open-seo]").click();
    const panel = page.locator("[data-seo-panel]");
    await expect(panel).toBeVisible();
    const small = await panel.locator("a, button, summary").evaluateAll((els) =>
      els
        .filter((e) => (e as HTMLElement).offsetParent !== null)
        .map((e) => ({ t: (e.textContent ?? "").trim().slice(0, 20), h: e.getBoundingClientRect().height }))
        .filter((x) => x.h < 43.5),
    );
    expect(small, "44px 未満の押すもの").toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shot(page, "panel-390.png", false);
  });

  /** ページ A を「まだ公開していない・公開の履歴もない」に戻す(最初の公開をもう一度できるように) */
  const resetPublishA = async () => {
    const c = await openDb();
    try {
      await c.execute({ sql: "delete from lp_page_versions where page_id = ?", args: [ID.a] });
      await c.execute({ sql: "update lp_pages set published = null, published_at = null where id = ?", args: [ID.a] });
    } finally {
      c.close();
    }
  };
  /** 知らせの 2 行目・ボタンの大きさ・長さを確かめる */
  const checkNotice = async (page: Page, n: number, buttons: string[], minMs: number) => {
    const notice = page.locator("[data-lp-notice]");
    await expect(notice).toContainText(`検索の確認: 要改善 ${n} 件`);
    const lines = ((await notice.locator("> span").textContent()) ?? "").split("\n");
    expect(lines, "知らせは 2 行(1 行目: 公開したこと / 2 行目: 検索の確認)").toHaveLength(2);
    expect(lines[1]).toBe(`検索の確認: 要改善 ${n} 件`);
    expect(Number(await notice.getAttribute("data-notice-ms")), "検索の行があるときは 8 秒以上").toBeGreaterThanOrEqual(minMs);
    for (const b of buttons) {
      const box = await notice.getByRole("button", { name: b, exact: true }).boundingBox();
      expect(box, `「${b}」のボタン`).not.toBeNull();
      expect(box!.height, `「${b}」の高さ`).toBeGreaterThanOrEqual(43.5);
    }
    const nb = (await notice.boundingBox())!;
    const vw = page.viewportSize()!.width;
    expect(nb.x, "知らせが左にはみ出さない").toBeGreaterThanOrEqual(0);
    expect(nb.x + nb.width, "知らせが右にはみ出さない").toBeLessThanOrEqual(vw + 0.5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "横にスクロールしない").toBe(true);
    return notice;
  };

  test("公開したあとの知らせ: 最初の公開で共通のナビ・フッターができる分岐でも「見る」が出る・2 行・15 秒(K2)", async ({ page }) => {
    // 共通のナビ・フッター(lp-site)が無く、A が最初の公開で、B がもう公開中 → 公開すると lp-site ができる分岐(終わりの復元は afterAll)
    await resetPublishA();
    await restoreSetting("lp-site", { had: false, value: null });
    try {
      await page.goto(`/admin/lp-editor/${ID.a}`);
      await expect(page.locator("[data-open-seo]")).toBeVisible();
      const n = Number(await page.locator("[data-open-seo]").getAttribute("data-seo-open-count"));
      expect(n).toBeGreaterThan(0);
      await page.getByRole("button", { name: "公開する" }).first().click();
      await page.getByTestId("publish-check").getByRole("button", { name: "このまま公開する" }).click(); // ページ A はキャッチコピーが未入力なので、公開の前の確認が出る(P11a)
      const notice = await checkNotice(page, n, ["ナビ・フッターを開く", "見る"], 15000);
      await expect(notice).toContainText("共通");
      expect((await readSetting("lp-site")).had, "この分岐では lp-site ができている").toBe(true);
      expect(await notice.getAttribute("data-notice-ms")).toBe("15000");
      await shotEl(notice, "notice-shared-nav-1280.png");
      // 幅 390: 同じ知らせが、はみ出さず、ボタンが 44px 以上
      await page.setViewportSize({ width: 390, height: 844 });
      await checkNotice(page, n, ["ナビ・フッターを開く", "見る"], 15000);
      await shotEl(page.locator("[data-lp-notice]"), "notice-shared-nav-390.png");
      await page.locator("[data-lp-notice]").getByRole("button", { name: "見る", exact: true }).click();
      await expect(page.locator("[data-seo-panel]")).toBeVisible();
      await expect(page.locator("[data-lp-notice]")).toHaveCount(0);
    } finally {
      await resetPublishA();
    }
  });

  test("公開したあとの知らせに「検索の確認: 要改善 N 件」・「見る」(公開は止めない)", async ({ page }) => {
    await resetPublishA();
    try {
      await page.goto(`/admin/lp-editor/${ID.a}`);
      await expect(page.locator("[data-open-seo]")).toBeVisible();
      const n = Number(await page.locator("[data-open-seo]").getAttribute("data-seo-open-count"));
      expect(n).toBeGreaterThan(0);
      await page.getByRole("button", { name: "公開する" }).first().click();
      await page.getByTestId("publish-check").getByRole("button", { name: "このまま公開する" }).click(); // ページ A はキャッチコピーが未入力なので、公開の前の確認が出る(P11a)
      const notice = await checkNotice(page, n, ["見る"], 8000);
      await shotEl(notice, "notice-publish-1280.png");
      await notice.getByRole("button", { name: "見る", exact: true }).click();
      await expect(page.locator("[data-seo-panel]")).toBeVisible();
      // 公開は済んでいる(詳細のカードが読む N は、公開しても同じ)
      await page.goto(`/admin/lp/${ID.a}`);
      expect(await openCount(page)).toBe(n);
    } finally {
      await resetPublishA();
    }
  });
});

test.describe("「直す」の動き", () => {
  test("見出し: 欄へ移ってフォーカス・戻る札・Esc でパネルへ", async ({ page }) => {
    await page.goto(`/admin/lp-editor/${ID.a}`);
    await page.locator("[data-open-seo]").click();
    await page.locator("[data-seo-panel] [data-seo-fix='headline']").click();
    await expect(page.locator("#lp-field-h1-title")).toBeFocused();
    await expect(page.locator("[data-seo-return]")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-seo-panel]")).toBeVisible();
    await expect(page.locator("[data-seo-return]")).toHaveCount(0);
  });

  test("写真の説明: 最初の写真の説明の欄へ・上限 80 は「文字」単位(𠮷・絵文字も 1 字)・保存して読み直しても同じ(K1)", async ({ page }) => {
    await page.goto(`/admin/lp-editor/${ID.a}`);
    await page.locator("[data-open-seo]").click();
    await page.locator("[data-seo-panel] [data-seo-fix='alt']").click();
    const input = page.locator("#lp-field-g1-images\\.0\\.alt");
    await expect(input).toBeFocused();
    expect(await input.getAttribute("maxlength"), "文字数は JS で数える(maxLength は UTF-16 の数なので使わない)").toBeNull();
    const chars = (v: string) => Array.from(v).length;
    const A = "a".repeat(79);
    for (const [typed, want] of [
      ["あ".repeat(90), "あ".repeat(80)],
      ["𠮷".repeat(80), "𠮷".repeat(80)], // ちょうど 80 字(UTF-16 では 160)
      ["𠮷".repeat(81), "𠮷".repeat(80)], // 1 字多い
      [`${A}𠮷`, `${A}𠮷`], // 末尾が 𠮷 で、ちょうど 80 字
      [`${A}a𠮷`, `${A}a`], // 末尾の 𠮷 が 81 字目
      [`${A}😀`, `${A}😀`],
      [`${A}a😀`, `${A}a`],
    ] as const) {
      await input.fill(typed);
      const v = await input.inputValue();
      expect(v).toBe(want);
      expect(chars(v)).toBeLessThanOrEqual(80);
    }
    // 保存して読み直しても同じ(画面・保存された下書きの両方)
    await input.fill(`${A}𠮷`);
    await waitSaved(page);
    const saved = async () => {
      const c = await openDb();
      try {
        const r = await c.execute({ sql: "select draft from lp_pages where id = ?", args: [ID.a] });
        const d = JSON.parse(String(r.rows[0].draft)) as { sections: { id: string; props: { images: { alt: string }[] } }[] };
        return d.sections.find((x) => x.id === "g1")!.props.images[0].alt;
      } finally {
        c.close();
      }
    };
    expect(await saved()).toBe(`${A}𠮷`);
    await page.reload();
    await page.locator("[data-open-seo]").click();
    await page.locator("[data-seo-panel] [data-seo-fix='alt']").click();
    await expect(page.locator("#lp-field-g1-images\\.1\\.alt")).toBeVisible();
    await page.locator("#lp-field-g1-images\\.0\\.alt").focus();
    expect(await page.locator("#lp-field-g1-images\\.0\\.alt").inputValue()).toBe(`${A}𠮷`);
    await page.locator("[data-seo-return] button").click();
    await expect(page.locator("[data-seo-panel]")).toBeVisible();
    // 1 枚に説明を入れると、残りは 1 枚(状態の変化で待つ)
    await expect(page.locator("[data-seo-panel] [data-seo-item='alt']")).toContainText("1 枚");
    await setDraft(ID.a, docA());
  });

  test("タイトル(70)・説明(200)も「文字」単位(𠮷・絵文字)・保存して読み直しても同じ(K1)", async ({ page }) => {
    // 短すぎる(=要改善)タイトル・説明にして、パネルに欄が出るようにする(終わりに元の下書きへ戻す)
    await setDraft(ID.a, normalizeLpDoc({ ...docA(), meta: { title: "あ", description: "あ" } }));
    await page.goto(`/admin/lp-editor/${ID.a}`);
    await page.locator("[data-open-seo]").click();
    const savedMeta = async () => {
      const c = await openDb();
      try {
        const r = await c.execute({ sql: "select draft from lp_pages where id = ?", args: [ID.a] });
        return (JSON.parse(String(r.rows[0].draft)) as { meta: { title: string; description: string } }).meta;
      } finally {
        c.close();
      }
    };
    for (const [field, max, sel] of [
      ["title", 70, "[data-seo-inplace='title'] input"],
      ["description", 200, "[data-seo-inplace='description'] textarea"],
    ] as const) {
      const box = page.locator(sel); // タイトル・説明は、パネルの中にそのまま欄がある
      await expect(box).toBeVisible();
      const A = "a".repeat(max - 1);
      for (const [typed, want] of [
        ["𠮷".repeat(max), "𠮷".repeat(max)],
        ["𠮷".repeat(max + 1), "𠮷".repeat(max)],
        [`${A}😀`, `${A}😀`],
        [`${A}a😀`, `${A}a`],
        [`${A}a𠮷`, `${A}a`],
      ] as const) {
        await box.fill(typed);
        expect(await box.inputValue()).toBe(want);
      }
      await box.fill(`${A}𠮷`);
      await expect(page.locator(`[data-seo-inplace='${field}'] [data-seo-count]`)).toContainText(`${max} / ${max} 文字`);
      await waitSaved(page);
      expect((await savedMeta())[field]).toBe(`${A}𠮷`);
    }
    await page.reload();
    await page.locator("[data-open-seo]").click();
    expect(await page.locator("[data-seo-inplace='title'] input").inputValue()).toBe(`${"a".repeat(69)}𠮷`);
    await setDraft(ID.a, docA());
  });

  test("ギャラリー: 写真の下の文字は「キャプション」・検索や読み上げ用は「写真の説明」と呼び分け、欄の名前が見える(K5)", async ({ page }) => {
    await page.goto(`/admin/lp-editor/${ID.a}`);
    await page.locator("[data-open-seo]").click();
    await page.locator("[data-seo-panel] [data-seo-fix='alt']").click();
    const cap = page.getByLabel("写真 1 のキャプション");
    const alt = page.getByLabel("写真 1 の写真の説明");
    await expect(cap).toBeVisible();
    await expect(alt).toBeVisible();
    await expect(cap).toHaveAttribute("placeholder", "キャプション（任意）");
    // 欄の名前は、空でも・入れたあとも見える(placeholder だけにしない)
    const row = page.locator("label", { has: cap });
    await expect(row.locator("span.label")).toHaveText("キャプション");
    await expect(page.locator("label", { has: alt }).locator("span.label")).toHaveText("写真の説明");
    await expect(page.getByText("検索や読み上げのために使います。画面には出ません。空のままなら、近くの文字を使います")).toHaveCount(1);
    // 画像: 入れる前 / 入れたあと(パネルと、キャンバスの写真の場所)
    await shotEl(page.locator("[data-lp-panel]"), "gallery-panel-before.png");
    await cap.fill("窓際の席");
    await alt.fill("明るい窓際のカウンター席");
    await shotEl(page.locator("[data-lp-panel]"), "gallery-panel-after.png");
    await expect(row.locator("span.label")).toHaveText("キャプション"); // 入れたあとも名前は消えない
    await expect(page.locator("label", { has: alt }).locator("span.label")).toHaveText("写真の説明");
    await shotEl(page.locator("[data-lp-canvas]"), "gallery-canvas-after.png");
    // 昔の呼び名は残っていない
    await expect(page.getByLabel("写真 1 の説明", { exact: true })).toHaveCount(0);
    await expect(page.getByLabel("写真 1 の読み上げ用の説明")).toHaveCount(0);
    await waitSaved(page);
    await setDraft(ID.a, docA()); // 入れた文字を元へ戻す
  });

  test("足す: よくある質問の追加パネル", async ({ page }) => {
    await page.goto(`/admin/lp-editor/${ID.a}`);
    await page.locator("[data-open-seo]").click();
    await page.locator("[data-seo-panel] [data-seo-fix='faq']").click();
    await expect(page.locator("[data-seo-return]")).toBeVisible();
    await expect(page.getByText("よくある質問").first()).toBeVisible();
  });

  test("カードから: 編集画面へ(?fix=)・不正な ?fix= は無視", async ({ page }) => {
    await page.goto(`/admin/lp/${ID.a}`);
    await page.locator("[data-seo-card] [data-seo-fix='headline']").click();
    await expect(page).toHaveURL(new RegExp(`/admin/lp-editor/${ID.a}$`)); // ?fix= は、使ったあと URL から消す
    await expect(page.locator("#lp-field-h1-title")).toBeFocused();
    for (const bad of ["section:nope:title", "add:nope", "section:h1:a%20b", "javascript:alert(1)"]) {
      await page.goto(`/admin/lp-editor/${ID.a}?fix=${bad}`);
      await expect(page.locator("[data-lp-canvas]")).toBeVisible();
      await expect(page.locator("[data-seo-return]")).toHaveCount(0);
    }
  });

  test("設定の画面へ: ?from= つきで行き、戻る札で戻る(詳細 / 編集画面)", async ({ page }) => {
    await page.goto(`/admin/lp/${ID.a}`);
    await page.locator("[data-seo-card] [data-seo-fix='sns']").click();
    await expect(page).toHaveURL(new RegExp(`/admin/settings\\?from=lpd-${ID.a}#sns-x$`));
    // 行き先のカード「SNS・連絡先」の最初の欄(X)にフォーカスが移り、ほかの設定の欄と同じ囲みが出る(K4)
    await expect(page.locator("#sns-x")).toBeFocused();
    await expect(page.locator("#sns-x")).toHaveClass(/seo-hl/);
    const back = page.locator("[data-seo-from-back]");
    await expect(back).toHaveText("← 検索のチェックに戻る");
    expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    await shotEl(page.locator("form:has(#sns-x)"), "k4-sns-focus.png");
    await shot(page, "from-back.png", false);
    await back.click();
    await expect(page).toHaveURL(new RegExp(`/admin/lp/${ID.a}#seo$`));

    // 編集画面から(パネルの「直す」)。sns は設定のカード「SNS・連絡先」へ
    await page.goto(`/admin/lp-editor/${ID.a}`);
    await page.locator("[data-open-seo]").click();
    await page.locator("[data-seo-panel] [data-seo-fix='sns']").click();
    await expect(page).toHaveURL(new RegExp(`/admin/settings\\?from=lp-${ID.a}#sns-x$`));
    await expect(page.locator("#sns-x")).toBeFocused();
    await expect(page.locator("[data-seo-from-back]")).toHaveText("← ページの編集に戻る");
    await page.locator("[data-seo-from-back]").click();
    await expect(page).toHaveURL(new RegExp(`/admin/lp-editor/${ID.a}$`));
  });

  test("?from= は決まった形だけ(ほかは戻る札なし)・設定の 3 画面で出る", async ({ page }) => {
    for (const path of ["/admin/settings", "/admin/settings/search", "/admin/settings/instagram"]) {
      await page.goto(`${path}?from=lp-${ID.a}`);
      await expect(page.locator("[data-seo-from-back]")).toHaveAttribute("href", `/admin/lp-editor/${ID.a}`);
      for (const bad of ["//evil.example", "https://evil.example", "lp-0", "lp-1a", "x-1", "lp-1,lpd-2"]) {
        await page.goto(`${path}?from=${encodeURIComponent(bad)}`);
        await expect(page.locator("[data-seo-from-back]")).toHaveCount(0);
      }
    }
    await page.goto(`/admin/settings/search?from=lpd-${ID.a}`);
    await expect(page.locator("[data-seo-from-back]")).toHaveAttribute("href", `/admin/lp/${ID.a}#seo`);
  });

  test("設定の欄へ: 店舗情報(電話の欄)・SNS・連絡先・検索に載せる・シェア画像・所有確認", async ({ page }) => {
    // 毎回、まっさらな読み込みで開く。同じ画面を # だけ変えて続けて開くと、前の読み込みの仕上げ(Next が URL を最初の # に戻し、LpFromBack がその欄へ移す)が
    // 後から走って、あとの欄から最初の欄へフォーカスが戻ることがある(P10 で原因を確かめた)。実際の「直す」は、いつも新しく開く
    const open = async (url: string) => {
      await page.goto("about:blank");
      await page.goto(url);
    };
    for (const [anchor, id] of [
      ["shopName", "shopName"],
      ["shopAddress", "shopAddress"],
      ["shopPhone", "shopPhone"],
      ["sns-x", "sns-x"],
    ] as const) {
      await open(`/admin/settings?from=lp-${ID.a}#${anchor}`);
      await expect(page.locator(`#${id}`)).toBeFocused();
    }
    await open(`/admin/settings/search?from=lp-${ID.a}#seo-googleVerification`);
    await expect(page.locator("#seo-googleVerification")).toBeFocused();
    await open(`/admin/settings/search?from=lp-${ID.a}#seo-indexable-switch`);
    await expect(page.locator("#seo-indexable-switch")).toBeFocused();
    await open(`/admin/settings/instagram?from=lp-${ID.a}#instagramHandle`);
    await expect(page.locator("#instagramHandle")).toBeFocused();
  });
});

test.describe("Google ビジネスプロフィールの確認", () => {
  test("ダイアログ: 店名・住所・電話・外へのリンクは固定・「使っていません」を記録 → 良くなる → 店舗情報が変わると、また要改善", async ({ page }) => {
    await page.goto(`/admin/lp/${ID.a}`);
    const gbp = page.locator("[data-seo-card] [data-seo-item='gbp']");
    await expect(gbp).toHaveAttribute("data-ok", "0");
    await gbp.locator("[data-seo-fix='gbp']").click();
    const dlg = page.locator("[data-seo-gbp-dialog]");
    await expect(dlg).toBeVisible();
    await expect(dlg).toContainText("テスト美容室");
    await expect(dlg).toContainText("東京都千代田区1-1");
    await expect(dlg).toContainText("03-1234-5678");
    const ext = dlg.getByRole("link", { name: /Google ビジネスプロフィールを開く/ });
    await expect(ext).toHaveAttribute("href", "https://business.google.com/");
    await expect(ext).toHaveAttribute("target", "_blank");
    await expect(ext).toHaveAttribute("rel", "noopener noreferrer");
    const fix = dlg.getByRole("link", { name: "違うので店舗情報を直す" });
    // D2: 最初に合うのは「違うので店舗情報を直す」。2 つのボタンは同じ強さ(btn-secondary)で、順は 違うので → 同じです
    await expect(fix).toBeFocused();
    await expect(fix).toHaveAttribute("data-autofocus");
    await expect(dlg.getByRole("button", { name: "同じです" })).not.toHaveAttribute("data-autofocus", /.*/);
    await expect(fix).toHaveClass(/btn-secondary/);
    await expect(dlg.getByRole("button", { name: "同じです" })).toHaveClass(/btn-secondary/);
    const fixBox = (await fix.boundingBox())!;
    const sameBox = (await dlg.getByRole("button", { name: "同じです" }).boundingBox())!;
    expect(fixBox.y * 10000 + fixBox.x, "違うので… が 同じです より先").toBeLessThan(sameBox.y * 10000 + sameBox.x);
    await shot(page, "gbp-dialog-1280.png", false);
    await expect(fix).toHaveAttribute("href", new RegExp(`^/admin/settings\\?from=lpd-${ID.a}#shopName$`));
    for (const el of [ext, fix, dlg.getByRole("button", { name: "同じです" }), dlg.getByRole("button", { name: "ビジネスプロフィールを使っていません" })]) expect((await el.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);

    await dlg.getByRole("button", { name: "同じです" }).click();
    await expect(dlg).toHaveCount(0);
    await expect(page.locator("[data-seo-card] [data-seo-good] [data-seo-item='gbp']")).toHaveCount(1);
    // 記録は site の設定の gbpCheck(店舗情報の鍵つき)
    const lp = JSON.parse((await readSetting("lp")).value ?? "{}") as { gbpCheck?: { at: string; key: string; none: boolean } };
    expect(lp.gbpCheck?.none).toBe(false);
    expect(lp.gbpCheck?.key).toBeTruthy();
    // 店舗情報が変わると、また「確かめる」へ戻る
    const shop = JSON.parse((await readSetting("shop")).value ?? "{}") as object;
    await writeSetting("shop", { ...shop, shopPhone: "03-9999-0000" });
    await page.reload();
    await expect(page.locator("[data-seo-card] [data-seo-item='gbp']")).toHaveAttribute("data-ok", "0");
    await expect(page.locator("[data-seo-card] [data-seo-item='gbp']")).toContainText("店舗情報が変わりました");
    // 元の表記に戻すと、前の記録がそのまま効いて、また「良い」(鍵が同じ)
    await writeSetting("shop", { ...shop, shopPhone: "03-1234-5678" });
    await page.reload();
    await expect(page.locator("[data-seo-card] [data-seo-good] [data-seo-item='gbp']")).toHaveCount(1);
    // 表記が変わったあとの「使っていません」
    await writeSetting("shop", { ...shop, shopPhone: "03-9999-0000" });
    await page.reload();
    await page.locator("[data-seo-card] [data-seo-fix='gbp']").click();
    await page.getByRole("button", { name: "ビジネスプロフィールを使っていません" }).click();
    await expect(page.locator("[data-seo-card] [data-seo-good] [data-seo-item='gbp']")).toContainText("使っていません");
    await writeSetting("shop", { ...shop, shopPhone: "03-1234-5678" });
    // 後片付け: 記録を消す
    const cur = JSON.parse((await readSetting("lp")).value ?? "{}") as Record<string, unknown>;
    delete cur.gbpCheck;
    await writeSetting("lp", cur);
  });

  test("公開できない人: 記録のボタンは選べず、理由が 1 行出る(店舗情報へ行くリンクは使える)", async ({ page }) => {
    const staff = process.env.BROWSER_TEST_STAFF_PASSWORD;
    expect(staff, "スタッフ用のパスワードが渡されている").toBeTruthy();
    await writeSetting("permissions", { staffCanEditLp: true, staffCanPublishLp: false });
    await page.context().clearCookies();
    await page.goto("/admin/login");
    await page.getByLabel("パスワード").fill(staff!);
    await page.getByRole("button", { name: "ログイン" }).click();
    await page.waitForURL((u) => !u.pathname.endsWith("/admin/login"));
    await page.goto(`/admin/lp/${ID.a}`);
    // スタッフには、提供側の項目(domain)は出ない
    await expect(page.locator("[data-seo-card] [data-seo-item='domain']")).toHaveCount(0);
    await page.locator("[data-seo-card] [data-seo-fix='gbp']").click();
    const dlg = page.locator("[data-seo-gbp-dialog]");
    await expect(dlg.getByRole("button", { name: "同じです" })).toBeDisabled();
    await expect(dlg.getByRole("button", { name: "ビジネスプロフィールを使っていません" })).toBeDisabled();
    await expect(dlg).toContainText("ページを公開できる人だけが残せます");
    await expect(dlg.getByRole("link", { name: "違うので店舗情報を直す" })).toBeVisible();
  });
});

/** 色の測り方(canvas で色を 1 画素にして読む)。文字・背景の色の対比を測る場所で共通に使う */
const MEASURE_LIB = `
    const cv = document.createElement("canvas"); cv.width = cv.height = 1; const cx = cv.getContext("2d", { willReadFrequently: true });
    const toRgb = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 }; };
    const bgOf = (el) => { let e = el; let acc = null; while (e) { const c = toRgb(getComputedStyle(e).backgroundColor); if (c.a > 0) { if (c.a >= 1) return acc ? mix(acc, c) : c; acc = acc ? mix(acc, c) : c; } e = e.parentElement; } return acc ?? { r: 255, g: 255, b: 255, a: 1 }; };
    const mix = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
    const hex = (c) => "#" + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
`;

test.describe("文字の対比(明るい・暗い)", () => {
  const MEASURE = `(() => {
    ${MEASURE_LIB}
    const pick = (sel, label) => { const el = document.querySelector(sel); if (!el) return null; const fg = toRgb(getComputedStyle(el).color); const bg = bgOf(el); return { label, fg: hex(fg), bg: hex(bg) }; };
    return [
      pick("[data-seo-card] [data-seo-status='ng']", "! 要改善(文字・記号)"),
      pick("[data-seo-card] [data-seo-status='ok']", "✓ 良い(文字・記号)"),
      pick("[data-seo-card] [data-seo-item][data-priority='high'][data-ok='0'] span.chip", "「優先」の札"),
      pick("[data-seo-card] [data-seo-item][data-priority='recommend'][data-ok='0'] span.chip", "「おすすめ」の札"),
      pick("[data-seo-card] [data-seo-summary] p", "まとめの文"),
      pick("[data-seo-card] [data-seo-item][data-ok='0'] p.text-soft, [data-seo-card] [data-seo-item][data-ok='0'] p:last-of-type", "理由の文"),
      pick("[data-seo-preview-title]", "検索結果のタイトル"),
    ].filter(Boolean);
  })()`;
  test("要改善・良い・「優先」「おすすめ」・まとめ・理由の色が、明るい/暗いで文字 4.5:1 以上", async ({ page }) => {
    await page.goto(`/admin/lp/${ID.a}`);
    await expect(page.locator("[data-seo-card]")).toBeVisible();
    await page.locator("[data-seo-card] [data-seo-good] summary").click(); // 良い項目も見えるように開く
    const rows: { theme: string; label: string; fg: string; bg: string; ratio: number }[] = [];
    for (const theme of ["light", "dark"]) {
      await setTheme(page, theme);
      await expect(page.locator("[data-seo-card]")).toBeVisible();
      const got = (await page.evaluate(MEASURE)) as { label: string; fg: string; bg: string }[];
      expect(got.length, `${theme}: 測れた場所`).toBeGreaterThanOrEqual(6);
      for (const g of got) rows.push({ theme, ...g, ratio: Math.round(contrast(g.fg, g.bg) * 100) / 100 });
      await shot(page, `card-${theme}-1280.png`);
    }
    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      writeFileSync(join(SHOTS, "contrast.json"), JSON.stringify(rows, null, 1));
    }
    for (const r of rows) expect(r.ratio, `${r.theme} ${r.label} ${r.fg} on ${r.bg}`).toBeGreaterThanOrEqual(4.5);
  });
});

test.describe("戻る札・保存・フォーカスの戻り先(P9b 修正 1: K6・K7・K9)", () => {
  const BAR = `(() => {
    ${MEASURE_LIB}
    const bar = document.querySelector("[data-seo-return]"); const btn = bar.querySelector("button");
    const fg = toRgb(getComputedStyle(btn).color); const bg = bgOf(btn); const barBg = bgOf(bar);
    const border = toRgb(getComputedStyle(btn).borderTopColor);
    return { fg: hex(fg), bg: hex(bg), border: hex(mix(border, barBg)), barBg: hex(barBg), borderW: parseFloat(getComputedStyle(btn).borderTopWidth) };
  })()`;
  const BADGE = `(() => {
    ${MEASURE_LIB}
    const tag = document.querySelector("[data-seo-badge] > *"); const cs = getComputedStyle(tag);
    const own = toRgb(cs.backgroundColor); const around = bgOf(tag.parentElement); const ownOnAround = mix(own, around);
    const border = mix(toRgb(cs.borderTopColor), ownOnAround); const fg = toRgb(cs.color);
    return { text: hex(fg), tagBg: hex(ownOnAround), border: hex(border), around: hex(around), borderW: parseFloat(cs.borderTopWidth) };
  })()`;

  test("戻る札: 文字 4.5:1 以上(明るい・暗い)・パネルの上に留まる・「‹」と見分けがつく・隠れない・Esc で戻る(K6)", async ({ page }) => {
    const rows: Record<string, unknown>[] = [];
    for (const vp of [
      { width: 1280, height: 520, name: "1280" },
      { width: 390, height: 844, name: "390" },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(`/admin/lp-editor/${ID.a}`);
      await page.locator("[data-open-seo]").click();
      await page.locator("[data-seo-panel] [data-seo-fix='alt']").click();
      const input = page.locator("#lp-field-g1-images\\.0\\.alt");
      await expect(input).toBeFocused();
      const bar = page.locator("[data-seo-return]");
      const btn = bar.getByRole("button", { name: "検索のチェックに戻る" });
      await expect(btn).toBeVisible();
      const aside = page.locator("[data-lp-panel]");
      expect(await bar.evaluate((e) => getComputedStyle(e).position), "札は position: sticky").toBe("sticky");
      // 札の高さ・押すところは 44px 以上。「‹」(34px 前後の丸)とは、形も枠も違う
      expect((await btn.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      expect((await bar.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      const back = page.getByRole("button", { name: "ページ全体に戻る" });
      if (await back.count()) {
        const bb = (await back.first().boundingBox())!;
        const tb = (await btn.boundingBox())!;
        expect(tb.width, "札は丸いアイコンより広く、文字つき").toBeGreaterThan(bb.width * 2);
      }
      const m = (await page.evaluate(BAR)) as { fg: string; bg: string; border: string; barBg: string; borderW: number };
      expect(m.borderW, "枠線 2px").toBeGreaterThanOrEqual(2);
      // 欄が札に隠れない(フォーカスしたまま)
      const barBox = (await bar.boundingBox())!;
      const inBox = (await input.boundingBox())!;
      expect(inBox.y, `${vp.name}: フォーカスした欄が札の下に入らない`).toBeGreaterThanOrEqual(barBox.y + barBox.height - 0.5);
      // 下まで動かしても、札はパネルの上に留まる
      const scrollable = await aside.evaluate((e) => e.scrollHeight - e.clientHeight);
      expect(scrollable, `${vp.name}: パネルが動く長さ`).toBeGreaterThan(40);
      await aside.evaluate((e) => {
        e.scrollTop = e.scrollHeight;
      });
      await expect.poll(() => aside.evaluate((e) => e.scrollTop)).toBeGreaterThan(20);
      const top = (await aside.boundingBox())!.y;
      const bar2 = (await bar.boundingBox())!;
      expect(Math.abs(bar2.y - top), `${vp.name}: スクロールしても札がパネルの上端`).toBeLessThanOrEqual(1);
      await shotEl(aside, `return-bar-${vp.name}.png`);
      // 札の対比(明るい・暗い)
      for (const theme of ["light", "dark"]) {
        await setTheme(page, theme);
        const r = (await page.evaluate(BAR)) as { fg: string; bg: string; border: string; barBg: string };
        const text = Math.round(contrast(r.fg, r.bg) * 100) / 100;
        const edge = Math.round(contrast(r.border, r.barBg) * 100) / 100;
        rows.push({ viewport: vp.name, theme, text: r.fg, textBg: r.bg, textRatio: text, border: r.border, barBg: r.barBg, borderRatio: edge });
        expect(text, `${vp.name} ${theme}: 札の文字 ${r.fg} on ${r.bg}`).toBeGreaterThanOrEqual(4.5);
        expect(edge, `${vp.name} ${theme}: 札の枠 ${r.border} on ${r.barBg}`).toBeGreaterThanOrEqual(3);
        if (vp.name === "1280") await shotEl(aside, `return-bar-${theme}-1280.png`);
      }
      await setTheme(page, "light");
      await page.keyboard.press("Escape"); // 欄にフォーカスがある状態からでも Esc で戻る
      await expect(page.locator("[data-seo-panel]")).toBeVisible();
      await expect(bar).toHaveCount(0);
    }
    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      writeFileSync(join(SHOTS, "return-bar-contrast.json"), JSON.stringify(rows, null, 1));
    }
  });

  test("一覧の札(要改善 N): 文字と枠線の対比の数字を残す(直さない・測るだけ)", async ({ page }) => {
    await page.goto("/admin/lp");
    await expect(page.locator(`[data-seo-badge]`).first()).toBeVisible();
    const rows: Record<string, unknown>[] = [];
    for (const theme of ["light", "dark"]) {
      await setTheme(page, theme);
      const r = (await page.evaluate(BADGE)) as { text: string; tagBg: string; border: string; around: string; borderW: number };
      rows.push({
        theme,
        ...r,
        textOnTag: Math.round(contrast(r.text, r.tagBg) * 100) / 100,
        borderOnAround: Math.round(contrast(r.border, r.around) * 100) / 100,
        tagBgOnAround: Math.round(contrast(r.tagBg, r.around) * 100) / 100,
      });
    }
    await setTheme(page, "light");
    await shotEl(page.locator("[data-seo-badge]").first(), "list-badge.png");
    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      writeFileSync(join(SHOTS, "list-badge-contrast.json"), JSON.stringify(rows, null, 1));
    }
    expect(rows).toHaveLength(2);
  });

  test("「検索と AI への表示」の保存: PC でも高さ 44px 以上・幅 96px 以上(K7)", async ({ page }) => {
    await page.goto("/admin/settings/search");
    const form = page.locator("form:has(#seo-indexable-switch)");
    const save = form.getByRole("button", { name: "保存" });
    await expect(save).toBeVisible();
    const box = (await save.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(43.5);
    expect(box.width).toBeGreaterThanOrEqual(95.5);
    await shotEl(form, "settings-search-save-1280.png");
    await page.setViewportSize({ width: 390, height: 844 });
    const box2 = (await save.boundingBox())!;
    expect(box2.height).toBeGreaterThanOrEqual(43.5);
    expect(box2.width).toBeGreaterThanOrEqual(95.5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("フォーカスの戻り先: GBP のダイアログ(カード・パネル)・「直す」から戻る・消えた行(K9)", async ({ page }) => {
    try {
      // カード: Esc でも「閉じる」でも、開いたボタンへ
      await page.goto(`/admin/lp/${ID.a}`);
      const cardBtn = page.locator("[data-seo-card] [data-seo-fix='gbp']");
      await cardBtn.click();
      await expect(page.locator("[data-seo-gbp-dialog]")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator("[data-seo-gbp-dialog]")).toHaveCount(0);
      await expect(cardBtn).toBeFocused();
      await cardBtn.click();
      await page.locator("[data-seo-gbp-dialog]").getByRole("button", { name: "閉じる" }).click();
      await expect(page.locator("[data-seo-gbp-dialog]")).toHaveCount(0);
      await expect(cardBtn).toBeFocused();
      // 「同じです」で良くなった行は消える → フォーカスは body に落ちず、良い項目の見出しへ
      await cardBtn.click();
      await page.locator("[data-seo-gbp-dialog]").getByRole("button", { name: "同じです" }).click();
      await expect(page.locator("[data-seo-card] [data-seo-good] [data-seo-item='gbp']")).toHaveCount(1);
      await expect.poll(() => page.evaluate(() => document.activeElement?.tagName ?? "")).not.toBe("BODY");
      expect(await page.evaluate(() => !!document.activeElement?.closest("[data-seo-card]"))).toBe(true);
      // 記録を消してパネルで同じことをする
      const cur = JSON.parse((await readSetting("lp")).value ?? "{}") as Record<string, unknown>;
      delete cur.gbpCheck;
      await writeSetting("lp", cur);
      await page.goto(`/admin/lp-editor/${ID.a}`);
      await page.locator("[data-open-seo]").click();
      const panelBtn = page.locator("[data-seo-panel] [data-seo-fix='gbp']");
      await panelBtn.click();
      await expect(page.locator("[data-seo-gbp-dialog]")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator("[data-seo-gbp-dialog]")).toHaveCount(0);
      await expect(panelBtn).toBeFocused();
      await panelBtn.click();
      await page.locator("[data-seo-gbp-dialog]").getByRole("button", { name: "閉じる" }).click();
      await expect(panelBtn).toBeFocused();
      await panelBtn.click();
      await page.locator("[data-seo-gbp-dialog]").getByRole("button", { name: "同じです" }).click();
      // 良くなった行はパネルから消える(「問題のない項目」へ)
      await expect(page.locator("[data-seo-panel] [data-seo-fix='gbp']")).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => document.activeElement?.tagName ?? "")).not.toBe("BODY");
      expect(await page.evaluate(() => !!document.activeElement?.closest("[data-seo-panel]"))).toBe(true);
    } finally {
      const cur = JSON.parse((await readSetting("lp")).value ?? "{}") as Record<string, unknown>;
      delete cur.gbpCheck;
      await writeSetting("lp", cur);
    }

    // 「直す」で欄へ行き、戻る札・Esc で戻ると、その項目の「直す」ボタンへ
    await page.goto(`/admin/lp-editor/${ID.a}`);
    await page.locator("[data-open-seo]").click();
    const fixBtn = page.locator("[data-seo-panel] [data-seo-fix='headline']");
    await fixBtn.click();
    await expect(page.locator("#lp-field-h1-title")).toBeFocused();
    await page.locator("[data-seo-return] button").click();
    await expect(page.locator("[data-seo-panel]")).toBeVisible();
    await expect(fixBtn).toBeFocused();
    await fixBtn.click();
    await expect(page.locator("#lp-field-h1-title")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(fixBtn).toBeFocused();

    // 追加パネル(足す): 「セクションを追加」から開いたときと、フォーカスの行き先が同じ
    const where = () =>
      page.evaluate(() => {
        const a = document.activeElement;
        return a ? `${a.tagName}${a.closest("[data-lp-panel]") ? "@panel" : ""}${a.id ? `#${a.id}` : ""}` : "none";
      });
    await page.goto(`/admin/lp-editor/${ID.a}`);
    await page.locator("[data-open-seo]").click();
    await page.locator("[data-seo-panel] [data-seo-fix='faq']").click();
    await expect(page.locator("[data-seo-return]")).toBeVisible();
    const viaFix = await where();
    await page.goto(`/admin/lp-editor/${ID.a}`);
    await page.getByRole("button", { name: "セクションを追加" }).first().click();
    await expect(page.getByText("セクションを追加").first()).toBeVisible();
    const viaButton = await where();
    expect(viaFix, "「直す」で開いたときも、「セクションを追加」で開いたときと同じ行き先(いまは両方とも同じ)").toBe(viaButton);
  });

  // 詳細のカードの「直す」→ 編集画面の欄 → 戻る札 / Esc。戻ったあと、開いたパネルのその項目の「直す」へフォーカスが入る(M1)
  const viaDetailCard = async (page: Page, back: "button" | "esc", shot: string) => {
    for (const [w, h, tag] of [
      [1280, 800, "pc"],
      [390, 844, "390"],
    ] as const) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`/admin/lp/${ID.a}`);
      await page.locator("[data-seo-card] [data-seo-fix='headline']").click();
      await expect(page.locator("#lp-field-h1-title")).toBeFocused();
      await expect(page.locator("[data-seo-return]")).toBeVisible();
      if (back === "button") await page.locator("[data-seo-return] button").click();
      else await page.keyboard.press("Escape");
      await expect(page.locator("[data-seo-panel]")).toBeVisible();
      await expect(page.locator("[data-seo-return]")).toHaveCount(0);
      await expect(page.locator("[data-seo-panel] [data-seo-fix='headline']")).toBeFocused();
      await shotEl(page.locator("[data-seo-panel] [data-seo-item='headline']"), `m1-${shot}-${tag}.png`);
    }
  };

  test("詳細のカードの「直す」→ 欄 → 戻る札で、パネルのその項目の「直す」へフォーカスが戻る(M1)", async ({ page }) => {
    await viaDetailCard(page, "button", "card-back-button");
  });

  test("詳細のカードの「直す」→ 欄 → Esc で、パネルのその項目の「直す」へフォーカスが戻る(M1)", async ({ page }) => {
    await viaDetailCard(page, "esc", "card-esc");
  });
});
