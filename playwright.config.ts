// 実ブラウザの自動テスト(npm run test:browser。scripts/browser-test/run.mts がサーバーと使い捨ての DB を用意して呼ぶ)。
// npm test(Vitest)とは別: ここは本物の Chromium で、入力・貼り付け・元に戻す・太字とリンク・直接編集の操作を確かめる
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/browser",
  testMatch: "**/*.spec.ts",
  // サーバーと DB を 1 つで共有するので、順番に動かす
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 8_000 },
  reporter: [["list"]],
  globalSetup: "./tests/browser/global-setup.ts",
  use: {
    baseURL: process.env.BROWSER_TEST_BASE ?? "http://localhost:3170",
    storageState: process.env.BROWSER_TEST_DIR ? `${process.env.BROWSER_TEST_DIR}/state.json` : undefined,
    locale: "ja-JP",
    timezoneId: "Asia/Tokyo",
    viewport: { width: 1280, height: 900 },
    // 既定はオフ(常に記録すると、CI で 15〜60% 遅くなり、分割の目標の 10 分を超えた)。失敗の原因を調べるときだけ BROWSER_TEST_TRACE=1 で、失敗したテストのトレースを test-results/ に残す
    trace: process.env.BROWSER_TEST_TRACE === "1" ? "retain-on-failure" : "off",
    screenshot: "only-on-failure",
  },
  // ふだんは Chromium だけ。Firefox・WebKit は、入力の形を dom-text.test.ts に写して固定している(クリップボード・CDP の変換入力は Chromium だけで使える)
  // WebKit は、口コミが出たときの画面の位置だけ(Safari 系はスクロール位置を自分で保たないため)
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", testMatch: "**/places-reviews.spec.ts", grep: /次の見出しは動かない|位置の戻し/, use: { browserName: "webkit" } },
  ],
});
