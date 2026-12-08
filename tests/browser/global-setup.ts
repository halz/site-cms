// ログインを 1 回だけして、その状態(クッキー)をテストに配る
import { chromium } from "@playwright/test";

export default async function globalSetup() {
  const base = process.env.BROWSER_TEST_BASE;
  const dir = process.env.BROWSER_TEST_DIR;
  const password = process.env.BROWSER_TEST_PASSWORD;
  if (!base || !dir || !password) throw new Error("npm run test:browser で動かしてください(サーバーと使い捨ての DB を用意します)");
  const browser = await chromium.launch();
  const page = await browser.newPage({ baseURL: base });
  await page.goto("/admin/login");
  await page.getByLabel("パスワード").fill(password);
  await page.getByRole("button", { name: "ログイン" }).click();
  await page.waitForURL((u) => !u.pathname.endsWith("/admin/login"));
  await page.context().storageState({ path: `${dir}/state.json` });
  await browser.close();
}
