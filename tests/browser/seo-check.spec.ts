// 検索での見つかりやすさ(P9b)を、本物の Chromium で確かめる:
//  ・ページの詳細のカード / 編集画面のパネル / 一覧の札 / 公開後の知らせ の 4 か所で、「あと N 件」の N が同じ
//  ・「直す」の動き(欄へ移ってフォーカス・追加パネル・設定の画面へ ?from= つきで行き、戻る札で戻る・gbp のダイアログ)
//  ・?from= は決まった形(lp-数字・lpd-数字)だけ。ほかは戻る札を出さない
//  ・権限(公開できない人は、gbp の記録を残せない)・幅 390 でのはみ出しと 44px・明るい/暗い両方の文字の対比
//  ・写真の説明の欄(80 文字まで)
// 触る設定(shop・lp・permissions)は、終わりに元へ戻す。作るページ(URL 名 p9b-a・p9b-b)は、作ったときの id だけを消す(前方一致のまとめ消しはしない。同じ URL 名が既にあれば、上書きも削除もせず、はっきり失敗する)。
// 共有のホーム用ページ(input)は触らない。外へは通信しない
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { contrast } from "@/lp/core/color";
import { normalizeLpDoc } from "@/lp/core/doc";
import { expect, openDb, test, waitSaved } from "./fixtures";
import { PIXEL_URL } from "./pixel";
import { runAll } from "./teardown";

const SHOTS = process.env.P9B_SHOTS ?? "";
const shot = async (page: Page, name: string, full = true) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, name), fullPage: full });
};

type Saved = { had: boolean; value: string | null };
const KEYS = ["shop", "lp", "permissions"] as const;
const baseline: Record<(typeof KEYS)[number], Saved> = { shop: { had: false, value: null }, lp: { had: false, value: null }, permissions: { had: false, value: null } };
let baselineTaken = false;
const createdIds: number[] = [];
const ID: { a: number; b: number } = { a: 0, b: 0 };

async function readSetting(key: string): Promise<Saved> {
  const c = await openDb();
  try {
    const r = await c.execute({ sql: "select value from settings where key = ?", args: [key] });
    return r.rows.length ? { had: true, value: String(r.rows[0].value) } : { had: false, value: null };
  } finally {
    c.close();
  }
}
async function writeSetting(key: string, value: unknown) {
  const c = await openDb();
  try {
    await c.execute({ sql: "insert into settings (key, value) values (?, ?) on conflict(key) do update set value = excluded.value", args: [key, JSON.stringify(value)] });
  } finally {
    c.close();
  }
}
async function restoreSetting(key: string, saved: Saved) {
  const c = await openDb();
  try {
    if (saved.had) await c.execute({ sql: "insert into settings (key, value) values (?, ?) on conflict(key) do update set value = excluded.value", args: [key, saved.value] });
    else await c.execute({ sql: "delete from settings where key = ?", args: [key] });
  } finally {
    c.close();
  }
}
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
  for (const k of KEYS) baseline[k] = await readSetting(k);
  baselineTaken = true;
  const shop = baseline.shop.value ? (JSON.parse(baseline.shop.value) as object) : {};
  await writeSetting("shop", { ...shop, shopName: "テスト美容室", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" });
  const lp = baseline.lp.value ? (JSON.parse(baseline.lp.value) as Record<string, unknown>) : {};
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
    ...KEYS.map((k): [string, () => Promise<void>] => [
      `設定 ${k} の復元`,
      async () => {
        if (!baselineTaken) return;
        await restoreSetting(k, baseline[k]);
        expect(await readSetting(k), `設定 ${k} が、始める前と同じに戻っている`).toEqual(baseline[k]);
      },
    ]),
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

  test("公開したあとの知らせに「検索の確認: 要改善 N 件」(公開は止めない)", async ({ page }) => {
    await page.goto(`/admin/lp-editor/${ID.a}`);
    await expect(page.locator("[data-open-seo]")).toBeVisible();
    const n = Number(await page.locator("[data-open-seo]").getAttribute("data-seo-open-count"));
    expect(n).toBeGreaterThan(0);
    await page.getByRole("button", { name: "公開する" }).first().click();
    const notice = page.locator("[data-lp-notice]");
    await expect(notice).toContainText(`検索の確認: 要改善 ${n} 件`);
    await shot(page, "publish-notice.png", false);
    // 公開は済んでいる(詳細のカードが読む N は、公開しても同じ)
    await page.goto(`/admin/lp/${ID.a}`);
    expect(await openCount(page)).toBe(n);
    // 次のテストのため、未公開に戻す
    const c = await openDb();
    try {
      await c.execute({ sql: "update lp_pages set published = null, published_at = null where id = ?", args: [ID.a] });
    } finally {
      c.close();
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

  test("写真の説明: 最初の写真の説明の欄へ(上限 80 文字)", async ({ page }) => {
    await page.goto(`/admin/lp-editor/${ID.a}`);
    await page.locator("[data-open-seo]").click();
    await page.locator("[data-seo-panel] [data-seo-fix='alt']").click();
    const input = page.locator("#lp-field-g1-images\\.0\\.alt");
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute("maxlength", "80");
    await input.fill("あ".repeat(90));
    expect(await input.inputValue()).toHaveLength(80);
    await page.locator("[data-seo-return] button").click();
    await expect(page.locator("[data-seo-panel]")).toBeVisible();
    // 1 枚に説明を入れると、残りは 1 枚(状態の変化で待つ)
    await expect(page.locator("[data-seo-panel] [data-seo-item='alt']")).toContainText("1 枚");
    await setDraft(ID.a, docA());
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
    await expect(page).toHaveURL(new RegExp(`/admin/settings/instagram\\?from=lpd-${ID.a}$`));
    const back = page.locator("[data-seo-from-back]");
    await expect(back).toHaveText("← 検索のチェックに戻る");
    expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    await shot(page, "from-back.png", false);
    await back.click();
    await expect(page).toHaveURL(new RegExp(`/admin/lp/${ID.a}#seo$`));

    // 編集画面から(パネルの「直す」)。店舗情報(電話)が空なら…ではなく、sns は Instagram 連携へ
    await page.goto(`/admin/lp-editor/${ID.a}`);
    await page.locator("[data-open-seo]").click();
    await page.locator("[data-seo-panel] [data-seo-fix='sns']").click();
    await expect(page).toHaveURL(new RegExp(`/admin/settings/instagram\\?from=lp-${ID.a}$`));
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

  test("設定の欄へ: 店舗情報(電話の欄)・検索に載せる・シェア画像・所有確認", async ({ page }) => {
    for (const [anchor, id] of [
      ["shopName", "shopName"],
      ["shopAddress", "shopAddress"],
      ["shopPhone", "shopPhone"],
    ] as const) {
      await page.goto(`/admin/settings?from=lp-${ID.a}#${anchor}`);
      await expect(page.locator(`#${id}`)).toBeFocused();
    }
    await page.goto(`/admin/settings/search?from=lp-${ID.a}#seo-googleVerification`);
    await expect(page.locator("#seo-googleVerification")).toBeFocused();
    await page.goto(`/admin/settings/search?from=lp-${ID.a}#seo-indexable-switch`);
    await expect(page.locator("#seo-indexable-switch")).toBeFocused();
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
    await expect(dlg.getByRole("button", { name: "同じです" })).toBeFocused();
    await shot(page, "gbp-dialog-1280.png", false);
    const fix = dlg.getByRole("link", { name: "違うので店舗情報を直す" });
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

test.describe("文字の対比(明るい・暗い)", () => {
  const MEASURE = `(() => {
    const cv = document.createElement("canvas"); cv.width = cv.height = 1; const cx = cv.getContext("2d", { willReadFrequently: true });
    const toRgb = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 }; };
    const bgOf = (el) => { let e = el; let acc = null; while (e) { const c = toRgb(getComputedStyle(e).backgroundColor); if (c.a > 0) { if (c.a >= 1) return acc ? mix(acc, c) : c; acc = acc ? mix(acc, c) : c; } e = e.parentElement; } return acc ?? { r: 255, g: 255, b: 255, a: 1 }; };
    const mix = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
    const hex = (c) => "#" + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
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
      await page.evaluate((t) => {
        document.documentElement.dataset.theme = t;
      }, theme);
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
