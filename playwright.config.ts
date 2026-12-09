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
    // CI(環境変数 CI)では、失敗したテストだけトレースを test-results/ に残す(ci.yml が分割ごとの名前で保存する)。手元は従来どおりオフ
    trace: process.env.CI ? "retain-on-failure" : "off",
    screenshot: "only-on-failure",
  },
  // Chromium だけ(CI もこれ)。Firefox・WebKit は、入力の形を dom-text.test.ts に写して固定している(クリップボード・CDP の変換入力は Chromium だけで使える)
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
