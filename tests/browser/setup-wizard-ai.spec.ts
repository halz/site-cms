// かんたん開設の AI(P11b。材料から下書きを作る)を、本物の Chromium で確かめる。外(本物の AI・Instagram・Google・SNS)へは通信しない:
//  ・AI は偽の AI だけ(サーバーを LP_AI_FAKE=1 で起動。答えは設定の行 lp-ai-fake にテストが書く。渡された文は lp-ai-fake-last に残る)
//  ・Instagram は、テストが DB に置いた架空の接続・投稿(最後の取り込みを未来にして、取り込みを走らせない)
// 確かめること:
//  ・手順 2: 4 つの手順の印・説明・残りの回数・文章の数・Instagram(未設定/連携済み・6 件まで)・「AI に渡す内容を見る」・端末に残す入力
//  ・待つ画面: 始まり・「やめる」でページが変わらない・30 秒/90 秒(page.clock で時計を進める。固定の待ちは使わない)・閉じる前の確認
//  ・失敗の画面: つながらない・回数切れ・設定オフ・読み取れない・Instagram・形の違い(どれもページは変わらない)
//  ・手順 4: 札・出どころの印・空にした欄 / 渡した文(材料だけ・選んでいない投稿は無い)/ 監査ログ(本文なし)/ 公開ページに印・案内が出ない
// 作るページは、作ったときの id だけを消す。設定・接続・投稿は、あったか・値まで控えて(接続はテスト用の行だけ)、終わりに(途中で失敗しても)元へ戻す。
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Locator, Page, Route } from "@playwright/test";
import { contrast } from "@/lp/core/color";
import { expect, openDb, test } from "./fixtures";
import { PIXEL_PNG } from "./pixel";
import { AI_DRAFT_SETTING_KEYS, readSetting, restoreSteps, type SavedSetting, takeBaseline, writeSetting } from "./settings-baseline";
import { runAll } from "./teardown";

const SHOTS = process.env.P11B_SHOTS ?? "";
const shot = async (page: Page, name: string, fullPage = true) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, name), fullPage });
};

/** 証拠の文書(P11B_SHOTS があるときだけ書く) */
const evidence = (name: string, text: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  writeFileSync(join(SHOTS, name), text);
};
const fingerprint = (r: { draft: string; updatedAt: string }) => `updated_at=${r.updatedAt} draft_sha256=${createHash("sha256").update(r.draft).digest("hex")} draft_bytes=${r.draft.length}`;

/** 見せたい場所を画面の中ほどに出してから、いまの画面を撮る(画面の中の領域がスクロールするので、全体撮りでは下が切れる) */
const shotAt = async (page: Page, target: Locator, name: string) => {
  if (!SHOTS) return;
  await target.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await shot(page, name, false);
};

const KEYS = AI_DRAFT_SETTING_KEYS;
let baseline: Record<(typeof KEYS)[number], SavedSetting> | null = null;
let auditFloor: number | null = null;
const created: number[] = [];
const mediaIds: string[] = [];
let madeIg = false;

const SHOP = { shopName: "テスト喫茶", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" };
const PASTE = "創業の想いです。やさしい時間を過ごせる美容室です。カット 5,500 円。";
const NUM = String(Date.now());
const mid = (n: number) => `${NUM}${n}`;
const IG_TEXT = (n: number) => `投稿${n}の本文です`;

const setAi = (enabled: boolean, monthlyLimit: number | null = null) => writeSetting("ai", { lpAi: { enabled, monthlyLimit } });
const setPlan = (plan: Record<string, unknown>) => writeSetting("lp-ai-fake", plan);
/** 料金表の 1 行目の価格(n=3)と、コンセプトの見出し(n=2)・本文を答える。本文の出どころだけ変えられる */
const answerJson = (bodySource: "paste" | "instagram" = "paste", body = "やさしい時間を、ゆっくりお過ごしください") => ({
  sections: [
    { n: 2, fields: [{ path: "heading", value: "やさしい時間を", source: "paste" }, { path: "body", value: body, source: bodySource }] },
    { n: 3, fields: [{ path: "categories.0.rows.0.price", value: "¥5,500", source: "paste" }, { path: "categories.0.rows.1.price", value: "¥8,800", source: "paste" }] },
  ],
});
const answerWith = (json: unknown) => setPlan({ mode: "answer", json });

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  const c = await openDb();
  try {
    if ((await c.execute("select 1 from social_connections where provider = 'instagram'")).rows.length) throw new Error("Instagram の接続が、すでにある。上書きも削除もしない(前の実行が途中で止まったのなら、その行を手で消す)");
    auditFloor = Number((await c.execute("select coalesce(max(id), 0) as m from audit_logs")).rows[0].m);
  } finally {
    c.close();
  }
  baseline = await takeBaseline(KEYS);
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
      "投稿・接続の削除(このテストが置いた行だけ)",
      async () => {
        const c = await openDb();
        try {
          for (const id of mediaIds) await c.execute({ sql: "delete from instagram_media where id = ?", args: [id] });
          if (madeIg) await c.execute({ sql: "delete from social_connections where provider = 'instagram'" });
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
          await c.execute({ sql: "delete from audit_logs where id > ? and action in ('lp.create','lp.update','lp.home','lp.settings','lp.publish','lp.image','lp.ai_setup')", args: [auditFloor] });
        } finally {
          c.close();
        }
      },
    ],
    ...restoreSteps(KEYS, () => baseline),
  ]);
});

test.beforeEach(async () => {
  await setAi(true);
  await writeSetting("shop", { ...(baseline!.shop.value ? (JSON.parse(baseline!.shop.value) as object) : {}), ...SHOP });
  await answerWith(answerJson());
});

type Row = { draft: string; updatedAt: string };
async function rowOf(id: number): Promise<Row> {
  const c = await openDb();
  try {
    const r = await c.execute({ sql: "select draft, updated_at from lp_pages where id = ?", args: [id] });
    expect(r.rows.length, `ページ ${id} がある`).toBe(1);
    return { draft: String(r.rows[0].draft), updatedAt: String(r.rows[0].updated_at) };
  } finally {
    c.close();
  }
}
const docOf = async (id: number) =>
  JSON.parse((await rowOf(id)).draft) as { setup?: { v: number; ai?: { sources: Record<string, Record<string, string>>; emptied: unknown[] } }; sections: { id: string; type: string; props: Record<string, unknown> }[] };
async function auditRows(action: string) {
  const c = await openDb();
  try {
    const r = await c.execute({ sql: "select details from audit_logs where id > ? and action = ? order by id", args: [auditFloor!, action] });
    return r.rows.map((x) => (x.details ? (JSON.parse(String(x.details)) as Record<string, unknown>) : null));
  } finally {
    c.close();
  }
}
const lastPrompt = async () => ((await readSetting("lp-ai-fake-last")).value ?? "") as string;

async function startWith(page: Page, template = "salon-luxe"): Promise<number> {
  await page.goto(`/admin/lp/setup?industry=all&template=${template}`);
  await expect(page.getByTestId("setup-picker")).toBeVisible();
  await page.getByRole("button", { name: "次へ(材料を集める)" }).click();
  await page.waitForURL(/\/admin\/lp\/setup\/\d+\?step=2$/);
  const id = Number(/\/setup\/(\d+)/.exec(page.url())![1]);
  created.push(id);
  return id;
}

/** 架空の Instagram の接続と、投稿 8 件(1 件はリール)。最後に取り込んだ日時は未来(取り込みを走らせない) */
async function connectIg() {
  if (madeIg) return;
  const c = await openDb();
  try {
    const now = new Date().toISOString();
    await c.execute({
      sql: "insert into social_connections (provider, account_id, account_name, access_token, last_sync_at, connected_at, updated_at) values ('instagram', ?, ?, ?, ?, ?, ?)",
      args: ["17840000000000000", "sample_shop", "fake-token-not-real", new Date(Date.now() + 86_400_000).toISOString(), now, now],
    });
    madeIg = true;
    for (let n = 1; n <= 8; n++) {
      const id = mid(n);
      const reel = n === 8;
      await c.execute({
        sql: "insert into instagram_media (id, media_type, caption, permalink, posted_at, content_type, data, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)",
        args: [id, reel ? "VIDEO" : "IMAGE", IG_TEXT(n), `https://www.instagram.com/p/${id}/`, new Date(Date.UTC(2026, 10, 1) + (10 - n) * 86_400_000).toISOString(), reel ? "" : "image/png", reel ? new Uint8Array(0) : PIXEL_PNG, now],
      });
      mediaIds.push(id);
    }
  } finally {
    c.close();
  }
}
async function dropPost(n: number) {
  const c = await openDb();
  try {
    await c.execute({ sql: "delete from instagram_media where id = ?", args: [mid(n)] });
  } finally {
    c.close();
  }
}

const note = (page: Page) => page.getByTestId("setup-ai-note");
const paste = (page: Page) => page.getByTestId("setup-paste-input");
const create = (page: Page) => page.getByTestId("ai-create");
/** 答えが 1 件増える(= サーバーが AI へ問い合わせて、回数を数えた)まで、条件で待つ */
const waitAsked = async (before: number) => expect.poll(async () => (await auditRows("lp.ai_setup")).length).toBeGreaterThan(before);

test.describe("手順 2(AI あり)", () => {
  test("4 つの手順の印・渡す内容の約束・残りの回数・文章の数(4,000 文字まで)・押せるボタン(1100・390)", async ({ page }) => {
    await setAi(true, 7);
    const id = await startWith(page);
    await expect(page.getByTestId("setup-stepper").locator("li")).toHaveCount(4);
    await expect(page.getByTestId("setup-stepper").locator("[aria-current=step]")).toContainText("材料を集める");
    await expect(note(page)).toHaveText("AIには、ここで選んだ・貼った内容だけを渡します。口コミやお客様の写真は使いません。書かれていない数字や住所は、作らずに空のままにします。");
    await expect(page.getByTestId("setup-ai-status")).toHaveText(/^AI: オン\(今月あと \d+ 回\)$/);
    await expect(page.getByTestId("setup-paste-count")).toHaveText("0 / 4,000");
    await expect(create(page)).toBeEnabled(); // 材料が空でも押せる
    await expect(page.getByTestId("ai-skip")).toHaveText("材料なしで進む(見本の文のまま作る)");
    await expect(page.getByRole("link", { name: "種類と雰囲気に戻る" })).toBeVisible();
    // Google の取り込みの欄は無い
    await expect(page.getByTestId("setup-paste").getByText("Google")).toHaveCount(0);
    await expect(page.getByTestId("setup-instagram").getByText("Google")).toHaveCount(0);
    await expect(page.getByTestId("setup-ai-material").getByText("Google")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: /Google/ })).toHaveCount(0);
    await paste(page).fill("あ".repeat(4001));
    await expect(page.getByTestId("setup-paste-count")).toHaveText("4,000 / 4,000");
    await paste(page).fill(PASTE);
    await expect(page.getByTestId("setup-paste-count")).toHaveText(`${Array.from(PASTE).length} / 4,000`);
    await shot(page, "step2-ai-on-1100.png");
    // 上限なし: 回数は出ない
    await setAi(true, null);
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    await expect(page.getByTestId("setup-ai-status")).toHaveText("AI: オン");
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, "step2-ai-on-390.png");
    for (const b of [create(page), page.getByTestId("ai-skip")]) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.setViewportSize({ width: 1100, height: 900 });
    // AI が使えない設定のとき・回数を使い切ったとき: P11a の道のり(3 つの手順)
    await setAi(false);
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    await expect(page.getByTestId("setup-stepper").locator("li")).toHaveCount(3);
    await expect(page.getByTestId("setup-paste")).toHaveCount(0);
    await setAi(true, 0);
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    await expect(page.getByTestId("setup-stepper").locator("li")).toHaveCount(3);
    await expect(page.getByTestId("setup-paste")).toHaveCount(0);
  });

  test("Instagram が未設定: 案内とリンク・入力は残る / 「AI に渡す内容を見る」は、渡す文と同じ並び", async ({ page }) => {
    const id = await startWith(page);
    await expect(page.getByTestId("ig-unset")).toContainText("Instagram 連携が未設定です");
    // B4: 「未設定」を、灰色の「未接続」の札で示す(文字 4.5:1 以上)・「接続済み」は出ない
    const igTag = page.getByTestId("setup-instagram").getByText("未接続", { exact: true });
    await expect(igTag).toBeVisible();
    expect(await ratioOf(igTag)).toBeGreaterThanOrEqual(4.5);
    await expect(page.getByTestId("setup-instagram")).not.toContainText("接続済み");
    await expect(page.getByTestId("ig-unset")).toContainText("戻っても、ここまでの入力は残ります");
    await expect(page.getByTestId("ig-unset").getByRole("link")).toHaveAttribute("href", /\/admin\//);
    await paste(page).fill(PASTE);
    const det = page.getByTestId("setup-ai-material");
    await det.locator("summary").click();
    await expect(det.locator("[data-block=paste]")).toContainText(PASTE);
    await expect(det.locator("[data-block=shop]")).toContainText("店名: テスト喫茶");
    await shotAt(page, det, "step2-ai-material-1100.png");
    // 端末に残るのは、貼った文章と選んだ投稿の ID だけ
    const stored = await page.evaluate((k) => window.localStorage.getItem(k), `lp-setup:${id}`);
    expect(JSON.parse(stored!)).toEqual({ paste: PASTE, posts: [] });
    await page.reload();
    await expect(paste(page)).toHaveValue(PASTE);
    // 画面の中の文と、AI へ渡した文は同じ材料(あとの「渡した文」のテストで、全文を比べる)
    expect(id).toBeGreaterThan(0);
  });

  test("Instagram が連携済み: 最初は何も選ばない・6 件まで・7 件目は選べない・リールの代わりのタイル・選びは端末に残る", async ({ page }) => {
    await connectIg();
    const id = await startWith(page);
    const grid = page.getByTestId("ig-grid");
    await expect(grid.locator("input[type=checkbox]")).toHaveCount(8);
    // B4: つないだら「接続済み」(「未接続」は出ない)
    await expect(page.getByTestId("setup-instagram").getByText("接続済み", { exact: true })).toBeVisible();
    await expect(page.getByTestId("setup-instagram")).not.toContainText("未接続");
    await expect(grid.locator("input:checked")).toHaveCount(0);
    await expect(grid.locator("[data-placeholder=video]")).toContainText("リール");
    await expect(page.getByTestId("ig-count")).toContainText("0 / 6 件を選んでいます");
    for (let n = 1; n <= 6; n++) await grid.locator(`input[data-post="${mid(n)}"]`).check({ force: true });
    await expect(page.getByTestId("ig-count")).toContainText("6 / 6 件を選んでいます。6 件まで選べます");
    await expect(grid.locator(`input[data-post="${mid(7)}"]`)).toBeDisabled();
    await shotAt(page, grid, "step2-ig-limit-1100.png");
    await page.setViewportSize({ width: 390, height: 844 });
    await shotAt(page, grid, "step2-ig-limit-390.png");
    for (const l of await grid.locator("label").all()) {
      const box = (await l.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    await page.setViewportSize({ width: 1100, height: 900 });
    // 1 つ外すと、7 件目が選べる
    await grid.locator(`input[data-post="${mid(1)}"]`).uncheck({ force: true });
    await expect(grid.locator(`input[data-post="${mid(7)}"]`)).toBeEnabled();
    const stored = JSON.parse((await page.evaluate((k) => window.localStorage.getItem(k), `lp-setup:${id}`))!) as { paste: string; posts: string[] };
    expect(Object.keys(stored).sort()).toEqual(["paste", "posts"]);
    expect(stored.posts).toEqual([2, 3, 4, 5, 6].map(mid));
    await page.reload();
    await expect(grid.locator("input:checked")).toHaveCount(5);
  });
});

test.describe("下書きを作る(成功)と、手順 4", () => {
  test("貼り付けと Instagram の材料 → 下書き(1 回だけ書く)/ 手順 4: 札・出どころの印・空にした欄 / 渡した文・監査ログ / 「編集画面で開く」で印と端末の入力が消える", async ({ page }) => {
    await connectIg();
    const id = await startWith(page);
    const before = await rowOf(id);
    await paste(page).fill(PASTE);
    const grid = page.getByTestId("ig-grid");
    await grid.locator(`input[data-post="${mid(2)}"]`).check({ force: true });
    await grid.locator(`input[data-post="${mid(3)}"]`).check({ force: true });
    await answerWith(answerJson("instagram", "投稿2の本文です"));
    const asked = (await auditRows("lp.ai_setup")).length;
    await create(page).click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    expect((await auditRows("lp.ai_setup")).length).toBe(asked + 1);
    // 渡した文: 材料(貼った文章・選んだ 2 件・店舗情報)だけ。選んでいない投稿・Google・口コミは無い
    const prompt = await lastPrompt();
    const sent = JSON.parse(prompt) as { system?: string; prompt: string };
    evidence("fake-ai-prompt.txt", `# 偽の AI が受け取った「指示(system)」\n${sent.system ?? ""}\n\n# 偽の AI が受け取った「依頼文(prompt)」(貼った文章 + 選んだ投稿 2・3 + 店舗情報 + 書く場所の一覧)\n${sent.prompt}\n`);
    expect(JSON.parse(prompt).prompt).toContain(PASTE);
    expect(JSON.parse(prompt).prompt).toContain(IG_TEXT(2));
    expect(JSON.parse(prompt).prompt).toContain(IG_TEXT(3));
    for (const n of [1, 4, 5, 6, 7, 8]) expect(JSON.parse(prompt).prompt).not.toContain(IG_TEXT(n));
    expect(JSON.parse(prompt).prompt).toContain("店名: テスト喫茶");
    expect(JSON.parse(prompt).prompt).not.toMatch(/口コミ(の内容|:)/);
    // 監査ログ: 件数・提供元だけ。材料の本文・答えの本文は入れない
    const logs = await auditRows("lp.ai_setup");
    const d = JSON.stringify(logs[logs.length - 1]);
    expect(d).not.toContain("やさしい時間");
    expect(d).not.toContain(IG_TEXT(2));
    expect(d).not.toContain("5,500");
    expect(logs[logs.length - 1]).toMatchObject({ pasteChars: Array.from(PASTE).length, posts: 2 });
    // 保存: 1 回だけ。目印に出どころが入る
    const doc = await docOf(id);
    expect((await rowOf(id)).updatedAt).not.toBe(before.updatedAt);
    expect(doc.setup?.v).toBe(1);
    expect(JSON.stringify(doc.setup?.ai)).toContain("instagram");
    const price = doc.sections.find((s) => s.type === "price")!;
    expect(JSON.stringify(price.props)).toContain("¥5,500");
    expect(JSON.stringify(price.props)).not.toContain("¥8,800"); // 材料にない価格は入らない
    expect(JSON.stringify(price.props)).not.toContain("◯"); // 見本の「◯」も残らない
    // 手順 4
    await expect(page.getByTestId("setup-stepper").locator("li")).toHaveCount(4);
    await expect(page.getByTestId("setup-stepper").locator("[aria-current=step]")).toContainText("下書きを確かめる");
    const tags = page.getByTestId("fix-tags");
    await expect(tags).toContainText("材料から入れた");
    await expect(tags).toContainText("未入力");
    await expect(page.locator("[data-row=filled][data-source=paste]").first()).toContainText("✓ 貼り付けから");
    await expect(page.locator("[data-row=filled][data-source=instagram]").first()).toContainText("✓ Instagram から");
    await expect(page.locator("[data-row=empty][data-emptied='1']").first()).toContainText("ここを入れてください");
    await shotAt(page, page.getByTestId("fix-sections"), "step4-marks-1100.png");
    await shotAt(page, page.locator("[data-row=filled][data-source=paste]").first(), "step4-source-marks-1100.png");
    await page.setViewportSize({ width: 390, height: 844 });
    await shotAt(page, page.locator("[data-row=filled][data-source=paste]").first(), "step4-marks-390.png");
    await shotAt(page, page.locator("[data-row=empty][data-emptied='1']").first(), "step4-emptied-390.png");
    await page.setViewportSize({ width: 1100, height: 900 });
    // 材料に戻る: もう一度作ると、いまの下書きの文が入れ替わる(回数を 1 回使う)ことを、押す前に伝える。端末の入力は残っている
    await page.getByRole("link", { name: "材料に戻る" }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/lp/setup/${id}\\?step=2$`));
    await expect(page.getByTestId("ai-replace-note")).toContainText("もう一度作ると、いまの下書きの文は入れ替わります");
    await expect(paste(page)).toHaveValue(PASTE);
    await shot(page, "step2-replace-note-1100.png", false);
    await page.goto(`/admin/lp/setup/${id}?step=3`);
    // 編集画面で開く: 印が外れ、端末の入力も消える。公開した HTML に、印・案内は出ない
    const sections = JSON.stringify((await docOf(id)).sections);
    await page.getByRole("button", { name: "編集画面で開く" }).click();
    await page.waitForURL(new RegExp(`/admin/lp-editor/${id}\\?welcome=template$`));
    const after = await docOf(id);
    expect(after.setup).toBeUndefined();
    expect(JSON.stringify(after.sections)).toBe(sections);
    expect(await page.evaluate((k) => window.localStorage.getItem(k), `lp-setup:${id}`)).toBeNull();
    const c = await openDb();
    let slug = "";
    try {
      await c.execute({ sql: "update lp_pages set published = draft, published_at = ? where id = ?", args: [new Date().toISOString(), id] });
      slug = String((await c.execute({ sql: "select slug from lp_pages where id = ?", args: [id] })).rows[0].slug);
    } finally {
      c.close();
    }
    const html = await (await page.request.get(`/${slug}`)).text();
    expect(html).toContain("¥5,500");
    for (const t of ["ここを入れてください", "貼り付けから", "Instagram から", "材料から入れた", "かんたん開設", '"setup"']) expect(html).not.toContain(t);
  });

  test("材料が空でも「下書きを作る」は押せる(空の答え: 何も書かない)/ 「材料なしで進む」は AI を呼ばない", async ({ page }) => {
    const id = await startWith(page);
    const before = await rowOf(id);
    const asked = (await auditRows("lp.ai_setup")).length;
    await page.getByTestId("ai-skip").click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    expect((await auditRows("lp.ai_setup")).length).toBe(asked);
    expect(await rowOf(id)).toEqual(before);
    // AI の下書きがあるとき「見本の文に戻す」(確かめてから): 見本から作り直し、目印(出どころ)が外れる
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    await paste(page).fill(PASTE);
    await create(page).click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    expect((await docOf(id)).setup?.ai).toBeDefined();
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    await page.getByTestId("ai-reset").click();
    await page.getByTestId("ai-reset-yes").click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    const doc = await docOf(id);
    expect(doc.setup?.v).toBe(1);
    expect(doc.setup?.ai).toBeUndefined();
    expect(JSON.stringify(doc.sections.find((s) => s.type === "price")!.props)).toContain("◯");
  });
});

/** 90 秒で待つのをやめた画面(C1): 前の操作の返事がまだ来ていないので、「読み込み直す」だけ(「もう一度試す」「見本の文のまま作る」は出さない) */
const expectPending = async (page: Page) => {
  const f = page.getByTestId("ai-failure");
  await expect(f).toHaveAttribute("data-fail", "pending");
  await expect(page.getByTestId("ai-failure-title")).toHaveText("つながりませんでした");
  await expect(page.getByTestId("ai-failure-title")).toBeFocused();
  await expect(f).toContainText("前の操作の返事が、まだ届いていません。画面を読み込み直してから、もう一度お試しください。貼り付けた文章と、選んだ投稿は残ります。");
  await expect(f.getByRole("button")).toHaveCount(1);
  await expect(f.getByRole("button", { name: "読み込み直す" })).toBeVisible();
  await expect(f.getByRole("button", { name: "もう一度試す" })).toHaveCount(0);
  await expect(f.getByRole("button", { name: "見本の文のまま作る" })).toHaveCount(0);
  return f;
};

test.describe("待つ画面", () => {
  test("待っている間: 画面の文・やめる(ページは何も変わらない・遅れて答えが来ても書かない)・閉じる前の確認", async ({ page }) => {
    const id = await startWith(page);
    const before = await rowOf(id);
    await paste(page).fill(PASTE);
    await setPlan({ mode: "hold", json: answerJson() });
    const asked = (await auditRows("lp.ai_setup")).length;
    await create(page).click();
    const waiting = page.getByTestId("ai-waiting");
    await expect(waiting).toBeVisible();
    await expect(waiting.getByRole("heading", { name: "AI が下書きを作っています" })).toBeFocused();
    await expect(waiting).toContainText("渡した材料から、ページの文章を作っています。このまま、画面を開いたままお待ちください。");
    await expect(waiting.getByRole("progressbar")).toBeVisible();
    await expect(page.getByTestId("setup-stepper").locator("[aria-current=step]")).toContainText("下書きを作る");
    await expect(page).toHaveURL(new RegExp(`/admin/lp/setup/${id}\\?step=2$`)); // 待つ画面に URL は無い
    await expect(page.getByTestId("ai-slow")).toHaveCount(0);
    expect(await page.evaluate(() => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; })).toBe(true);
    await shot(page, "waiting-start-1100.png");
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, "waiting-start-390.png");
    await page.setViewportSize({ width: 1100, height: 900 });
    // やめる: 材料の入力の画面へ戻る(入力は残る)。ページは変わらない
    await waiting.getByTestId("ai-cancel").click();
    await expect(page.getByTestId("setup-paste")).toBeVisible();
    await expect(paste(page)).toHaveValue(PASTE);
    expect(await page.evaluate(() => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; })).toBe(false);
    expect(await rowOf(id)).toEqual(before);
    // 遅れて答えが来る(サーバーは数える)。それでもページは書かない
    await answerWith(answerJson());
    await waitAsked(asked);
    await expect(page.getByTestId("setup-paste")).toBeVisible();
    expect(await rowOf(id)).toEqual(before);
    evidence("cancel-proof.txt", `「やめる」の前: ${fingerprint(before)}\n「やめる」の後: ${fingerprint(await rowOf(id))}\n遅れて AI の答えが届いたあと: ${fingerprint(await rowOf(id))}\n`);
  });

  test("30 秒で「時間がかかっています」と「見本の文のまま作る」/ 90 秒で失敗(つながりませんでした・「読み込み直す」だけ)・ページは変わらない(page.clock で時計を進める)", async ({ page }) => {
    await page.clock.install();
    const id = await startWith(page);
    const before = await rowOf(id);
    await paste(page).fill(PASTE);
    await setPlan({ mode: "hold", json: answerJson() });
    const asked = (await auditRows("lp.ai_setup")).length;
    await create(page).click();
    await expect(page.getByTestId("ai-waiting")).toBeVisible();
    await page.clock.fastForward(29_000);
    await expect(page.getByTestId("ai-slow")).toHaveCount(0);
    await page.clock.fastForward(1_500);
    await expect(page.getByTestId("ai-slow")).toHaveText("時間がかかっています。もう少しお待ちいただくか、「やめる(何も保存しません)」で材料の画面へ戻るか、「見本の文のまま作る」を押してください。");
    await expect(page.getByTestId("ai-sample-slow")).toHaveText("見本の文のまま作る");
    // B5: 文に出る操作 = 画面にあるボタン(「やめる」「見本の文のまま作る」)。画面にない「手入力で進める」は書かない
    await expect(page.getByTestId("ai-cancel")).toBeVisible();
    await expect(page.getByTestId("ai-slow")).not.toContainText("手入力");
    await shot(page, "waiting-slow-1100.png");
    await page.clock.fastForward(58_000);
    await expect(page.getByTestId("ai-failure")).toHaveCount(0);
    await page.clock.fastForward(2_000);
    await expectPending(page); // 聞いている最中の返事が来ていない: 「読み込み直す」だけ
    expect(await rowOf(id)).toEqual(before);
    await shot(page, "fail-pending-1100.png");
    // 遅れて答えが来ても、書かない・画面は失敗のまま(ボタンも入れ替わらない)
    await answerWith(answerJson());
    await waitAsked(asked);
    await expectPending(page);
    expect(await rowOf(id)).toEqual(before);
  });
});

test.describe("失敗の画面(どれも、ページは何も変わらない)", () => {
  async function failing(page: Page, id: number, kind: string, title: string, text: string, buttons: string[]) {
    const f = page.getByTestId("ai-failure");
    await expect(f).toHaveAttribute("data-fail", kind);
    await expect(f.getByRole("alert")).toHaveText("うまくいきませんでした。入力した材料は、このまま残っています。");
    await expect(page.getByTestId("ai-failure-title")).toHaveText(title);
    await expect(page.getByTestId("ai-failure-title")).toBeFocused();
    await expect(f).toContainText(text);
    for (const b of buttons) await expect(f.getByRole("button", { name: b })).toBeVisible();
    await expect(f.getByRole("button")).toHaveCount(buttons.length);
    expect(id).toBeGreaterThan(0);
  }

  test("つながらない: 決まった文だけ(生のエラー文は出ない)/ 「もう一度試す」で、うまくいけば手順 4 へ", async ({ page }) => {
    const id = await startWith(page);
    const before = await rowOf(id);
    await paste(page).fill(PASTE);
    await setPlan({ mode: "fail", message: "SECRET-RAW-ERROR-12345" });
    await create(page).click();
    await failing(page, id, "comm", "つながりませんでした", "もう一度試すか、材料なしで進めます。", ["もう一度試す", "見本の文のまま作る"]);
    await expect(page.locator("body")).not.toContainText("SECRET-RAW-ERROR-12345");
    expect(await rowOf(id)).toEqual(before);
    await shot(page, "fail-comm-1100.png");
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, "fail-comm-390.png");
    await page.setViewportSize({ width: 1100, height: 900 });
    await answerWith(answerJson());
    await page.getByRole("button", { name: "もう一度試す" }).click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    expect((await docOf(id)).setup?.ai).toBeDefined();
  });

  test("回数を使い切った / AI が使えない設定(開いたあとに変わったとき): ページは変わらず、見本の文のまま進める", async ({ page }) => {
    const id = await startWith(page);
    const before = await rowOf(id);
    await paste(page).fill(PASTE);
    await setAi(true, 0);
    await create(page).click();
    await failing(page, id, "limit", "今月の AI の回数を使い切りました", "来月まで AI は使えません。見本の文に、店舗情報だけを入れて作れます。", ["見本の文のまま作る"]);
    expect(await rowOf(id)).toEqual(before);
    await shot(page, "fail-limit-1100.png");
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    await setAi(true, null);
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    await paste(page).fill(PASTE);
    await setAi(false);
    await create(page).click();
    await failing(page, id, "off", "AI は使えない設定です", "見本の文のまま作れます。", ["見本の文のまま作る"]);
    // B9: 「設定 → AI 連携」の場所をことばで頼らず、オーナーにはリンクを出す
    await expect(page.getByTestId("ai-failure")).not.toContainText("設定 → AI 連携");
    await expect(page.getByTestId("ai-off-settings-link")).toHaveAttribute("href", "/admin/settings/ai");
    await expect(page.getByTestId("ai-off-ask-owner")).toHaveCount(0);
    expect(await rowOf(id)).toEqual(before);
    await shot(page, "fail-off-1100.png");
    await page.getByRole("button", { name: "見本の文のまま作る" }).click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    expect(await rowOf(id)).toEqual(before);
  });

  test("使える内容が 0 件: 材料に戻る・見本の文のまま作る / ページは書かない / 形の違う答え", async ({ page }) => {
    const id = await startWith(page);
    const before = await rowOf(id);
    await paste(page).fill("今日はとてもいい天気です。");
    await answerWith({ sections: [] });
    const asked = (await auditRows("lp.ai_setup")).length;
    await create(page).click();
    await failing(page, id, "empty", "材料から、使える内容を読み取れませんでした", "文章を足すか、文章を貼らずに進めてください。空の項目は、あとで入れる印がつきます。", ["材料に戻る", "見本の文のまま作る"]);
    expect(await rowOf(id)).toEqual(before);
    expect((await auditRows("lp.ai_setup")).length).toBe(asked + 1); // 問い合わせたので、回数は 1 回使う
    await shot(page, "fail-empty-1100.png");
    await page.getByRole("button", { name: "材料に戻る" }).click();
    await expect(paste(page)).toHaveValue("今日はとてもいい天気です。");
    // 形の違う答え
    await setPlan({ mode: "answer", text: "これは JSON ではありません" });
    await create(page).click();
    await failing(page, id, "shape", "下書きを作れませんでした", "見本の文のまま作るか、材料を見直してください。", ["見本の文のまま作る", "材料に戻る"]);
    expect(await rowOf(id)).toEqual(before);
    await shot(page, "fail-shape-1100.png");
  });

  test("Instagram の投稿が読めない: 取り込み元だけを外して、貼った文章で続けられる", async ({ page }) => {
    await connectIg();
    const id = await startWith(page);
    const before = await rowOf(id);
    await paste(page).fill(PASTE);
    await page.getByTestId("ig-grid").locator(`input[data-post="${mid(4)}"]`).check({ force: true });
    await dropPost(4); // 選んだあと、投稿が取り込みから消えた
    await create(page).click();
    await failing(page, id, "posts", "読み込めませんでした", "その取り込み元だけを外して、続けられます。貼り付けた文章は使います。", ["取り込み元を外して続ける", "見本の文のまま作る"]);
    expect(await rowOf(id)).toEqual(before);
    await shot(page, "fail-posts-1100.png");
    await page.getByRole("button", { name: "取り込み元を外して続ける" }).click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    expect(JSON.parse(await lastPrompt()).prompt).toContain(PASTE);
    expect(JSON.parse(await lastPrompt()).prompt).not.toContain(IG_TEXT(4));
  });
});

// ---- 直し 1(R3・Q1・Q2・R5・D1〜D3) ----

type Hold = {
  held: Route | null;
  response: Awaited<ReturnType<Route["fetch"]>> | null;
  checks: number;
  /** false になったあとに来た通信は、預からずに次の道(外へ出さない道)へ渡す */
  open: boolean;
  /** 預かった書く操作へ、返事をもう返したか(返事は 1 回だけ) */
  settled: boolean;
  /** 書く操作を、サーバーへ送って返事を受け取るまでの仕事(forward のとき)。失敗しても reject しない(失敗は forwardError に残す) */
  forwarding: Promise<void> | null;
  /** サーバーへ送る途中の失敗(まだ報告していないもの)。answerHeld が、預かった操作へ返事をしたあとに投げる */
  forwardError: unknown;
};
/**
 * 「答えを書く操作」(本文に proof が入る呼び出し)だけを預かる。
 * forward = サーバーへは送る(書ける)が、返事はブラウザへ返さない / forward でない = サーバーへも送らない(書けない)。
 * 保存の確かめ(GET /saved)は数えて、そのまま通す(failCheck のときは通信できない形にする)。確かめを Server Action にすると、預かった書く操作の後ろに並んで止まる
 *
 * 道は、テストの終わりまで付けたままにして、旗(hold.open)で切り替える。途中で page.unroute すると、通信の途中のもの(画面の遷移で出る
 * GET /admin/lp/setup/…?_rsc= など)と重なって、「Route is already handled!」になることがある
 * (unroute は、待っている通信を、サーバー側ではすぐ次の道へ流し、ブラウザ側の道の一覧からは先に外す。そのあいだに届いた通信は、外した道を通らず、
 *  次の道(fixtures.ts の blocked)の route.continue() に着くが、サーバー側ではもう流し終わっている)
 */
async function holdApply(page: Page, opts: { forward: boolean; failCheck?: boolean }): Promise<Hold> {
  const hold: Hold = { held: null, response: null, checks: 0, open: true, settled: false, forwarding: null, forwardError: null };
  await page.route("**/admin/lp/setup/**", async (route) => {
    // 返したあとの通信は、何もせず次の道へ(route.fallback() は、この道では「返事をした」ことにならず、次の道が 1 回だけ返す)
    if (!hold.open) return route.fallback();
    const req = route.request();
    if (req.method() === "GET" && /\/saved\?/.test(req.url())) {
      // 書けたかの確かめ(何も書かない GET)
      hold.checks++;
      return opts.failCheck ? route.abort() : route.continue();
    }
    if (req.method() === "POST" && (req.postData() ?? "").includes('"proof"')) {
      hold.held = route;
      if (opts.forward) {
        hold.forwarding = route.fetch().then(
          (res) => {
            hold.response = res;
          },
          (e: unknown) => {
            hold.forwardError = e; // ここでは投げない: 預かった操作への返事を、answerHeld が必ず 1 回試す。失敗は、返事のあとに answerHeld が投げる
          },
        );
        await hold.forwarding;
      }
      return; // 返事は、ここでは返さない(あとで answerHeld で離す)
    }
    return route.continue();
  });
  return hold;
}
/**
 * 預かった書く操作へ、返事を 1 回だけ返す(返したあとは何もしない)。返事が済むまで待つ。
 * サーバーへ送る途中で失敗していても、預かった操作への返事は試す(返事が無いまま残さない)。送る途中の失敗と返事の失敗は、どちらも、返事を試したあとに投げる(両方あれば両方を 1 つにまとめる)
 */
const answerHeld = async (hold: Hold, how: "continue" | "abort") => {
  await hold.forwarding; // サーバーへ送る途中なら、終わるまで(失敗しても reject しない)
  const failures: unknown[] = [];
  if (hold.forwardError !== null) {
    failures.push(hold.forwardError);
    hold.forwardError = null; // 同じ失敗を 2 度報告しない
  }
  if (hold.held && !hold.settled) {
    hold.settled = true; // 返事は 1 回だけ(失敗しても、もう一度は試さない)
    try {
      await hold.held[how]();
    } catch (e) {
      failures.push(e);
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw combineFailures(failures[0], failures[1], "預かった操作へ返す前に、サーバーへ送る途中で失敗しており、返事も失敗した");
};
/** 預かりをやめる: 預かった書く操作は通信が切れた形で離し、以後の通信は預からない。道は外さない */
const release = async (_page: Page, hold: Hold) => {
  hold.open = false;
  await answerHeld(hold, "abort");
};

const messageOf = (e: unknown) => (e instanceof Error ? e.stack ?? e.message : String(e));
/** 2 つの失敗を、1 つのエラーにまとめる。1 つめ(先に起きた方)が先頭に出て、2 つめが続く(テストの報告に、両方が残る) */
function combineFailures(first: unknown, second: unknown, why: string): Error {
  const err = new Error(`${first instanceof Error ? first.message : String(first)}\n\n【${why}】\n${messageOf(second)}`, { cause: first });
  err.stack = `${messageOf(first)}\n\n【${why}】\n${messageOf(second)}`;
  return err;
}
/**
 * テストの本体が失敗したあとの後片付け(finally の代わり)。後片付け(release)も失敗したら、本体の失敗を先頭に、後片付けの失敗を続けて 1 つにまとめた失敗を返す。
 * 後片付けが成功したら、本体の失敗をそのまま返す。呼ぶ側は throw する。本体が成功したときの後片付けは、呼ぶ側が release を await する(失敗はそのままテストを失敗にする)
 */
const releaseAfterFailure = async (page: Page, hold: Hold, failure: unknown): Promise<unknown> => {
  try {
    await release(page, hold);
  } catch (cleanup) {
    return combineFailures(failure, cleanup, "テストの本体が失敗したあと、後片付けも失敗した");
  }
  return failure;
};

test.describe("預かった操作の後片付け(answerHeld・releaseAfterFailure): 失敗しても返事は 1 回・失敗は隠れない", () => {
  /** 返事を数えられる偽の route(本物の route は、この 2 つの呼び方だけ使う) */
  const fake = (failWith?: Error) => {
    const calls = { abort: 0, continue: 0 };
    const route = {
      abort: async () => {
        calls.abort++;
        if (failWith) throw failWith;
      },
      continue: async () => {
        calls.continue++;
      },
    } as unknown as Route;
    return { calls, route };
  };
  const holdOf = (route: Route | null, forwardError: unknown = null): Hold => ({ held: route, response: null, checks: 0, open: true, settled: false, forwarding: Promise.resolve(), forwardError });

  test("サーバーへ送る途中で失敗しても、預かった操作へ返事を 1 回だけ返し、その失敗を投げる(2 回目は何もしない)", async ({ page }) => {
    const { calls, route } = fake();
    const hold = holdOf(route, new Error("FETCH_FAILURE"));
    await expect(release(page, hold)).rejects.toThrow("FETCH_FAILURE");
    expect(calls).toEqual({ abort: 1, continue: 0 });
    await release(page, hold); // 同じ失敗を 2 度投げず、返事も 2 度しない
    await answerHeld(hold, "continue");
    expect(calls).toEqual({ abort: 1, continue: 0 });
  });

  test("送る途中の失敗と返事の失敗が両方あれば、両方が 1 つのエラーに残る(送る途中の失敗が先)", async ({ page }) => {
    const { calls, route } = fake(new Error("ABORT_FAILURE"));
    const hold = holdOf(route, new Error("FETCH_FAILURE"));
    const err = await release(page, hold).then(
      () => null,
      (e: Error) => e,
    );
    expect(err?.message).toContain("FETCH_FAILURE");
    expect(err?.message).toContain("ABORT_FAILURE");
    expect(err!.message.indexOf("FETCH_FAILURE")).toBeLessThan(err!.message.indexOf("ABORT_FAILURE"));
    expect(calls.abort).toBe(1);
  });

  test("本体が失敗して後片付けも失敗したとき、本体の失敗が先頭に残り、後片付けの失敗も続く / 後片付けが成功なら、本体の失敗のまま", async ({ page }) => {
    const bad = fake(new Error("ABORT_FAILURE"));
    const body = new Error("BODY_FAILURE");
    const both = (await releaseAfterFailure(page, holdOf(bad.route), body)) as Error;
    expect(both.message.startsWith("BODY_FAILURE")).toBe(true);
    expect(both.message).toContain("ABORT_FAILURE");
    expect(both.stack).toContain("BODY_FAILURE");
    expect(both.stack).toContain("ABORT_FAILURE");
    const ok = fake();
    expect(await releaseAfterFailure(page, holdOf(ok.route), body)).toBe(body);
    expect(ok.calls.abort).toBe(1);
  });

  test("本体が成功して後片付けだけ失敗したときは、その失敗がテストを失敗にする(握りつぶさない)", async ({ page }) => {
    const { route } = fake(new Error("ABORT_FAILURE"));
    await expect(release(page, holdOf(route))).rejects.toThrow("ABORT_FAILURE");
  });
});

test.describe("90 秒は「聞く + 書く」の全体(R3)", () => {
  test("書く操作の返事が来ないまま 90 秒: すでに書けていれば手順 4 へ(失敗と見せない)/ 保存中は「やめる」を押せない", async ({ page }) => {
    await page.clock.install();
    const id = await startWith(page);
    await paste(page).fill(PASTE);
    const hold = await holdApply(page, { forward: true });
    try {
      await create(page).click();
      await expect.poll(() => hold.response !== null).toBe(true);
      // サーバーは書き終えている。返事だけが、ブラウザへ届いていない
      expect((await docOf(id)).setup?.ai).toBeDefined();
      const cancel = page.getByTestId("ai-cancel");
      await expect(page.getByTestId("ai-committing")).toContainText("下書きを保存しています");
      await expect(cancel).toBeDisabled();
      await expect(cancel).toHaveText("保存しています");
      await expect(cancel).toHaveAttribute("aria-disabled", "true");
      await shot(page, "r3-committing-1100.png", false);
      await page.clock.fastForward(89_000);
      await expect(page.getByTestId("ai-failure")).toHaveCount(0);
      await page.clock.fastForward(2_000);
      await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
      await expect(page.getByTestId("fix-tags")).toBeVisible();
      expect(hold.checks).toBeGreaterThanOrEqual(1);
    } catch (e) {
      throw await releaseAfterFailure(page, hold, e);
    }
    await release(page, hold); // 本体が成功したときの後片付け(失敗したらテストも失敗)
  });

  test("書けていないまま 90 秒: 失敗(つながりませんでした・「読み込み直す」だけ)・ページは変わらない / そのあと遅れて書けたら手順 4 へ", async ({ page }) => {
    await page.clock.install();
    const id = await startWith(page);
    const before = await rowOf(id);
    await paste(page).fill(PASTE);
    const hold = await holdApply(page, { forward: false });
    try {
      await create(page).click();
      await expect.poll(() => hold.held !== null).toBe(true);
      await page.clock.fastForward(91_000);
      await expectPending(page);
      expect(await rowOf(id)).toEqual(before);
      // 預かっていた書く操作が、いまサーバーへ届く(サーバーの時計では 80 秒より前)。書けたので、失敗の画面から手順 4 へ進む
      await answerHeld(hold, "continue");
      await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
      expect((await docOf(id)).setup?.ai).toBeDefined();
    } catch (e) {
      throw await releaseAfterFailure(page, hold, e);
    }
    await release(page, hold); // 本体が成功したときの後片付け(失敗したらテストも失敗)
  });

  test("前の回の AI の下書きがあるページで、もう一度作る: 書く操作の返事が来ないまま 90 秒・別の画面が先に保存していても、前の回の目印を「今回の保存」とは見ない(失敗・「読み込み直す」だけ)/ 確かめは今回の run を付けて送る", async ({ page }) => {
    await page.clock.install();
    const id = await startWith(page);
    await paste(page).fill(PASTE);
    await create(page).click(); // 1 回目: 普通に書く(前の回の AI の目印ができる)
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    const firstRun = (await docOf(id)).setup?.ai as { run?: string } | undefined;
    expect(firstRun?.run).toMatch(/^[0-9a-f]{32}$/);
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    await paste(page).fill(PASTE);
    const checkUrls: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "GET" && /\/saved\?/.test(r.url())) checkUrls.push(r.url());
    });
    const hold = await holdApply(page, { forward: false });
    try {
      await create(page).click(); // 2 回目: 書く操作は、サーバーへ届かない
      await expect.poll(() => hold.held !== null).toBe(true);
      // 別の画面が先に保存した(写真の追加などと同じ: 更新時刻だけが進み、AI の目印は前の回のまま)
      const c = await openDb();
      try {
        await c.execute({ sql: "update lp_pages set updated_at = ? where id = ?", args: [new Date(Date.now() + 60_000).toISOString(), id] });
      } finally {
        c.close();
      }
      const bumped = await rowOf(id);
      await page.clock.fastForward(91_000);
      await expectPending(page); // 手順 4 へは進まない
      expect(page.url()).toMatch(/step=2/);
      expect(await rowOf(id)).toEqual(bumped);
      expect(hold.checks).toBeGreaterThanOrEqual(1);
      expect(checkUrls.length).toBeGreaterThanOrEqual(1);
      for (const u of checkUrls) {
        const run = new URL(u).searchParams.get("run");
        expect(run, u).toMatch(/^[0-9a-f]{32}$/);
        expect(run, "前の回の run ではなく、今回の run").not.toBe(firstRun?.run);
        expect(new URL(u).searchParams.get("base"), u).toBeTruthy();
      }
    } catch (e) {
      throw await releaseAfterFailure(page, hold, e);
    }
    await release(page, hold); // 本体が成功したときの後片付け(失敗したらテストも失敗)
  });

  test("書けたかどうかの確かめもできないまま 90 秒: 「保存できたか確かめられません」画面と「読み込み直す」/ ページは変わらない", async ({ page }) => {
    await page.clock.install();
    const id = await startWith(page);
    const before = await rowOf(id);
    await paste(page).fill(PASTE);
    const hold = await holdApply(page, { forward: false, failCheck: true });
    try {
      await create(page).click();
      await expect.poll(() => hold.held !== null).toBe(true);
      await page.clock.fastForward(91_000);
      const f = page.getByTestId("ai-failure");
      await expect(f).toHaveAttribute("data-fail", "unsure");
      await expect(page.getByTestId("ai-failure-title")).toBeFocused();
      await expect(f).toContainText("保存できたかどうかを確かめられませんでした。画面を読み込み直して、下書きを確かめてください。");
      await expect(f.getByRole("button")).toHaveCount(1);
      await shot(page, "r3-unsure-1100.png", false);
      expect(await rowOf(id)).toEqual(before);
      await release(page, hold);
      await f.getByRole("button", { name: "読み込み直す" }).click();
      await expect(paste(page)).toBeVisible();
      expect(await rowOf(id)).toEqual(before);
    } catch (e) {
      throw await releaseAfterFailure(page, hold, e);
    }
    await release(page, hold); // 本体が成功したときの後片付け(失敗したらテストも失敗)
  });
});

test.describe("前の操作の返事が来ていないとき(C1。聞く操作を、あとから送って回数を使わない)", () => {
  /** サーバーの操作(Server Action)を呼ぶ POST の数。聞く・書く・見本に戻すのどれかを、画面が送った数 */
  const countActions = (page: Page) => {
    const sent: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && r.headers()["next-action"]) sent.push(r.url());
    });
    return sent;
  };
  /** サーバーの操作の返事が、画面へ届いた数(返事を読み終えた・画面が読み終えて閉じた、のどちらも数える。送る前に画面が止めた分は、返事が無いので数えない) */
  const countReplies = (page: Page) => {
    const got: string[] = [];
    const end = (r: { method(): string; headers(): Record<string, string>; url(): string }) => {
      if (r.method() === "POST" && r.headers()["next-action"]) got.push(r.url());
    };
    page.on("requestfinished", end);
    page.on("requestfailed", end);
    return got;
  };
  /** 画面からサーバーへ 1 往復して、そこまでに画面が出す送信は出し終えさせる(固定の待ちは使わない) */
  const settle = (page: Page) => page.evaluate(() => fetch(location.href, { cache: "no-store" }).then((r) => r.text().then(() => 0)));
  const updates = async () => (await auditRows("lp.update")).length;

  test("書く操作の返事が来ないまま 90 秒: 「読み込み直す」だけ・聞いた回数 1・書き込み 0 / 返事が届かなくても聞き直さない / 読み込み直して作り直すと、回数 2・書き込み 1 で手順 4 へ", async ({ page }) => {
    await page.clock.install();
    const id = await startWith(page);
    const before = await rowOf(id);
    await paste(page).fill(PASTE);
    const asked = (await auditRows("lp.ai_setup")).length;
    const wrote = await updates();
    const sent = countActions(page);
    const hold = await holdApply(page, { forward: false });
    try {
      await create(page).click();
      await expect.poll(() => hold.held !== null).toBe(true);
      expect((await auditRows("lp.ai_setup")).length).toBe(asked + 1);
      await page.clock.fastForward(91_000);
      const f = await expectPending(page);
      await shotAt(page, f, "c1-pending-1100.png");
      await page.setViewportSize({ width: 390, height: 844 });
      expect((await f.getByRole("button", { name: "読み込み直す" }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await shotAt(page, f, "c1-pending-390.png");
      await page.setViewportSize({ width: 1100, height: 900 });
      expect(await rowOf(id)).toEqual(before);
      expect(await updates()).toBe(wrote);
      const sentBefore = sent.length;
      // 預かっていた返事を、届けないまま離す(通信が切れる)。画面は変わらず、聞き直さない
      await release(page, hold);
      await settle(page);
      await expectPending(page);
      expect(sent.length).toBe(sentBefore);
      expect((await auditRows("lp.ai_setup")).length).toBe(asked + 1);
      expect(await rowOf(id)).toEqual(before);
      // 読み込み直す: 貼った文章は残る。作り直すと、聞いた回数は 2・書き込みは 1 回
      await page.getByRole("button", { name: "読み込み直す" }).click();
      await expect(paste(page)).toHaveValue(PASTE);
      await create(page).click();
      await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
      expect((await auditRows("lp.ai_setup")).length).toBe(asked + 2);
      expect(await updates()).toBe(wrote + 1);
      expect((await docOf(id)).setup?.ai).toBeDefined();
    } catch (e) {
      throw await releaseAfterFailure(page, hold, e);
    }
    await release(page, hold); // 本体が成功したときの後片付け(失敗したらテストも失敗)
  });

  test("聞く操作が返らないまま「やめる」→ もう一度「下書きを作る」: 90 秒で「読み込み直す」だけ / 前の返事が届いたあとも、2 回目は送らない(回数 1)", async ({ page }) => {
    await page.clock.install();
    const id = await startWith(page);
    const before = await rowOf(id);
    await paste(page).fill(PASTE);
    await setPlan({ mode: "hold", json: answerJson() });
    const asked = (await auditRows("lp.ai_setup")).length;
    const wrote = await updates();
    const sent = countActions(page);
    const replies = countReplies(page);
    await create(page).click();
    await expect(page.getByTestId("ai-waiting")).toBeVisible();
    await expect.poll(() => sent.length).toBe(1); // 1 回目の「聞く」が、サーバーで止まっている
    await page.getByTestId("ai-cancel").click();
    await expect(paste(page)).toBeVisible();
    await create(page).click(); // 2 回目: 前の返事を待つ(まだ送らない)
    await expect(page.getByTestId("ai-waiting")).toBeVisible();
    await settle(page);
    expect(sent.length).toBe(1);
    await page.clock.fastForward(91_000);
    await expectPending(page);
    // 前の聞く操作が答えを返す(サーバーは 1 回分を数える)。画面は変わらず、2 回目は送らない
    await answerWith(answerJson());
    await waitAsked(asked);
    await expect.poll(() => replies.length).toBe(1); // 前の聞く操作の返事が、画面へ届いた
    await settle(page);
    await settle(page);
    expect(sent.length).toBe(1);
    expect((await auditRows("lp.ai_setup")).length).toBe(asked + 1);
    expect(await updates()).toBe(wrote);
    expect(await rowOf(id)).toEqual(before);
    await expectPending(page);
  });

  test("聞く操作が返らないまま「やめる」→「下書きを作る」: 90 秒より前に前の返事が届けば、そのあとで 2 回目を送る(回数 2・手順 4 へ)", async ({ page }) => {
    const id = await startWith(page);
    await paste(page).fill(PASTE);
    await setPlan({ mode: "hold", json: answerJson() });
    const asked = (await auditRows("lp.ai_setup")).length;
    const sent = countActions(page);
    await create(page).click();
    await expect.poll(() => sent.length).toBe(1);
    await page.getByTestId("ai-cancel").click();
    await create(page).click();
    await expect(page.getByTestId("ai-waiting")).toBeVisible();
    await settle(page);
    expect(sent.length).toBe(1); // 前の返事が来るまで、2 回目は送らない
    await answerWith(answerJson());
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    expect((await auditRows("lp.ai_setup")).length).toBe(asked + 2);
    expect((await docOf(id)).setup?.ai).toBeDefined();
  });

  test("サーバーがすぐ失敗を返したとき(つながらない): これまで通り「もう一度試す」「見本の文のまま作る」が出て、押すとすぐ送る", async ({ page }) => {
    const id = await startWith(page);
    await paste(page).fill(PASTE);
    await setPlan({ mode: "fail", message: "SECRET-RAW-ERROR-67890" });
    const asked = (await auditRows("lp.ai_setup")).length;
    const sent = countActions(page);
    await create(page).click();
    const f = page.getByTestId("ai-failure");
    await expect(f).toHaveAttribute("data-fail", "comm");
    await expect(f.getByRole("button")).toHaveCount(2);
    await expect(f.getByRole("button", { name: "もう一度試す" })).toBeVisible();
    await expect(f.getByRole("button", { name: "見本の文のまま作る" })).toBeVisible();
    await expect(f.getByRole("button", { name: "読み込み直す" })).toHaveCount(0);
    const n = sent.length;
    await answerWith(answerJson());
    await f.getByRole("button", { name: "もう一度試す" }).click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    expect(sent.length).toBeGreaterThan(n); // 待たずに送った
    expect((await auditRows("lp.ai_setup")).length).toBe(asked + 1);
  });
});

test.describe("AI の下書きがあるときの手順 2(Q1)", () => {
  async function makeDraft(page: Page) {
    const id = await startWith(page);
    await paste(page).fill(PASTE);
    await create(page).click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    return id;
  }
  const bar = (page: Page) => page.locator("div.sticky.bottom-0");

  test("「いまの下書きのまま進む」は何も書かず回数も使わない / 「材料なしで進む」は出ない / 目印が無いときは、これまで通り", async ({ page }) => {
    const id = await startWith(page);
    await expect(page.getByTestId("ai-skip")).toBeVisible();
    await expect(page.getByTestId("ai-keep")).toHaveCount(0);
    await expect(page.getByTestId("ai-reset")).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    const plain = (await bar(page).boundingBox())!.height;
    await page.setViewportSize({ width: 1100, height: 900 });
    await paste(page).fill(PASTE);
    await create(page).click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    await expect(page.getByTestId("ai-skip")).toHaveCount(0);
    await expect(page.getByTestId("ai-keep")).toHaveText("いまの下書きのまま進む");
    await expect(page.getByTestId("ai-reset")).toHaveText("見本の文に戻す");
    await shot(page, "q1-step2-mark-1100.png", false);
    await page.setViewportSize({ width: 390, height: 844 });
    const withMark = (await bar(page).boundingBox())!.height;
    for (const t of ["ai-keep", "ai-reset", "ai-create"]) expect((await page.getByTestId(t).boundingBox())!.height, t).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shot(page, "q1-step2-mark-390.png", false);
    evidence("q1-bar-height-390.txt", `下の操作バーの高さ(幅 390、確かめを開いていないとき)\n目印なし(材料なしで進む・下書きを作る): ${plain}px\n目印あり(いまの下書きのまま進む・見本の文に戻す・下書きを作る): ${withMark}px\n`);
    await page.setViewportSize({ width: 1100, height: 900 });
    // 何も書かない・回数を使わない
    const before = await rowOf(id);
    const asked = (await auditRows("lp.ai_setup")).length;
    await page.getByTestId("ai-keep").click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    expect(await rowOf(id)).toEqual(before);
    expect((await auditRows("lp.ai_setup")).length).toBe(asked);
    expect((await docOf(id)).setup?.ai).toBeDefined();
  });

  test("「見本の文に戻す」: 押すと確かめが出て「やめる」に合う / Escape・やめるで何も変えず押したボタンへ戻る / 「戻す」で見本の文に戻り手順 4 へ", async ({ page }) => {
    const id = await makeDraft(page);
    const before = await rowOf(id);
    const reset = page.getByTestId("ai-reset");
    const confirm = page.getByTestId("ai-reset-confirm");
    await expect(confirm).toHaveCount(0);
    await reset.click();
    await expect(confirm).toContainText("AI で作った下書きの文を捨てて、見本の文に戻します。");
    await expect(page.getByTestId("ai-reset-no")).toBeFocused();
    expect(await rowOf(id)).toEqual(before);
    await shot(page, "q1-reset-confirm-1100.png", false);
    await page.setViewportSize({ width: 390, height: 844 });
    for (const t of ["ai-reset-yes", "ai-reset-no"]) expect((await page.getByTestId(t).boundingBox())!.height, t).toBeGreaterThanOrEqual(44);
    const open = (await page.locator("div.sticky.bottom-0").boundingBox())!.height;
    await shot(page, "q1-reset-confirm-390.png", false);
    evidence("q1-bar-height-390-confirm-open.txt", `確かめを開いたときの下の操作バーの高さ(幅 390): ${open}px\n`);
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.keyboard.press("Escape");
    await expect(confirm).toHaveCount(0);
    await expect(reset).toBeFocused();
    await reset.click();
    await page.getByTestId("ai-reset-no").click();
    await expect(confirm).toHaveCount(0);
    await expect(reset).toBeFocused();
    expect(await rowOf(id)).toEqual(before);
    expect((await docOf(id)).setup?.ai).toBeDefined();
    // 戻す
    await reset.click();
    await page.getByTestId("ai-reset-yes").click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    const doc = await docOf(id);
    expect(doc.setup?.ai).toBeUndefined();
    expect(JSON.stringify(doc.sections.find((s) => s.type === "price")!.props)).toContain("◯");
    await expect(page.getByTestId("fix-optional-note")).toHaveCount(0);
  });

  // ---- 直し 2 の B1: 失敗の画面・待つ画面(30 秒を過ぎたあと)の「見本の文のまま作る」も、AI の下書きがあるときは確かめを通す ----
  const CONFIRM_TEXT = "AI で作った下書きの文を捨てて、見本の文に戻します。";
  const sampleDone = async (page: Page, id: number) => {
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    const doc = await docOf(id);
    expect(doc.setup?.ai).toBeUndefined();
    expect(JSON.stringify(doc.sections.find((s) => s.type === "price")!.props)).toContain("◯");
  };

  test("B1 失敗の画面(下書きあり): 「見本の文のまま作る」は 1 回目で確かめが出るだけ(ページ・目印・回数は変わらない)/ やめる・Escape で閉じて押したボタンへ戻る / 戻す で見本の文に戻り手順 4 へ", async ({ page }) => {
    const id = await makeDraft(page);
    await paste(page).fill(PASTE);
    await setPlan({ mode: "fail", message: "SECRET-RAW-ERROR-24680" });
    await create(page).click();
    const f = page.getByTestId("ai-failure");
    await expect(f).toHaveAttribute("data-fail", "comm");
    const before = await rowOf(id);
    const asked = (await auditRows("lp.ai_setup")).length;
    const sample = f.getByRole("button", { name: "見本の文のまま作る" });
    const confirm = page.getByTestId("ai-reset-confirm");
    const unchanged = async () => {
      expect(await rowOf(id)).toEqual(before);
      expect((await docOf(id)).setup?.ai).toBeDefined();
      expect((await auditRows("lp.ai_setup")).length).toBe(asked);
      await expect(page).toHaveURL(new RegExp(`/admin/lp/setup/${id}\\?step=2$`));
      await expect(f).toBeVisible();
    };
    await expect(confirm).toHaveCount(0);
    await sample.click();
    await expect(confirm).toContainText(CONFIRM_TEXT);
    await expect(confirm.getByRole("button", { name: "戻す" })).toBeVisible();
    await expect(confirm.getByRole("button", { name: "やめる" })).toBeFocused();
    await unchanged();
    await shotAt(page, confirm, "b1-fail-confirm-1100.png");
    await page.setViewportSize({ width: 390, height: 844 });
    for (const t of ["ai-reset-yes", "ai-reset-no"]) expect((await page.getByTestId(t).boundingBox())!.height, t).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shotAt(page, confirm, "b1-fail-confirm-390.png");
    await page.setViewportSize({ width: 1100, height: 900 });
    // やめる: 閉じて、押したボタンへ戻る
    await confirm.getByRole("button", { name: "やめる" }).click();
    await expect(confirm).toHaveCount(0);
    await expect(sample).toBeFocused();
    await unchanged();
    // Escape も同じ
    await sample.click();
    await expect(confirm).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(confirm).toHaveCount(0);
    await expect(sample).toBeFocused();
    await unchanged();
    // 戻す: 見本の文に戻り、目印が外れて、手順 4 へ
    await sample.click();
    await confirm.getByRole("button", { name: "戻す" }).click();
    await sampleDone(page, id);
  });

  test("B1 待つ画面の 30 秒より後(下書きあり): 「見本の文のまま作る」は確かめが出るだけで、待つのは続く / やめる・Escape で戻る / 保存が始まったら閉じる / 戻す で見本の文に戻る", async ({ page }) => {
    await page.clock.install();
    const id = await makeDraft(page);
    await paste(page).fill(PASTE);
    await setPlan({ mode: "hold", json: answerJson() });
    await create(page).click();
    await expect(page.getByTestId("ai-waiting")).toBeVisible();
    await page.clock.fastForward(30_500);
    await expect(page.getByTestId("ai-slow")).toBeVisible();
    const before = await rowOf(id);
    const sample = page.getByTestId("ai-sample-slow");
    const confirm = page.getByTestId("ai-reset-confirm");
    const stillWaiting = async () => {
      expect(await rowOf(id)).toEqual(before);
      expect((await docOf(id)).setup?.ai).toBeDefined();
      await expect(page.getByTestId("ai-waiting")).toBeVisible();
      await expect(page.getByTestId("ai-cancel")).toBeEnabled();
    };
    await expect(confirm).toHaveCount(0);
    await sample.click();
    await expect(confirm).toContainText(CONFIRM_TEXT);
    await expect(confirm.getByRole("button", { name: "やめる" })).toBeFocused();
    await stillWaiting();
    await shotAt(page, confirm, "b1-slow-confirm-1100.png");
    await confirm.getByRole("button", { name: "やめる" }).click();
    await expect(confirm).toHaveCount(0);
    await expect(sample).toBeFocused();
    await stillWaiting();
    await sample.click();
    await expect(confirm).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(confirm).toHaveCount(0);
    await expect(sample).toBeFocused();
    await stillWaiting();
    // 確かめを開いたまま、保存が始まった(答えが先に届いた): 確かめは閉じる。「戻す」はもう押せない
    await sample.click();
    await expect(confirm).toBeVisible();
    const hold = await holdApply(page, { forward: false });
    try {
      await answerWith(answerJson());
      await expect(page.getByTestId("ai-committing")).toBeVisible();
      await expect(confirm).toHaveCount(0);
      await expect(page.getByTestId("ai-cancel")).toBeDisabled();
      expect(await rowOf(id)).toEqual(before);
      expect((await docOf(id)).setup?.ai).toBeDefined();
    } catch (e) {
      throw await releaseAfterFailure(page, hold, e);
    }
    await release(page, hold); // 本体が成功したときの後片付け(失敗したらテストも失敗)
  });

  test("B1 待つ画面(下書きあり): 確かめで「戻す」を押すと、待つのをやめて見本の文に戻る / 答えが先に届けば、そのまま手順 4 へ(下書きの文は捨てない)", async ({ page }) => {
    await page.clock.install();
    const id = await makeDraft(page);
    await paste(page).fill(PASTE);
    await setPlan({ mode: "hold", json: answerJson() });
    await create(page).click();
    await page.clock.fastForward(30_500);
    await page.getByTestId("ai-sample-slow").click();
    await page.getByTestId("ai-reset-yes").click();
    // 止まっている「聞く」が答えを返すと、サーバーは続けて「戻す」を行う(Server Action は 1 つずつ)。答えは使わない
    await answerWith(answerJson());
    await sampleDone(page, id);
  });

  test("B1 待つ画面(下書きあり): 確かめを開いたまま答えが先に届くと、そのまま手順 4 へ(AI の下書きは残る)", async ({ page }) => {
    await page.clock.install();
    const id = await makeDraft(page);
    await paste(page).fill(PASTE);
    await setPlan({ mode: "hold", json: answerJson() });
    await create(page).click();
    await page.clock.fastForward(30_500);
    await page.getByTestId("ai-sample-slow").click();
    await expect(page.getByTestId("ai-reset-confirm")).toBeVisible();
    await answerWith(answerJson());
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    expect((await docOf(id)).setup?.ai).toBeDefined();
  });

  test("B1 下書きが無いとき(目印なし)は、失敗の画面・待つ画面とも、これまで通り 1 回押すと進む(確かめは出ない)", async ({ page }) => {
    await page.clock.install();
    const id = await startWith(page);
    await paste(page).fill(PASTE);
    await setPlan({ mode: "fail" });
    await create(page).click();
    await expect(page.getByTestId("ai-failure")).toBeVisible();
    await page.getByRole("button", { name: "見本の文のまま作る" }).click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    await expect(page.getByTestId("ai-reset-confirm")).toHaveCount(0);
    // 待つ画面
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    await paste(page).fill(PASTE);
    await setPlan({ mode: "hold", json: answerJson() });
    await create(page).click();
    await page.clock.fastForward(30_500);
    await page.getByTestId("ai-sample-slow").click();
    await expect(page.getByTestId("ai-reset-confirm")).toHaveCount(0);
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    expect((await docOf(id)).setup?.ai).toBeUndefined();
    await answerWith(answerJson()); // 止まっていた聞く操作を離す
  });
});

test.describe("手順 4 の名前・並び・説明(D1・D2・Q2)", () => {
  test("一覧の中の欄は「どの項目の何か」が分かる名前でセクションの中で重ならない / 空にした欄の説明は目印があるときだけ / 幅 390 では縦に並ぶ", async ({ page }) => {
    const id = await startWith(page);
    await paste(page).fill(PASTE);
    await create(page).click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    const secs = await page.locator("[data-section]").evaluateAll((els) =>
      els.map((el) => ({ type: (el as HTMLElement).dataset.section!, names: [...el.querySelectorAll("li[data-row] > span:first-child")].map((x) => x.textContent ?? "") })),
    );
    expect(secs.length).toBeGreaterThan(3);
    for (const s of secs) expect(new Set(s.names).size, `${s.type}: ${s.names.join(" / ")}`).toBe(s.names.length);
    for (const s of secs) for (const n of s.names) expect(n, `${s.type}: ${n}`).not.toMatch(/^(価格|品名|答え|文章) \d+$/);
    evidence("step4-names.txt", secs.map((s) => `${s.type}\n${s.names.map((n) => `  ${n}`).join("\n")}`).join("\n"));
    // Q2
    const noteOpt = page.getByTestId("fix-optional-note");
    await expect(noteOpt).toHaveText("空にしたところのうち、入れなくても公開できる項目(所要時間や数字など)は、空のままなら公開ページに出ません。編集画面の「未入力」に数えるのは、入れないと困る項目だけです。");
    await shotAt(page, noteOpt, "q2-note-1100.png");
    // D2: 幅 390 では、名前・値・印が縦に並ぶ(3 種類の行とも)。1100 では名前と値が同じ高さ
    const kinds = ["[data-row=filled]", "[data-row=empty][data-emptied='1']", "[data-row=sample]"];
    const geo = () =>
      Promise.all(
        kinds.map(async (k) => {
          const li = page.locator(k).first();
          await expect(li, k).toBeVisible();
          const name = (await li.locator("> span").nth(0).boundingBox())!;
          const value = (await li.locator("> span").nth(1).boundingBox())!;
          const box = (await li.boundingBox())!;
          return { k, name, value, box };
        }),
      );
    await page.setViewportSize({ width: 390, height: 844 });
    for (const g of await geo()) {
      expect(g.value.y, `${g.k}: 値は名前の下`).toBeGreaterThanOrEqual(g.name.y + g.name.height - 1);
      expect(g.value.width, `${g.k}: 値は行の幅を使う`).toBeGreaterThan(g.box.width * 0.8);
    }
    await shotAt(page, page.locator("[data-row=filled]").first(), "d2-rows-390.png");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.setViewportSize({ width: 1100, height: 900 });
    for (const g of await geo()) {
      expect(Math.abs(g.value.y - g.name.y), `${g.k}: 1100 では名前と値が同じ高さ`).toBeLessThan(6);
      // B2: 名前の列は 136px → 200px(「ドライカット › 所要時間」が 1 行に入る)
      expect(g.name.width, `${g.k}: 名前の幅は 200px`).toBeGreaterThanOrEqual(199);
      expect(g.name.width).toBeLessThan(210);
    }
    await shotAt(page, page.getByTestId("fix-sections"), "d1-d2-step4-1100.png");
  });

  test("AI を使わずに進んだ手順 4(目印なし)には、空にした欄の説明が出ない", async ({ page }) => {
    const id = await startWith(page);
    await page.getByTestId("ai-skip").click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    await expect(page.getByTestId("fix-tags")).toBeVisible();
    await expect(page.getByTestId("fix-optional-note")).toHaveCount(0);
  });

  // T3 直し 1 回目 F2: 幅 390 では「空にした任意の項目」の説明を「札の見かた」の中へ移す(説明の下で 4〜5 行ぶん、最初のカードを押し下げていた)
  const toStep4 = async (page: Page, width: number, height: number) => {
    const id = await startWith(page);
    await paste(page).fill(PASTE);
    await create(page).click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    await expect(page.getByTestId("fix-tags")).toBeVisible();
    await page.setViewportSize({ width, height }); // 手順 1・2 の操作は、いつもの幅で行う(幅 390 ではボタンの名前が違う)
  };
  const NOTE = "空にしたところのうち、入れなくても公開できる項目(所要時間や数字など)は、空のままなら公開ページに出ません。編集画面の「未入力」に数えるのは、入れないと困る項目だけです。";

  test("F2(幅 390): 空にした任意の項目の説明が出る状態でも、スクロールなしで「店舗情報」の見出しの上端は上から 440px 以下", async ({ page }) => {
    await toStep4(page, 390, 844);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const y = (await page.getByTestId("shop-info").getByRole("heading").first().boundingBox())!.y;
    evidence("f2-heading-top-390.txt", `幅 390・スクロールなし: 「店舗情報」の見出しの上端 ${Math.round(y)}px`);
    expect(y, "「店舗情報」の見出しの上端(px)").toBeLessThanOrEqual(440);
    await expect(page.getByTestId("fix-optional-note-sm")).toHaveCount(1); // 説明が出る状態(目印あり・空にした欄あり)
    await expect(page.getByTestId("fix-optional-note")).toBeHidden(); // 帯の下には出さない
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test("F2(幅 390): 「札の見かた」を開くと、札の意味の文と、空にした任意の項目の説明の両方が読める(文は同じ)", async ({ page }) => {
    await toStep4(page, 390, 844);
    const legend = page.getByTestId("fix-legend");
    const note = page.getByTestId("fix-optional-note-sm");
    await expect(note).toBeHidden(); // 閉じているうちは見えない
    await legend.locator("summary").click();
    await expect(legend.locator("p").first()).toContainText("「見本の文」は、見本にもとから入っている文章で、お店の内容に書き換えてから公開します。");
    await expect(note).toBeVisible();
    await expect(note).toHaveText(NOTE);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test("F2(幅 1100): 空にした任意の項目の説明は、これまでと同じ所(札の下・店舗情報の上)に出る。「札の見かた」の中の説明は出ない", async ({ page }) => {
    await toStep4(page, 1100, 900);
    const note = page.getByTestId("fix-optional-note");
    await expect(note).toBeVisible();
    await expect(note).toHaveText(NOTE);
    await expect(page.getByTestId("fix-optional-note-sm")).toHaveCount(1);
    await expect(page.getByTestId("fix-optional-note-sm")).toBeHidden();
    const nb = (await note.boundingBox())!;
    const tags = (await page.getByTestId("fix-tags").boundingBox())!;
    const shop = (await page.getByTestId("shop-info").boundingBox())!;
    expect(nb.y, "札の下").toBeGreaterThanOrEqual(tags.y + tags.height);
    expect(nb.y + nb.height, "店舗情報の上").toBeLessThanOrEqual(shop.y);
  });
});

/** 画面に見える文字色と背景色(canvas で sRGB にそろえる)から、コントラスト比を出す */
async function ratioOf(el: Locator): Promise<number> {
  const [fg, bg] = await el.evaluate((node) => {
    const px = (css: string) => {
      const c = document.createElement("canvas");
      c.width = c.height = 1;
      const x = c.getContext("2d", { willReadFrequently: true })!;
      x.fillStyle = css;
      x.fillRect(0, 0, 1, 1);
      const d = x.getImageData(0, 0, 1, 1).data;
      return `#${[d[0], d[1], d[2]].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
    };
    let b: Element | null = node;
    let bgCss = "rgb(255, 255, 255)";
    while (b) {
      const v = getComputedStyle(b).backgroundColor;
      if (v && v !== "rgba(0, 0, 0, 0)" && v !== "transparent") {
        bgCss = v;
        break;
      }
      b = b.parentElement;
    }
    return [px(getComputedStyle(node).color), px(bgCss)];
  });
  return contrast(fg, bg);
}


test.describe("手順 2 の見た目(D3・R5)", () => {
  test("D3: 「AI に渡す内容を見る」の右に「開く ▾」/ 開くと「閉じる ▴」(1100・390。文字 4.5:1 以上・押せる高さ 44px 以上)", async ({ page }) => {
    await startWith(page);
    const det = page.getByTestId("setup-ai-material");
    const summary = det.locator("summary");
    const toggle = page.getByTestId("setup-ai-material-toggle");
    for (const w of [1100, 390]) {
      await page.setViewportSize({ width: w, height: 900 });
      await expect(summary).toContainText("AI に渡す内容を見る");
      await expect(toggle.getByText("開く ▾")).toBeVisible();
      await expect(toggle.getByText("閉じる ▴")).toBeHidden();
      const s = (await summary.boundingBox())!;
      expect(s.height).toBeGreaterThanOrEqual(44);
      const t = (await toggle.boundingBox())!;
      expect(t.x + t.width, `${w}: 右の端にある`).toBeGreaterThan(s.x + s.width - 24);
      expect(await ratioOf(toggle.getByText("開く ▾")), `${w}: 開く`).toBeGreaterThanOrEqual(4.5);
      await shotAt(page, det, `d3-closed-${w}.png`);
      await summary.click();
      await expect(toggle.getByText("閉じる ▴")).toBeVisible();
      await expect(toggle.getByText("開く ▾")).toBeHidden();
      expect(await ratioOf(toggle.getByText("閉じる ▴")), `${w}: 閉じる`).toBeGreaterThanOrEqual(4.5);
      await shotAt(page, det, `d3-open-${w}.png`);
      await summary.click();
      await expect(toggle.getByText("開く ▾")).toBeVisible();
    }
  });

  test("R5: Instagram の投稿の並びは、768px 以上で 6 列・それより狭いと 3 列(タイルは 44px 以上)", async ({ page }) => {
    await connectIg();
    await startWith(page);
    const cols = () => page.getByTestId("ig-grid").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
    for (const [w, n] of [[1100, 6], [800, 6], [768, 6], [767, 3], [390, 3]] as const) {
      await page.setViewportSize({ width: w, height: 900 });
      expect(await cols(), `幅 ${w}`).toBe(n);
      for (const l of await page.getByTestId("ig-grid").locator("label").all()) {
        const box = (await l.boundingBox())!;
        expect(box.width, `幅 ${w}`).toBeGreaterThanOrEqual(44);
        expect(box.height, `幅 ${w}`).toBeGreaterThanOrEqual(44);
      }
    }
    await page.setViewportSize({ width: 800, height: 900 });
    await shotAt(page, page.getByTestId("ig-grid"), "r5-ig-grid-800.png");
  });
});

test.describe("まとめの直し B(AI の画面と言葉)", () => {
  const box = async (loc: Locator) => (await loc.boundingBox())!;

  test("B8: AI の設定が済んでいて、今月の残りが 0 のとき、手順 2 の上に 1 行・残りがあるとき/設定がないときは出ない", async ({ page }) => {
    const id = await startWith(page);
    await setAi(true, 0);
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    await expect(page.getByTestId("setup-ai-used-up")).toHaveText("今月の AI の回数を使い切りました。見本の文のまま作れます。(回数は来月 1 日に戻ります)");
    await expect(page.getByTestId("setup-stepper").locator("li")).toHaveCount(3);
    await setAi(true, null); // 上限なし: 残りは数えない
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    await expect(page.getByTestId("setup-ai-used-up")).toHaveCount(0);
    await setAi(false);
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    await expect(page.getByTestId("setup-ai-used-up")).toHaveCount(0);
  });

  test("B9: AI が使えない設定のとき、オーナーには設定へのリンク(/admin/settings/ai)・スタッフにはリンクなしで、頼む文", async ({ page }) => {
    const id = await startWith(page);
    await setAi(false);
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    await expect(page.getByTestId("setup-ai-note")).toContainText("AI は使えない設定です。");
    await expect(page.getByTestId("setup-ai-note")).not.toContainText("設定 → AI 連携");
    const link = page.getByTestId("setup-ai-settings-link");
    await expect(link).toHaveAttribute("href", "/admin/settings/ai");
    expect((await box(link)).height).toBeGreaterThanOrEqual(43);
    await expect(page.getByTestId("setup-ai-ask-owner")).toHaveCount(0);
    const staff = process.env.BROWSER_TEST_STAFF_PASSWORD;
    expect(staff, "スタッフ用のパスワードが渡されている").toBeTruthy();
    try {
      await page.context().clearCookies();
      await page.goto("/admin/login");
      await page.getByLabel("パスワード").fill(staff!);
      await page.getByRole("button", { name: "ログイン" }).click();
      await page.waitForURL((u) => !u.pathname.endsWith("/admin/login"));
      await page.goto(`/admin/lp/setup/${id}?step=2`);
      await expect(page.getByTestId("setup-ai-note")).toContainText("AI は使えない設定です。");
      await expect(page.getByTestId("setup-ai-ask-owner")).toHaveText("オーナーに、AI 連携の設定を頼んでください。");
      await expect(page.getByTestId("setup-ai-settings-link")).toHaveCount(0);
      await expect(page.locator('a[href="/admin/settings/ai"]')).toHaveCount(0);
    } finally {
      await page.context().clearCookies();
    }
  });

  for (const w of [390, 320]) {
    test(`B6: 幅 ${w} の手順 2(AI あり)の下の固定の帯は 120px 以下・戻るは 44×44・押せるボタンは 44px 以上・横にはみ出ない`, async ({ page }) => {
      await setAi(true, null);
      await startWith(page);
      await page.setViewportSize({ width: w, height: 800 });
      const bar = page.locator("div.sticky.bottom-0").first();
      await expect(create(page)).toBeVisible();
      expect((await box(bar)).height, "帯の高さ").toBeLessThanOrEqual(120);
      const back = page.getByRole("link", { name: "種類と雰囲気に戻る" });
      const bb = await box(back);
      expect(bb.width).toBeGreaterThanOrEqual(44);
      expect(bb.height).toBeGreaterThanOrEqual(44);
      for (const l of [create(page), page.getByTestId("ai-skip")]) {
        expect((await box(l)).height).toBeGreaterThanOrEqual(44);
        expect((await box(l)).width).toBeGreaterThanOrEqual(44);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      // 幅 1100 では、戻るの文字が出る
      await page.setViewportSize({ width: 1100, height: 900 });
      await expect(back).toContainText("種類と雰囲気に戻る");
    });
  }

  test("B6(AI の下書きがあるあと): 手順 2 に戻ると「もう一度作ると、文が入れ替わります」が出ても、帯は 120px 以下(幅 390)・ボタンは 44px 以上・横にはみ出ない", async ({ page }) => {
    await setAi(true, null);
    const id = await startWith(page);
    await paste(page).fill(PASTE);
    await create(page).click();
    await page.waitForURL(new RegExp(`/admin/lp/setup/${id}\\?step=3$`));
    await page.goto(`/admin/lp/setup/${id}?step=2`);
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(create(page)).toBeVisible();
    await expect(page.getByText("もう一度作ると、文が入れ替わります").first()).toBeVisible();
    const bar = page.locator("div.sticky.bottom-0").first();
    const h = (await box(bar)).height;
    expect(h, "帯の高さ").toBeLessThanOrEqual(120);
    for (const l of [create(page), page.getByTestId("ai-keep"), page.getByTestId("ai-reset"), page.getByRole("link", { name: "種類と雰囲気に戻る" })]) expect((await box(l)).height).toBeGreaterThanOrEqual(44);
    // 「いまの下書きのまま進む」は、切れずに全部読める(文が横にあふれない)
    const keep = page.getByTestId("ai-keep");
    expect(await keep.evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1), "文が切れない").toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await shot(page, `b6-draft-390-bar-${Math.round(h)}px.png`);
  });

  test("B11: 幅 390 で Instagram の最後の投稿へ Tab で進んでも、下の固定の帯の下に隠れない", async ({ page }) => {
    await connectIg();
    await startWith(page);
    await page.setViewportSize({ width: 390, height: 700 });
    const boxes = page.getByTestId("setup-instagram").locator("input[type=checkbox]:not(:disabled)");
    const n = await boxes.count();
    expect(n).toBeGreaterThan(1);
    // 先頭の投稿へフォーカスして、キーボードの Tab で最後の投稿まで進む(スクロールは、ブラウザが決める)
    await boxes.first().focus();
    for (let i = 1; i < n; i++) await page.keyboard.press("Tab");
    await expect(boxes.nth(n - 1)).toBeFocused();
    const label = boxes.nth(n - 1).locator("xpath=ancestor::label[1]");
    const lb = await box(label);
    const bar = await box(page.locator("div.sticky.bottom-0").first());
    expect(lb.y + lb.height, "最後の投稿の下端 ≤ 帯の上端").toBeLessThanOrEqual(bar.y + 1);
  });
});
