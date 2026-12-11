// 「AI で下書き」(P9c)を、本物の Chromium と、偽の AI で確かめる(本物の AI へは通信しない):
//  ・AI 連携が使えないときは、ボタンも説明も出ない / 今月の上限のときは、押せず理由が 1 行出る
//  ・タイトル・説明・写真の説明の 3 種類の欄: 押すと欄に入る(上書き。公開はしない)・5 秒の「元に戻す」・入れたことの知らせ
//  ・上限で切る(文字単位)・空の答えと失敗は欄を変えない・待っている間に打ち直したら上書きしない・2 度押しは 1 回
//  ・そばの文が無い写真では AI を呼ばず、数えない / AI へ渡した文に、写真の場所・隠したセクション・ほかのページが入らない
//  ・編集の権限が無い人は使えない / 公開ページは変わらない / 幅 390 と PC・明るい/暗いの見た目
// 偽の AI は、このテスト用のサーバー(scripts/browser-test/run.mts が環境変数 LP_AI_FAKE=1 で起動)だけで働く。答えは設定テーブルの "lp-ai-fake" の行にテストが書いて指定する(host/ai-fake.ts)。
// 触る設定(key は settings-baseline.ts の AI_DRAFT_SETTING_KEYS)は、あったか・値まで控えて、終わりに(途中で失敗しても)元へ戻す。足す監査ログ(lp.ai_draft)は、始める前の最大の id より後のものだけを消す(その id を控える前に準備が落ちたら、何も消さない)。
// 作るページ(URL 名 p9c-a・p9c-b・p9c-c)は、作ったときの id だけを消す(同じ URL 名が既にあれば、上書きも削除もせず、はっきり失敗する)
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Locator, Page } from "@playwright/test";
import { contrast } from "@/lp/core/color";
import { normalizeLpDoc } from "@/lp/core/doc";
import { expect, openDb, test, waitSaved } from "./fixtures";
import { PIXEL_URL } from "./pixel";
import { AI_DRAFT_SETTING_KEYS, readSetting, restoreSteps, type SavedSetting, takeBaseline, writeSetting } from "./settings-baseline";
import { dumpDb, plantExisting, runAll } from "./teardown";

const SHOTS = process.env.P9C_SHOTS ?? "";
/** 見せたいところだけを撮る(要素の撮影) */
const shotEl = async (el: Locator, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await el.screenshot({ path: join(SHOTS, name) });
};
const setTheme = async (page: Page, theme: string) => {
  await page.evaluate(async (t) => {
    document.documentElement.dataset.theme = t;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  }, theme);
};

const KEYS = AI_DRAFT_SETTING_KEYS;
/**
 * 準備と後片付けの 1 回分の状態。準備がどこまで進んだか(何を控え、何を作ったか)を覚え、後片付けは進んだ分だけを戻す。
 * auditFloor = 始める前の最大の監査ログ id。null = まだ控えていない(0 とは違う。0 は「記録が 1 つも無かった」)。null のあいだは、監査ログを 1 つも消さない
 */
type Run = { baseline: Record<(typeof KEYS)[number], SavedSetting> | null; createdIds: number[]; auditFloor: number | null; ids: { a: number; b: number; c: number } };
const newRun = (): Run => ({ baseline: null, createdIds: [], auditFloor: null, ids: { a: 0, b: 0, c: 0 } });
const R = newRun(); // このファイル全体の準備・後片付けの状態
const ID = R.ids;
const SLUGS = { a: "p9c-a", b: "p9c-b", c: "p9c-c" } as const;

async function insertPage(run: Run, slug: string, title: string, doc: object, published: boolean): Promise<number> {
  const c = await openDb();
  try {
    const r = await c.execute({
      sql: "insert into lp_pages (title, slug, is_home, draft, published, published_at, updated_at) values (?, ?, 0, ?, ?, ?, ?)",
      args: [title, slug, JSON.stringify(doc), published ? JSON.stringify(doc) : null, published ? "2026-03-04T05:06:07.000Z" : null, new Date().toISOString()],
    });
    const id = Number(r.lastInsertRowid);
    run.createdIds.push(id);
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
const savedDoc = async (id: number) => {
  const c = await openDb();
  try {
    const r = await c.execute({ sql: "select draft, published from lp_pages where id = ?", args: [id] });
    return { draft: JSON.parse(String(r.rows[0].draft)) as { meta: { title: string; description: string }; sections: { id: string; props: Record<string, unknown> }[] }, published: r.rows[0].published as string | null };
  } finally {
    c.close();
  }
};

/** 始める前の最大の監査ログ id(これより後の lp.ai_draft だけが、このテストの分) */
async function maxAuditId(): Promise<number> {
  const c = await openDb();
  try {
    const r = await c.execute("select coalesce(max(id), 0) as m from audit_logs");
    return Number(r.rows[0].m);
  } finally {
    c.close();
  }
}
/** このテストの分の「AI で下書き」の記録の数(今月の使った回数のうち、このテストの分) */
async function draftRows(): Promise<number> {
  if (R.auditFloor === null) throw new Error("始める前の監査ログの控えが無いので、このテストの分を数えられない");
  const c = await openDb();
  try {
    const r = await c.execute({ sql: "select count(*) as n from audit_logs where id > ? and action = 'lp.ai_draft'", args: [R.auditFloor] });
    return Number(r.rows[0].n);
  } finally {
    c.close();
  }
}
async function plantUsage(n: number) {
  const c = await openDb();
  try {
    for (let i = 0; i < n; i++) await c.execute({ sql: "insert into audit_logs (actor, action, target_type, target_id, details, category, created_at) values ('owner', 'lp.ai_draft', 'lp', ?, null, 'site', ?)", args: [ID.a, new Date().toISOString()] });
  } finally {
    c.close();
  }
}
/** このテストの分(始める前の最大の id より後)の「AI で下書き」の記録だけを消す。始める前の最大の id を控える前(null)は、何も消さない */
async function dropDraftRows(run: Run = R) {
  if (run.auditFloor === null) return;
  const c = await openDb();
  try {
    await c.execute({ sql: "delete from audit_logs where id > ? and action = 'lp.ai_draft'", args: [run.auditFloor] });
  } finally {
    c.close();
  }
}

type Plan = { mode: "answer"; text: string } | { mode: "fail"; message: string } | { mode: "hold"; text: string };
const setFake = (plan: Plan) => writeSetting("lp-ai-fake", plan);
const setAi = (enabled: boolean, monthlyLimit: number | null) => writeSetting("ai", { lpAi: { enabled, monthlyLimit } });
const lastPrompt = async () => {
  const r = await readSetting("lp-ai-fake-last");
  return r.had ? (JSON.parse(r.value!) as { prompt: string }).prompt : null;
};

const IMG = (alt = "", caption = "") => ({ src: PIXEL_URL, caption, alt });
const HIDDEN = "HIDDEN_HEADING_NEVER_SENT";
/** ページ A: タイトル・説明が短い(要改善) / 写真 2 枚(1 枚目はキャプションあり)/ 隠したセクション */
const docA = () =>
  normalizeLpDoc({
    meta: { title: "あ", description: "あ" },
    sections: [
      { id: "h1", type: "hero", props: { title: "深煎りの一杯を、ゆっくりと。", lead: "自家焙煎のコーヒーが自慢の小さな喫茶店です。" } },
      { id: "g1", type: "gallery", props: { heading: "店内の様子", lead: "木の香りのする小さな店です。", images: [IMG("", "窓際の席"), IMG()] } },
      { id: "hid", type: "concept", hidden: true, props: { heading: HIDDEN, body: "HIDDEN_BODY_NEVER_SENT" } },
    ],
  });
/** ページ B(公開中): 公開ページが変わらないことを確かめるための 1 枚。ほかのページの文が AI へ渡らないことにも使う */
const docB = () =>
  normalizeLpDoc({
    meta: { title: "OTHER_PAGE_TITLE_NEVER_SENT", description: "あ" },
    sections: [{ id: "h1", type: "hero", props: { title: "OTHER_PAGE_HERO_NEVER_SENT" } }],
  });
/** ページ C: 写真の近くに文章がない(見出し・説明・キャプションが全部空) */
const docC = () =>
  normalizeLpDoc({
    meta: { title: "あ", description: "あ" },
    sections: [{ id: "g1", type: "gallery", props: { heading: "", lead: "", images: [IMG()] } }],
  });

/** ページ C に置くスタッフ(N1): 名前・肩書・札・紹介文・写真。bio = 紹介文(空なら名前だけ) */
const STAFF_NAME = "架空名前AB";
const docStaff = (bio: string) =>
  normalizeLpDoc({
    meta: { title: "あ", description: "あ" },
    sections: [
      {
        id: "p1",
        type: "people",
        variant: "cards",
        props: { heading: bio ? "スタッフ紹介" : "", lead: "", items: [{ name: STAFF_NAME, role: "肩書ALPHA", bio, facts: ["札ONE", "", ""], photo: PIXEL_URL, photoAlt: "" }] },
      },
    ],
  });

/** ページ A のギャラリーを写真 5 枚にしたもの(説明の 1 行が、写真の数だけ繰り返されないことを見る) */
const docGallery5 = () =>
  normalizeLpDoc({
    meta: { title: "あ", description: "あ" },
    sections: [{ id: "g1", type: "gallery", props: { heading: "店内の様子", lead: "木の香りのする小さな店です。", images: [IMG("", "窓際の席"), IMG(), IMG("", "カウンター"), IMG(), IMG()] } }],
  });

const FORBIDDEN_WORDS = ["SEO", "alt", "プロンプト", "順位が上がる", "上位表示"];

test.describe.configure({ mode: "serial" });

/** 準備。同じ URL 名のページが 1 つでもあれば、何も書かずに失敗する(上書きも削除もしない)。failAtEnd = 確かめ用: 全部作ったあとで落ちる */
async function prepare(run: Run, slugs: Record<"a" | "b" | "c", string> = SLUGS, opts: { failAtEnd?: boolean } = {}) {
  const c = await openDb();
  try {
    for (const slug of Object.values(slugs)) {
      const taken = await c.execute({ sql: "select id from lp_pages where slug = ?", args: [slug] });
      if (taken.rows.length) throw new Error(`URL 名「${slug}」のページが、すでにある。上書きも削除もしない(前の実行が途中で止まったのなら、そのページを手で消す)`);
    }
  } finally {
    c.close();
  }
  run.baseline = await takeBaseline(KEYS);
  run.auditFloor = await maxAuditId();
  const shop = run.baseline.shop.value ? (JSON.parse(run.baseline.shop.value) as object) : {};
  await writeSetting("shop", { ...shop, shopName: "テスト喫茶", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" });
  await writeSetting("permissions", { staffCanEditLp: true, staffCanPublishLp: true });
  run.ids.a = await insertPage(run, slugs.a, "p9c ページ A", docA(), false);
  run.ids.b = await insertPage(run, slugs.b, "p9c 別のページ", docB(), true);
  run.ids.c = await insertPage(run, slugs.c, "p9c ページ C", docC(), false);
  if (opts.failAtEnd) throw new Error("確かめ用に、準備の最後でわざと失敗");
}

/** 後片付け。途中の手順が失敗しても最後まで走る。進んだ分だけを戻す(控えが無い設定は触らない・始める前の監査ログは消さない) */
async function cleanup(run: Run) {
  await runAll([
    [
      "作ったページの削除",
      async () => {
        const c = await openDb();
        try {
          for (const id of run.createdIds) {
            await c.execute({ sql: "delete from lp_page_versions where page_id = ?", args: [id] });
            await c.execute({ sql: "delete from lp_assets where page_id = ?", args: [id] });
            await c.execute({ sql: "delete from lp_pages where id = ?", args: [id] });
          }
        } finally {
          c.close();
        }
      },
    ],
    ["監査ログ(lp.ai_draft)の削除", () => dropDraftRows(run)],
    ...restoreSteps(KEYS, () => run.baseline),
  ]);
}

test.beforeAll(async () => {
  await prepare(R);
});

test.afterAll(async () => {
  await cleanup(R);
});

test.beforeEach(async () => {
  await setAi(true, 300);
  await setFake({ mode: "answer", text: "ロタ珈琲の、落ち着ける店内のご案内" });
  await writeSetting("lp-ai-fake-last", { prompt: "SENTINEL_NOT_CALLED" });
  await writeSetting("permissions", { staffCanEditLp: true, staffCanPublishLp: true });
  await dropDraftRows();
  await setDraft(ID.a, docA());
  await setDraft(ID.c, docC());
});

// ---- 画面の取り方 ----
const titleBox = (page: Page) => page.locator("#lp-seo-title");
const descBox = (page: Page) => page.locator("#lp-seo-description");
const draftBtn = (page: Page, kind: "title" | "description") => page.locator(`[data-ai-draft='${kind}'] button`);
const altBtn = (page: Page, n = 1) => page.getByRole("button", { name: new RegExp(`^(AI で下書き|作っています…)（写真 ${n} の写真の説明）$`) });
const altBox = (page: Page, n = 1) => page.getByLabel(`写真 ${n} の写真の説明`, { exact: true });
const insertedNotice = (page: Page) => page.getByRole("status").filter({ hasText: "AI の下書きを入れました。内容を確かめてください" });

async function openSeoPanel(page: Page, id = ID.a) {
  await page.goto(`/admin/lp-editor/${id}`);
  await page.locator("[data-open-seo]").click();
  await expect(page.locator("[data-seo-panel]")).toBeVisible();
}
async function openAlt(page: Page, id = ID.a) {
  await openSeoPanel(page, id);
  await page.locator("[data-seo-panel] [data-seo-fix='alt']").click();
  await expect(altBox(page)).toBeVisible();
}
/** スタッフのセクション(p1)を、画面の見出しを押して選び、その内容の欄(スタッフの写真の下書きのボタン)を出す。名前があるので「写真の説明」が空でも、検索のチェックには出ない */
async function openStaff(page: Page) {
  await page.goto(`/admin/lp-editor/${ID.c}`);
  await page.locator("[data-lp-canvas] [data-section-id='p1'] h2").first().click();
  await page.getByRole("tab", { name: "内容" }).click();
  await expect(page.getByRole("button", { name: "AI で下書き（写真の説明）" })).toBeVisible();
}
/** 入れたあとの知らせを、マウスを乗せて消えないようにしてから返す(消えるのを待ち時間では測らない。画面の状態で確かめる) */
async function holdNotice(page: Page) {
  const n = insertedNotice(page);
  await expect(n).toBeVisible();
  await n.locator("[data-lp-notice]").hover();
  return n;
}
const notBlocked = (b: Locator) => expect(b).not.toHaveAttribute("aria-disabled", "true");

test.describe("使えるとき・使えないとき", () => {
  test("AI 連携がオフ: ボタンも説明の文も出ない(タイトル・説明・写真の説明のどこにも)", async ({ page }) => {
    await setAi(false, 300);
    await openSeoPanel(page);
    await expect(titleBox(page)).toBeVisible();
    await expect(descBox(page)).toBeVisible();
    await expect(page.locator("[data-ai-draft]")).toHaveCount(0);
    await page.locator("[data-seo-panel] [data-seo-fix='alt']").click();
    await expect(altBox(page)).toBeVisible();
    await expect(page.locator("[data-ai-draft]")).toHaveCount(0);
    await expect(page.getByText("AI で下書き")).toHaveCount(0);
    await expect(page.getByText("AI は写真を見ていません")).toHaveCount(0);
  });

  test("AI 連携がオン: 3 種類の欄にボタンが出て、写真の欄にだけ「写真を見ていません」の 1 行が常に出る", async ({ page }) => {
    await openSeoPanel(page);
    await expect(draftBtn(page, "title")).toBeVisible();
    await expect(draftBtn(page, "description")).toBeVisible();
    await expect(page.locator("[data-ai-draft='title'] [data-ai-draft-note], [data-ai-draft='description'] [data-ai-draft-note]")).toHaveCount(0);
    await page.locator("[data-seo-panel] [data-seo-fix='alt']").click();
    await expect(altBtn(page, 1)).toBeVisible();
    await expect(altBtn(page, 2)).toBeVisible();
    // ギャラリーの説明は、写真の一覧の上に 1 回だけ(写真の下には出ない)
    await expect(page.locator("[data-ai-draft-note]")).toHaveCount(1);
    await expect(page.locator("[data-ai-draft='alt'] [data-ai-draft-note]")).toHaveCount(0);
    await expect(page.locator("[data-ai-draft-note]")).toHaveText("AI は写真を見ていません。近くの文章から作ります");
    await expect(page.locator("[data-ai-draft-limit]")).toHaveCount(0);
    await notBlocked(altBtn(page, 1));
    // 画面の言葉(「SEO」「alt」「プロンプト」や、順位の約束を出さない)
    const text = (await page.locator("[data-ai-draft]").allInnerTexts()).join(" ");
    for (const w of FORBIDDEN_WORDS) expect(text, w).not.toContain(w);
    const labels = (await page.locator("[data-ai-draft] button").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label") ?? ""))).join(" ");
    for (const w of FORBIDDEN_WORDS) expect(labels, w).not.toContain(w);
  });

  test("今月の上限(残り 0): ボタンは押せず、理由が 1 行。押しても何も起きない・AI を呼ばない・数えない", async ({ page }) => {
    await setAi(true, 2);
    await plantUsage(2);
    await openSeoPanel(page);
    const btn = draftBtn(page, "title");
    await expect(btn).toHaveAttribute("aria-disabled", "true");
    const limit = page.locator("[data-ai-draft='title'] [data-ai-draft-limit]");
    await expect(limit).toHaveText("今月の AI の上限に達しました。翌月から使えます");
    await expect(btn).toHaveAttribute("aria-describedby", /.+/);
    await expect(page.locator("[data-ai-draft='description'] [data-ai-draft-limit]")).toBeVisible();
    await shotEl(page.locator("[data-seo-inplace='title']"), "limit-title-1280.png");
    await btn.click({ force: true }); // aria-disabled(押せない表示)のボタンは、Playwright の通常のクリックでは押せない扱いになる。実際に押されても何も起きないことを確かめる
    await expect(titleBox(page)).toHaveValue("あ");
    await expect(btn).not.toHaveAttribute("aria-busy", "true");
    expect(await lastPrompt()).toBe("SENTINEL_NOT_CALLED"); // AI を呼んでいない
    expect(await draftRows()).toBe(2); // 増えていない(植えた 2 つだけ)
    await page.locator("[data-seo-panel] [data-seo-fix='alt']").click();
    await expect(altBtn(page, 1)).toHaveAttribute("aria-disabled", "true");
    await expect(page.locator("[data-ai-draft-limit]")).toHaveCount(1);
    await expect(page.locator("[data-ai-draft-limit]")).toBeVisible();
  });

  test("残りが 1 → 使うと 0: 押せなくなり、理由が出る。記録は 1 つ増える", async ({ page }) => {
    await setAi(true, 1);
    await openSeoPanel(page);
    await notBlocked(draftBtn(page, "title"));
    await draftBtn(page, "title").click();
    await expect(titleBox(page)).toHaveValue("ロタ珈琲の、落ち着ける店内のご案内");
    await expect(draftBtn(page, "description")).toHaveAttribute("aria-disabled", "true");
    await expect(page.locator("[data-ai-draft='description'] [data-ai-draft-limit]")).toBeVisible();
    expect(await draftRows()).toBe(1);
    await waitSaved(page);
  });
});

test.describe("ギャラリー: 説明の 1 行は、写真の一覧の上に 1 回だけ", () => {
  for (const vp of [390, 1280]) {
    test(`幅 ${vp}: 写真 5 枚でも説明は 1 回・各ボタンがそれを指す。上限のときも 1 回で、上限の 1 行も指す。写真の下には出ない`, async ({ page }) => {
      await page.setViewportSize({ width: vp, height: vp === 390 ? 844 : 900 });
      const NOTE = "AI は写真を見ていません。近くの文章から作ります";
      const LIMIT = "今月の AI の上限に達しました。翌月から使えます";
      await setDraft(ID.a, docGallery5());
      const check = async (limited: boolean) => {
        await openAlt(page);
        for (let n = 1; n <= 5; n++) await expect(altBtn(page, n)).toBeVisible();
        const note = page.locator("[data-ai-draft-note]");
        await expect(note).toHaveCount(1);
        await expect(note).toHaveText(NOTE);
        const noteId = (await note.getAttribute("id")) ?? "";
        expect(noteId).not.toBe("");
        const limit = page.locator("[data-ai-draft-limit]");
        await expect(limit).toHaveCount(limited ? 1 : 0);
        const limitId = limited ? ((await limit.getAttribute("id")) ?? "") : "";
        if (limited) await expect(limit).toHaveText(LIMIT);
        // 写真ごとの下には、説明も上限の 1 行も出ない
        await expect(page.locator("[data-ai-draft='alt'] [data-ai-draft-note], [data-ai-draft='alt'] [data-ai-draft-limit]")).toHaveCount(0);
        // 説明は「写真の一覧の上」: 1 枚目のボタンより前にある(文書の順)
        expect(await note.evaluate((el, sel) => !!(el.compareDocumentPosition(document.querySelector(sel)!) & Node.DOCUMENT_POSITION_FOLLOWING), "[data-ai-draft='alt']")).toBe(true);
        for (let n = 1; n <= 5; n++) {
          const ids = ((await altBtn(page, n).getAttribute("aria-describedby")) ?? "").split(" ").filter(Boolean);
          expect(ids, `写真 ${n}`).toEqual(limited ? [noteId, limitId] : [noteId]);
          if (limited) await expect(altBtn(page, n)).toHaveAttribute("aria-disabled", "true");
          else await expect(altBtn(page, n)).not.toHaveAttribute("aria-disabled", "true");
        }
        // 読み上げ用の説明として、結ばれた先の文が取れる
        const described = await page.evaluate(
          (id) =>
            (document.getElementById(id) ? [...document.querySelectorAll("[data-ai-draft='alt'] button")] : []).map((b) =>
              (b.getAttribute("aria-describedby") ?? "").split(" ").map((i) => document.getElementById(i)?.textContent ?? "").join(" / "),
            ),
          noteId,
        );
        expect(described).toHaveLength(5);
        for (const d of described) expect(d).toBe(limited ? `${NOTE} / ${LIMIT}` : NOTE);
        // 44px 以上・はみ出さない
        const small = await page.locator("[data-ai-draft] button").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height).filter((h) => h < 43.5));
        expect(small).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        if (SHOTS) {
          // 証拠の画像用: 説明の 1 行(と 1 枚目の写真の欄)が見える位置までサイドバーを動かし、画面ぜんたいを撮る
          await note.evaluate((el) => el.scrollIntoView({ block: "start" }));
          for (const theme of ["light", "dark"]) {
            await setTheme(page, theme);
            mkdirSync(SHOTS, { recursive: true });
            await page.screenshot({ path: join(SHOTS, `gallery5-${limited ? "limit" : "normal"}-${theme}-${vp}.png`) });
          }
          await setTheme(page, "light");
        }
      };
      await check(false);
      await setAi(true, 2);
      await plantUsage(2);
      await check(true);
    });
  }
});

test.describe("欄に入る・元に戻す", () => {
  test("タイトル: 押すと欄に入る(上書き)・知らせ(role=status)・欄へフォーカス・保存される・記録が 1 つ増える", async ({ page }) => {
    await openSeoPanel(page);
    await expect(titleBox(page)).toHaveValue("あ"); // 前の文がある欄でも、そのまま置きかわる
    const before = await draftRows();
    await draftBtn(page, "title").click();
    await expect(titleBox(page)).toHaveValue("ロタ珈琲の、落ち着ける店内のご案内");
    const notice = await holdNotice(page);
    await expect(notice.locator("[data-lp-notice]")).toHaveAttribute("data-notice-ms", "5000");
    await expect(notice.getByRole("button", { name: "元に戻す", exact: true })).toBeVisible();
    await expect(titleBox(page)).toBeFocused();
    await shotEl(notice, "notice-inserted-1280.png");
    await shotEl(page.locator("[data-seo-inplace='title']"), "title-after-1280.png");
    await expect.poll(async () => (await savedDoc(ID.a)).draft.meta.title).toBe("ロタ珈琲の、落ち着ける店内のご案内");
    expect(await draftRows()).toBe(before + 1);
    // 公開はしない
    expect((await savedDoc(ID.a)).published).toBeNull();
    // 記録: ページ・欄の種類・文字数・提供元・モデルだけ。文章は入らない
    const c = await openDb();
    try {
      const r = await c.execute({ sql: "select target_type, target_id, details from audit_logs where id > ? and action = 'lp.ai_draft'", args: [R.auditFloor] });
      expect(r.rows).toHaveLength(1);
      expect(Number(r.rows[0].target_id)).toBe(ID.a);
      const d = JSON.parse(String(r.rows[0].details)) as Record<string, unknown>;
      expect(Object.keys(d).sort()).toEqual(["chars", "field", "model", "provider"]);
      expect(d.field).toBe("title");
      expect(d.chars).toBe(Array.from("ロタ珈琲の、落ち着ける店内のご案内").length);
      expect(JSON.stringify(d)).not.toContain("ロタ珈琲");
    } finally {
      c.close();
    }
  });

  test("説明: 押すと欄に入る(改行は残る)", async ({ page }) => {
    await setFake({ mode: "answer", text: "1 行目です。\r\n\r\n\r\n2 行目です。" });
    await openSeoPanel(page);
    await draftBtn(page, "description").click();
    await expect(descBox(page)).toHaveValue("1 行目です。\n\n2 行目です。");
    await expect(insertedNotice(page)).toBeVisible();
    await expect(descBox(page)).toBeFocused();
    await waitSaved(page);
  });

  test("写真の説明: 押すとその写真の欄に入る(1 枚目だけ。2 枚目は変わらない)・保存される", async ({ page }) => {
    await setFake({ mode: "answer", text: "窓際の席の写真" });
    await openAlt(page);
    await altBtn(page, 1).click();
    await expect(altBox(page, 1)).toHaveValue("窓際の席の写真");
    await expect(altBox(page, 2)).toHaveValue("");
    await expect(insertedNotice(page)).toBeVisible();
    await expect(altBox(page, 1)).toBeFocused();
    await shotEl(page.locator("[data-ai-draft='alt']").first().locator("xpath=.."), "alt-after-1280.png");
    await expect.poll(async () => (await savedDoc(ID.a)).draft.sections.find((s) => s.id === "g1")!.props.images).toMatchObject([{ alt: "窓際の席の写真" }, { alt: "" }]);
    expect((await savedDoc(ID.a)).published).toBeNull();
  });

  test("「元に戻す」: 前の値に戻る(欄・保存された値とも)。知らせは消える。待ち時間では確かめず、画面の状態で確かめる", async ({ page }) => {
    await openSeoPanel(page);
    await draftBtn(page, "title").click();
    await expect(titleBox(page)).toHaveValue("ロタ珈琲の、落ち着ける店内のご案内");
    await insertedNotice(page).getByRole("button", { name: "元に戻す", exact: true }).click();
    await expect(titleBox(page)).toHaveValue("あ");
    await expect(insertedNotice(page)).toHaveCount(0);
    await expect.poll(async () => (await savedDoc(ID.a)).draft.meta.title).toBe("あ");
    await waitSaved(page);
    // 写真の説明も同じ
    await page.locator("[data-seo-panel] [data-seo-fix='alt']").click();
    await altBtn(page, 1).click();
    await expect(altBox(page, 1)).not.toHaveValue("");
    await insertedNotice(page).getByRole("button", { name: "元に戻す", exact: true }).click();
    await expect(altBox(page, 1)).toHaveValue("");
    await expect.poll(async () => (await savedDoc(ID.a)).draft.sections.find((s) => s.id === "g1")!.props.images).toMatchObject([{ alt: "" }, { alt: "" }]);
  });

  test("もう入っている文を、新しい下書きで置きかえてもよい(置きかえたあとも「元に戻す」で戻る)", async ({ page }) => {
    await openSeoPanel(page);
    await titleBox(page).fill("自分で書いたタイトル");
    await draftBtn(page, "title").click();
    await expect(titleBox(page)).toHaveValue("ロタ珈琲の、落ち着ける店内のご案内");
    await insertedNotice(page).getByRole("button", { name: "元に戻す", exact: true }).click();
    await expect(titleBox(page)).toHaveValue("自分で書いたタイトル");
    await waitSaved(page);
  });

  test("答えが欄にある文と同じなら、「元に戻す」は出さない(戻す先がない)", async ({ page }) => {
    await setFake({ mode: "answer", text: "あ" });
    await openSeoPanel(page);
    await draftBtn(page, "title").click();
    await expect(insertedNotice(page)).toBeVisible();
    await expect(insertedNotice(page).getByRole("button", { name: "元に戻す", exact: true })).toHaveCount(0);
  });
});

test.describe("返ってきた文の扱い", () => {
  test("長い答えは上限で切る(文字単位): タイトル 70・説明 200・写真の説明 80", async ({ page }) => {
    await openAlt(page);
    await setFake({ mode: "answer", text: "あ".repeat(300) });
    await altBtn(page, 1).click();
    await expect(altBox(page, 1)).toHaveValue("あ".repeat(80));
    await waitSaved(page);
    await openSeoPanel(page);
    await draftBtn(page, "title").click();
    await expect(titleBox(page)).toHaveValue("あ".repeat(70));
    await expect(page.locator("[data-seo-inplace='title'] [data-seo-count]")).toContainText("70 / 70 文字");
    await draftBtn(page, "description").click();
    await expect(descBox(page)).toHaveValue("あ".repeat(200));
    await waitSaved(page);
    const m = (await savedDoc(ID.a)).draft.meta;
    expect(Array.from(m.title)).toHaveLength(70);
    expect(Array.from(m.description)).toHaveLength(200);
  });

  test("上限の境目の「𠮷」・絵文字は、文字の途中で切らない", async ({ page }) => {
    await openSeoPanel(page);
    await setFake({ mode: "answer", text: `${"あ".repeat(69)}𠮷あ` });
    await draftBtn(page, "title").click();
    await expect(titleBox(page)).toHaveValue(`${"あ".repeat(69)}𠮷`);
    await setFake({ mode: "answer", text: `${"あ".repeat(199)}😀あ` });
    await draftBtn(page, "description").click();
    await expect(descBox(page)).toHaveValue(`${"あ".repeat(199)}😀`);
    await waitSaved(page);
    const m = (await savedDoc(ID.a)).draft.meta;
    expect(m.title.isWellFormed() && m.description.isWellFormed()).toBe(true);
  });

  test("HTML の記号と改行: 文字として入る(タグにはならない)。タイトルは 1 行になる", async ({ page }) => {
    await setFake({ mode: "answer", text: "<b>ロタ珈琲</b>\n<script>alert(1)</script>\n&amp; 店" });
    await openSeoPanel(page);
    await draftBtn(page, "title").click();
    await expect(titleBox(page)).toHaveValue("<b>ロタ珈琲</b> <script>alert(1)</script> &amp; 店");
    await expect(page.locator("[data-seo-panel] b")).toHaveCount(0);
    await waitSaved(page);
    expect((await savedDoc(ID.a)).draft.meta.title).toBe("<b>ロタ珈琲</b> <script>alert(1)</script> &amp; 店");
  });

  test("空の答え・空白だけの答え: 欄は変わらず、理由が 1 行。数えない・知らせは出ない・フォーカスはボタン", async ({ page }) => {
    await openSeoPanel(page);
    for (const text of ["", "  \n  "]) {
      await setFake({ mode: "answer", text });
      await draftBtn(page, "title").click();
      const msg = page.locator("[data-ai-draft='title'] [data-ai-draft-msg]");
      await expect(msg).toHaveText("AI から下書きが返ってきませんでした。もう一度お試しください");
      await expect(msg).toHaveAttribute("role", "alert");
      await expect(titleBox(page)).toHaveValue("あ");
      await expect(draftBtn(page, "title")).toBeFocused();
      await expect(insertedNotice(page)).toHaveCount(0);
      await expect(draftBtn(page, "title")).not.toHaveAttribute("aria-busy", "true");
      // 打ち直すと、前の失敗の 1 行は消える
      await titleBox(page).fill("い");
      await expect(msg).toHaveCount(0);
      await titleBox(page).fill("あ");
    }
    expect(await draftRows()).toBe(0);
  });

  test("AI の失敗: 欄は変わらず、1 行の理由。数えない。もう一度押せる", async ({ page }) => {
    await setFake({ mode: "fail", message: "AI に問い合わせできませんでした(テスト)" });
    await openAlt(page);
    await altBtn(page, 1).click();
    const msg = page.locator("[data-ai-draft='alt'] [data-ai-draft-msg]").first();
    await expect(msg).toHaveText("AI に問い合わせできませんでした(テスト)");
    await expect(altBox(page, 1)).toHaveValue("");
    await expect(altBtn(page, 1)).toBeFocused();
    await expect(insertedNotice(page)).toHaveCount(0);
    await shotEl(page.locator("[data-ai-draft='alt']").first().locator("xpath=.."), "failure-alt-1280.png");
    expect(await draftRows()).toBe(0);
    await setFake({ mode: "answer", text: "窓際の席" });
    await altBtn(page, 1).click();
    await expect(altBox(page, 1)).toHaveValue("窓際の席");
    await expect(msg).toHaveCount(0);
    expect(await draftRows()).toBe(1);
    await waitSaved(page);
  });
});

test.describe("待っている間", () => {
  test("「作っています…」・押せない・2 度押しても AI は 1 回・終わると戻る", async ({ page }) => {
    await setFake({ mode: "hold", text: "待ったあとの下書き" });
    await openSeoPanel(page);
    const btn = draftBtn(page, "title");
    await btn.click();
    await expect(btn).toHaveText("作っています…");
    await expect(btn).toHaveAttribute("aria-busy", "true");
    await expect(btn).toHaveAttribute("aria-disabled", "true");
    await shotEl(page.locator("[data-seo-inplace='title']"), "waiting-title-1280.png");
    await btn.click({ force: true });
    await btn.press("Enter");
    await expect(btn).toHaveText("作っています…");
    await setFake({ mode: "answer", text: "待ったあとの下書き" });
    await expect(titleBox(page)).toHaveValue("待ったあとの下書き");
    await expect(btn).toHaveText("AI で下書き");
    await expect(btn).not.toHaveAttribute("aria-busy", "true");
    expect(await draftRows(), "2 度押しても 1 回だけ").toBe(1);
    await waitSaved(page);
  });

  test("待っている間に、人が欄を書きかえたら、上書きしない(1 行で知らせる・フォーカスはボタン)", async ({ page }) => {
    await setFake({ mode: "hold", text: "AI の下書き" });
    await openSeoPanel(page);
    const btn = draftBtn(page, "title");
    await btn.click();
    await expect(btn).toHaveAttribute("aria-busy", "true");
    await titleBox(page).fill("待っている間に自分で書いた");
    await setFake({ mode: "answer", text: "AI の下書き" });
    const msg = page.locator("[data-ai-draft='title'] [data-ai-draft-msg]");
    await expect(msg).toHaveText("入力が変わったので、下書きは入れませんでした");
    await expect(titleBox(page)).toHaveValue("待っている間に自分で書いた");
    await expect(btn).toBeFocused();
    await expect(insertedNotice(page)).toHaveCount(0);
    await waitSaved(page);
    expect((await savedDoc(ID.a)).draft.meta.title).toBe("待っている間に自分で書いた");
  });
});

test.describe("写真: そばの文が無いとき・AI へ渡す文", () => {
  test("そばの文が無い写真: AI を呼ばず・数えず、その場に 1 行(写真に写っているものを書いてもらう)", async ({ page }) => {
    await openAlt(page, ID.c);
    await altBtn(page, 1).click();
    const msg = page.locator("[data-ai-draft='alt'] [data-ai-draft-msg]").first();
    await expect(msg).toHaveText("近くに文章がないので、下書きを作れません。写真に写っているものを短く書いてください");
    await expect(altBox(page, 1)).toHaveValue("");
    await expect(altBtn(page, 1)).toBeFocused();
    expect(await lastPrompt(), "AI を呼んでいない").toBe("SENTINEL_NOT_CALLED");
    expect(await draftRows(), "数えていない").toBe(0);
    await shotEl(page.locator("[data-ai-draft='alt']").first().locator("xpath=.."), "no-nearby-text-1280.png");
    // 近くに文を足したら、作れる
    await page.getByLabel("写真 1 のキャプション").fill("カウンター席");
    await altBtn(page, 1).click();
    await expect(altBox(page, 1)).not.toHaveValue("");
    expect(await draftRows()).toBe(1);
    await waitSaved(page);
  });

  test("スタッフの写真: AI へ渡した文に、スタッフの名前・肩書・札は入らない(紹介文は入る)。説明の 1 行は、その写真の下に出たまま", async ({ page }) => {
    await setDraft(ID.c, docStaff("紹介文ONE"));
    await openStaff(page);
    const btn = page.getByRole("button", { name: "AI で下書き（写真の説明）" });
    await expect(btn).toBeVisible();
    const note = page.locator("[data-ai-draft='alt'] [data-ai-draft-note]");
    await expect(note).toHaveCount(1);
    await expect(btn).toHaveAttribute("aria-describedby", (await note.getAttribute("id")) ?? "");
    await btn.click();
    await expect(insertedNotice(page)).toBeVisible();
    const sent = await lastPrompt();
    expect(sent, "AI を呼んだ").not.toBe("SENTINEL_NOT_CALLED");
    expect(sent).toContain("紹介文ONE");
    for (const w of [STAFF_NAME, "架空名前", "肩書ALPHA", "札ONE", "近くの文字"]) expect(sent, w).not.toContain(w);
    expect(await draftRows()).toBe(1);
  });

  test("名前だけのスタッフの写真: AI を呼ばず・数えず、「近くに文章がないので…」の 1 行が出る", async ({ page }) => {
    await setDraft(ID.c, docStaff(""));
    await openStaff(page);
    const btn = page.getByRole("button", { name: "AI で下書き（写真の説明）" });
    await expect(btn).toBeVisible();
    await btn.click();
    await expect(page.locator("[data-ai-draft='alt'] [data-ai-draft-msg]")).toHaveText("近くに文章がないので、下書きを作れません。写真に写っているものを短く書いてください");
    expect(await lastPrompt(), "AI を呼んでいない").toBe("SENTINEL_NOT_CALLED");
    expect(await draftRows(), "数えていない").toBe(0);
  });

  test("AI へ渡した文: 店名・ページの名前・表示中の見出しと文章は入り、写真の場所・隠したセクション・ほかのページ・電話・住所は入らない", async ({ page }) => {
    await openAlt(page);
    await altBtn(page, 1).click();
    await expect(altBox(page, 1)).not.toHaveValue("");
    const alt = (await lastPrompt())!;
    expect(alt).toContain("テスト喫茶");
    expect(alt).toContain("p9c ページ A");
    expect(alt).toContain("窓際の席");
    expect(alt).toContain("店内の様子");
    await waitSaved(page);
    await openSeoPanel(page);
    await draftBtn(page, "description").click();
    await expect(descBox(page)).not.toHaveValue("あ");
    const desc = (await lastPrompt())!;
    expect(desc).toContain("深煎りの一杯を、ゆっくりと。");
    expect(desc).toContain("木の香りのする小さな店です。");
    for (const p of [alt, desc]) {
      for (const bad of [PIXEL_URL, "site-assets", "/uploads/", "http", HIDDEN, "HIDDEN_BODY", "OTHER_PAGE", "03-1234-5678", "東京都千代田区"]) expect(p, bad).not.toContain(bad);
    }
    await waitSaved(page);
  });
});

test.describe("公開ページ・権限", () => {
  test("公開ページは変わらない: AI で下書きを入れて保存しても、公開中のページの HTML は同じ・公開版の中身も同じ", async ({ page }) => {
    await page.request.get("/p9c-b"); // 1 回目は、Next が初回だけ付ける印(next-size-adjust など)で形が違うので、2 回目と比べる
    const before = await (await page.request.get("/p9c-b")).text();
    expect(before).toContain("OTHER_PAGE_HERO_NEVER_SENT");
    const published = (await savedDoc(ID.b)).published;
    await openSeoPanel(page, ID.b);
    await draftBtn(page, "description").click();
    await expect(descBox(page)).toHaveValue("ロタ珈琲の、落ち着ける店内のご案内");
    await waitSaved(page);
    await expect.poll(async () => (await savedDoc(ID.b)).draft.meta.description).toBe("ロタ珈琲の、落ち着ける店内のご案内");
    const after = await (await page.request.get("/p9c-b")).text();
    expect(after).toBe(before);
    expect((await savedDoc(ID.b)).published).toBe(published);
    await setDraft(ID.b, docB());
  });

  test("編集の権限が無い人: 編集画面へは入れず、ボタンも出ない", async ({ page }) => {
    const staff = process.env.BROWSER_TEST_STAFF_PASSWORD;
    expect(staff, "スタッフ用のパスワードが渡されている").toBeTruthy();
    await writeSetting("permissions", { staffCanEditLp: false, staffCanPublishLp: false });
    await page.context().clearCookies();
    await page.goto("/admin/login");
    await page.getByLabel("パスワード").fill(staff!);
    await page.getByRole("button", { name: "ログイン" }).click();
    await page.waitForURL((u) => !u.pathname.endsWith("/admin/login"));
    await page.goto(`/admin/lp-editor/${ID.a}`);
    await expect(page).not.toHaveURL(/\/admin\/lp-editor\//);
    await expect(page.locator("[data-ai-draft]")).toHaveCount(0);
    expect(await lastPrompt()).toBe("SENTINEL_NOT_CALLED");
    expect(await draftRows()).toBe(0);
  });
});

test.describe("見た目(幅 390 と PC・明るい/暗い)", () => {
  /** 色の測り方(canvas で色を 1 画素にして読む) */
  const MEASURE_LIB = `
    const cv = document.createElement("canvas"); cv.width = cv.height = 1; const cx = cv.getContext("2d", { willReadFrequently: true });
    const toRgb = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 }; };
    const bgOf = (el) => { let e = el; let acc = null; while (e) { const c = toRgb(getComputedStyle(e).backgroundColor); if (c.a > 0) { if (c.a >= 1) return acc ? mix(acc, c) : c; acc = acc ? mix(acc, c) : c; } e = e.parentElement; } return acc ?? { r: 255, g: 255, b: 255, a: 1 }; };
    const mix = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
    const hex = (c) => "#" + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  `;
  const MEASURE = `(() => {
    ${MEASURE_LIB}
    return [...document.querySelectorAll("[data-ai-draft] button, [data-ai-draft-note], [data-ai-draft-limit], [data-ai-draft-msg]")]
      .filter((el) => el.offsetParent !== null)
      .map((el) => ({ label: el.tagName + ":" + (el.getAttribute("data-ai-draft-note") !== null ? "note" : el.getAttribute("data-ai-draft-limit") !== null ? "limit" : el.getAttribute("data-ai-draft-msg") !== null ? "msg" : "button"), fg: hex(toRgb(getComputedStyle(el).color)), bg: hex(bgOf(el)) }));
  })()`;
  const rows: { state: string; vp: number; theme: string; label: string; fg: string; bg: string; ratio: number }[] = [];
  const measure = async (page: Page, state: string) => {
    const vp = page.viewportSize()!.width;
    for (const theme of ["light", "dark"]) {
      await setTheme(page, theme);
      const got = (await page.evaluate(MEASURE)) as { label: string; fg: string; bg: string }[];
      expect(got.length, `${state} ${vp} ${theme}: 測れた場所`).toBeGreaterThanOrEqual(2);
      for (const g of got) rows.push({ state, vp, theme, ...g, ratio: Math.round(contrast(g.fg, g.bg) * 100) / 100 });
    }
    await setTheme(page, "light");
  };
  const fit = async (page: Page, state: string) => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${state}: 横にはみ出さない`).toBe(true);
    const small = await page.locator("[data-ai-draft] button").evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => e.getBoundingClientRect().height).filter((h) => h < 43.5));
    expect(small, `${state}: 44px 未満のボタン`).toEqual([]);
    const box = await page.locator("[data-ai-draft]").evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => ({ r: e.getBoundingClientRect().right, w: window.innerWidth })));
    for (const b of box) expect(b.r, `${state}: 右にはみ出さない`).toBeLessThanOrEqual(b.w + 0.5);
  };

  for (const vp of [390, 1280]) {
    test(`幅 ${vp}: 3 種類のボタン(通常)・失敗・上限・待っている間。はみ出さない・44px 以上・文字の対比 4.5:1 以上(明るい/暗い)`, async ({ page }) => {
      await page.setViewportSize({ width: vp, height: vp === 390 ? 844 : 900 });
      const tag = `${vp}`;
      // 通常: タイトル・説明・写真
      await openSeoPanel(page);
      await expect(draftBtn(page, "title")).toBeVisible();
      await fit(page, "通常");
      for (const theme of ["light", "dark"]) {
        await setTheme(page, theme);
        await shotEl(page.locator("[data-seo-inplace='title']"), `button-title-${theme}-${tag}.png`);
        await shotEl(page.locator("[data-seo-inplace='description']"), `button-description-${theme}-${tag}.png`);
      }
      await setTheme(page, "light");
      await measure(page, "通常");
      await page.locator("[data-seo-panel] [data-seo-fix='alt']").click();
      await expect(altBtn(page, 1)).toBeVisible();
      await fit(page, "通常(写真)");
      for (const theme of ["light", "dark"]) {
        await setTheme(page, theme);
        await shotEl(page.locator("[data-ai-draft='alt']").first().locator("xpath=.."), `button-alt-${theme}-${tag}.png`);
      }
      await setTheme(page, "light");
      await measure(page, "通常(写真)");

      // 失敗(1 行の理由)
      await setFake({ mode: "fail", message: "AI に問い合わせできませんでした(テスト)" });
      await altBtn(page, 1).click();
      await expect(page.locator("[data-ai-draft-msg]").first()).toBeVisible();
      await fit(page, "失敗");
      await measure(page, "失敗");
      for (const theme of ["light", "dark"]) {
        await setTheme(page, theme);
        await shotEl(page.locator("[data-ai-draft='alt']").first().locator("xpath=.."), `failure-alt-${theme}-${tag}.png`);
      }
      await setTheme(page, "light");

      // 待っている間
      await setFake({ mode: "hold", text: "窓際の席" });
      await altBtn(page, 1).click();
      await expect(altBtn(page, 1)).toHaveAttribute("aria-busy", "true");
      await fit(page, "待っている間");
      await measure(page, "待っている間");
      for (const theme of ["light", "dark"]) {
        await setTheme(page, theme);
        await shotEl(page.locator("[data-ai-draft='alt']").first().locator("xpath=.."), `waiting-alt-${theme}-${tag}.png`);
      }
      await setTheme(page, "light");
      await setFake({ mode: "answer", text: "窓際の席" });
      await expect(altBox(page, 1)).toHaveValue("窓際の席");
      // 入れたあとの知らせ
      await holdNotice(page);
      const nb = (await insertedNotice(page).boundingBox())!;
      expect(nb.x).toBeGreaterThanOrEqual(0);
      expect(nb.x + nb.width).toBeLessThanOrEqual(vp + 0.5);
      for (const b of await insertedNotice(page).getByRole("button").all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      await shotEl(insertedNotice(page), `notice-inserted-${tag}.png`);
      await waitSaved(page);

      // 上限
      await setAi(true, 1);
      await page.reload();
      await page.locator("[data-open-seo]").click();
      await expect(draftBtn(page, "title")).toHaveAttribute("aria-disabled", "true");
      await fit(page, "上限");
      await measure(page, "上限");
      for (const theme of ["light", "dark"]) {
        await setTheme(page, theme);
        await shotEl(page.locator("[data-seo-inplace='title']"), `limit-title-${theme}-${tag}.png`);
      }
      await setTheme(page, "light");
      await waitSaved(page);
    });
  }

  test("文字の対比の一覧(まとめ)", async () => {
    // 上の 2 つのテストで集めた全部の色を、まとめて確かめる(証拠として一覧も書き出す)
    expect(rows.length).toBeGreaterThan(0);
    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      writeFileSync(join(SHOTS, "contrast.json"), JSON.stringify(rows, null, 1));
    }
    for (const r of rows) expect(r.ratio, `${r.state} ${r.vp} ${r.theme} ${r.label} ${r.fg} on ${r.bg}`).toBeGreaterThanOrEqual(4.5);
  });
});

// ---- 準備が途中で落ちても、始める前の状態へ全部戻る(PR #27 修正 1 の N2) ----
test.describe("準備・後片付け", () => {
  const nest = () => {
    const tag = Math.random().toString(36).slice(2, 8);
    return { a: `p9c-nest-${tag}-a`, b: `p9c-nest-${tag}-b`, c: `p9c-nest-${tag}-c` };
  };
  /** 監査ログの全部(始める前からある記録を含む)を、行ごと 1 つの文字にする */
  const dumpAudit = async () => {
    const c = await openDb();
    try {
      const r = await c.execute("select * from audit_logs order by id");
      return JSON.stringify(r.rows.map((row) => Object.fromEntries(r.columns.map((k) => [k, row[k as never] ?? null]))));
    } finally {
      c.close();
    }
  };
  /** 監査ログへ「AI で下書き」の記録を n 個足す。足した id を返す */
  const plantAudit = async (n: number): Promise<number[]> => {
    const c = await openDb();
    try {
      const ids: number[] = [];
      for (let i = 0; i < n; i++) {
        const r = await c.execute({ sql: "insert into audit_logs (actor, action, target_type, target_id, details, category, created_at) values ('owner', 'lp.ai_draft', 'lp', 1, null, 'site', ?)", args: ["2025-01-02T03:04:05.000Z"] });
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
  const all = async () => `${await dumpDb()}\n${await dumpAudit()}`;

  test("同じ URL 名の公開済みページと、始める前からある lp.ai_draft の記録があると、準備は何も作らずに失敗し、後片付けのあとも全部同じ", async () => {
    const slugs = nest();
    const existingId = await plantExisting(slugs.b); // 公開済み・版の履歴・素材つきの既存のページ
    const planted = await plantAudit(1); // 始める前からある「AI で下書き」の記録
    try {
      const before = await all();
      const run = newRun();
      await expect(prepare(run, slugs)).rejects.toThrow(/すでにある/);
      expect(run.auditFloor, "監査ログの控えは、まだ取っていない(0 ではない)").toBeNull();
      expect(run.createdIds).toEqual([]);
      await cleanup(run); // 控えが取れていない状態でも、確認で失敗せず最後まで走る
      expect(await all(), "ページ・版・素材・設定・監査の記録の全部が、始める前と同じ(既存の lp.ai_draft の記録も残る)").toBe(before);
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

  test("準備が作ったあとの最後で落ちても、後片付けのあと全部同じ(作ったページ・設定が戻り、このテストの分の監査ログだけが消え、始める前の分は残る)", async () => {
    const planted = await plantAudit(1);
    try {
      const before = await all();
      const run = newRun();
      await expect(prepare(run, nest(), { failAtEnd: true })).rejects.toThrow(/確かめ用/);
      expect(run.auditFloor, "監査ログの控えを取ったあとで落ちた").not.toBeNull();
      expect(await all(), "準備は実際に途中まで進んでいる").not.toBe(before);
      await plantAudit(2); // このテストの分(控えより後)の記録
      await cleanup(run);
      expect(await all(), "全部が、始める前と同じ").toBe(before);
    } finally {
      await dropAudit(planted);
    }
  });
});
