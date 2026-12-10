// hydration の食い違いを、本物のブラウザで確かめる(P8 の前のまとめ・項目 4):
// スタイルのない(従来方式)ページと、スタイルのあるページを、公開・プレビュー・編集画面で開いて、
// hydration の警告(コンソールの error / warning)と、ページ内の未処理の例外(pageerror)が 0 件であること。
// 全部の種類のセクションを 1 つずつ入れた同じ中身のページ(hydL = スタイルなし、hydS = スタイルあり)を使う。
// 固定の待ち時間・やり直しは入れない: hydration が終わったことは、Next の画面遷移の読み上げ用の要素(<next-route-announcer>。hydration のあとで付く)を待って確かめる。
import type { Page } from "@playwright/test";
import { expect, publishDirect, resetPage, test } from "./fixtures";
import { PAGE_ID, PAGE_SLUG, type PageKind } from "./docs";

/** hydration の警告・未処理の例外を集める。読み込めなかった外部リソースの通知(Failed to load resource)は、hydration と関係が無いので数えない(外への通信は、別の仕組みで 0 件を確かめている) */
function watch(page: Page) {
  const found: string[] = [];
  page.on("pageerror", (e) => found.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error" && m.type() !== "warning") return;
    if (m.text().startsWith("Failed to load resource")) return;
    found.push(`console.${m.type()}: ${m.text()}`);
  });
  return found;
}

/** hydration が終わるまで(<next-route-announcer> は、アプリが hydration したあとで付く)。待ちは expect の再確認で、固定の時間ではない */
const hydrated = (page: Page) => expect(page.locator("next-route-announcer")).toBeAttached();

const KINDS: { kind: Extract<PageKind, "hydL" | "hydS">; label: string; styled: boolean }[] = [
  { kind: "hydL", label: "スタイルなし(従来方式)", styled: false },
  { kind: "hydS", label: "スタイルあり", styled: true },
];

for (const { kind, label, styled } of KINDS) {
  test.describe(`hydration の警告・例外が 0 件: ${label}`, () => {
    test.beforeEach(async () => {
      await resetPage(kind);
    });

    test("公開ページ", async ({ page }) => {
      await publishDirect(kind);
      const found = watch(page);
      await page.goto(`/${PAGE_SLUG[kind]}`);
      await expect(page.locator("[data-lp-root]")).toBeVisible();
      // 比べる相手が合っていること: スタイルのあるページだけ、スタイルの印(data-lp-style)が付く
      await expect(page.locator("[data-lp-style]")).toHaveCount(styled ? 1 : 0);
      await hydrated(page);
      expect(found).toEqual([]);
    });

    test("プレビュー", async ({ page }) => {
      const found = watch(page);
      await page.goto(`/admin/lp-preview/${PAGE_ID[kind]}`);
      await expect(page.locator("[data-lp-root]")).toBeVisible();
      await expect(page.locator("[data-lp-style]")).toHaveCount(styled ? 1 : 0);
      await hydrated(page);
      expect(found).toEqual([]);
    });

    test("編集画面", async ({ page }) => {
      const found = watch(page);
      await page.goto(`/admin/lp-editor/${PAGE_ID[kind]}`);
      await expect(page.locator("[data-lp-canvas]")).toBeVisible();
      await expect(page.locator('[contenteditable="plaintext-only"]').first()).toBeVisible();
      await hydrated(page);
      expect(found).toEqual([]);
    });
  });
}
