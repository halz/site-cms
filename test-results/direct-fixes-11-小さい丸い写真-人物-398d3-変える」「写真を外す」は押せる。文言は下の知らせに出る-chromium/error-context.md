# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: direct-fixes.spec.ts >> 11. 小さい丸い写真(人物のカード)の保存失敗は、道具を隠さない >> 失敗の印だけが出て、「写真を変える」「写真を外す」は押せる。文言は下の知らせに出る
- Location: tests/browser/direct-fixes.spec.ts:416:7

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('[data-lp-photo-failed]')
Expected: visible
Timeout: 15000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" locator('[data-lp-photo-failed]') with timeout 15000ms
  - waiting for locator('[data-lp-photo-failed]')

```

```yaml
- banner:
  - button "LP の画面に戻る"
  - paragraph: テスト direct2
  - paragraph: 下書きに保存済み
  - text: 下書き
  - group "表示の幅":
    - button "PC" [pressed]
    - button "スマホ"
  - button "元に戻す" [disabled]
  - button "やり直す" [disabled]
  - button "履歴"
  - link "プレビュー":
    - /url: /admin/lp-preview/6
  - button "公開する"
- banner: 店名が未設定です（設定 → 店舗情報）
- button "ここに追加"
- button "写真を選ぶ(コンセプトの写真)"
- textbox "見出しを入力"
- textbox "本文を入力"
- button "ここに追加"
- textbox "見出しを入力"
- textbox "説明文を入力"
- list:
  - group "写真 1":
    - button "写真を変える(1 枚目)"
    - textbox "写真の説明（空なら表示しません）"
  - group "写真 2":
    - button "写真を変える(2 枚目)"
    - textbox "写真の説明（空なら表示しません）"
  - group "写真 3":
    - button "写真を変える(3 枚目)"
    - textbox "写真の説明（空なら表示しません）"
- button "ここに追加"
- textbox "小見出し"
- textbox "見出しを入力"
- textbox "説明文を入力"
- list:
  - group "ステップ 1":
    - textbox "ステップの名前"
    - textbox "説明を入力"
    - 'textbox "所要時間（例: 約 10 分）"'
  - group "ステップ 2":
    - textbox "ステップの名前"
    - textbox "説明を入力"
    - 'textbox "所要時間（例: 約 10 分）"'
  - group "ステップ 3":
    - textbox "ステップの名前"
    - textbox "説明を入力"
    - 'textbox "所要時間（例: 約 10 分）"'
  - group "ステップ 4":
    - textbox "ステップの名前"
    - textbox "説明を入力"
    - 'textbox "所要時間（例: 約 10 分）"'
- button "ここに追加"
- textbox "小見出し"
- textbox "見出しを入力"
- textbox "説明文を入力"
- group "カテゴリ 1":
  - 'textbox "カテゴリ名（例: カット）"'
  - textbox "カテゴリの補足（空なら表示しません）"
  - list:
    - group "品目 1":
      - textbox "品名"
      - 'textbox "価格（例: ¥3,000）"'
      - 'textbox "所要時間（例: 約 60 分）"'
      - textbox "説明（空なら表示しません）"
    - group "品目 2":
      - textbox "品名"
      - 'textbox "価格（例: ¥3,000）"'
      - text: 〜
      - 'textbox "所要時間（例: 約 60 分）"'
      - textbox "説明（空なら表示しません）"
    - group "品目 3":
      - textbox "品名"
      - 'textbox "価格（例: ¥3,000）"'
      - 'textbox "所要時間（例: 約 60 分）"'
      - textbox "説明（空なら表示しません）"
- textbox "注記（空なら表示しません）"
- button "ここに追加"
- textbox "小見出し"
- textbox "見出しを入力"
- textbox "説明文を入力"
- list:
  - group "人 1":
    - button "写真を変える(1 人目)"
    - 'textbox "肩書（例: 店長）"'
    - textbox "名前（空なら表示しません）"
    - textbox "紹介文（空なら表示しません）"
    - list:
      - listitem:
        - 'textbox "札（例: 経験 14 年）"'
      - listitem:
        - 'textbox "札（例: 経験 14 年）"'
      - listitem:
        - 'textbox "札（例: 経験 14 年）"'
  - group "人 2":
    - button "写真を選ぶ(2 人目)": B
    - 'textbox "肩書（例: 店長）"'
    - textbox "名前（空なら表示しません）"
    - textbox "紹介文（空なら表示しません）"
    - list:
      - listitem:
        - 'textbox "札（例: 経験 14 年）"'
      - listitem:
        - 'textbox "札（例: 経験 14 年）"'
      - listitem:
        - 'textbox "札（例: 経験 14 年）"'
- text: 人・スタッフ ・カード
- button "移動（ドラッグ。キーボードでは Enter で並べ替えモード）": 移動
- button "上へ"
- button "下へ" [disabled]
- button "複製"
- button "非表示にする"
- button "削除"
- button "ここに追加"
- paragraph: フッターは、「設定 → 店舗情報」に店名・住所・電話を入れると自動で出ます
- paragraph: 上下の矢印で前後の項目へ。Alt と上下の矢印で並べ替え。Enter で入力。Delete で削除。プラスで下に追加。Esc で戻る。
- button "写真を選ぶ（コンセプトの写真）": 写真を選ぶ
- button "写真を変える（1 人目）"
- button "写真を選ぶ（2 人目）"
- toolbar "スタッフ 1 の道具":
  - button "スタッフ 1 を上へ" [disabled]
  - button "スタッフ 1 を下へ"
  - button "スタッフ 1 の下に追加": 下に追加
  - button "スタッフ 1 を削除"
  - text: スタッフ 1 / 2
- button "スタッフを追加 （2 / 12）"
- paragraph: 文字はクリックすると、その場で書き換えられます。変更は自動で下書きに保存されます。
- complementary "編集パネル":
  - button "ページ全体に戻る"
  - heading "人・スタッフ" [level=2]
  - tablist:
    - tab "デザイン" [selected]
    - tab "内容"
  - paragraph: デザインを選ぶと、すぐ左のページに反映されます。文章や写真はそのまま引き継がれます。
  - button "カード" [pressed]:
    - paragraph: STAFF
    - heading "スタッフ紹介" [level=2]
    - paragraph: ご相談をうかがうスタッフです。気軽にお声がけください。
    - list:
      - listitem:
        - paragraph: 代表
        - paragraph: A さん
      - listitem:
        - paragraph: B さん
    - text: カード
  - button "1 人を大きく":
    - paragraph: STAFF
    - heading "スタッフ紹介" [level=2]
    - paragraph: ご相談をうかがうスタッフです。気軽にお声がけください。
    - paragraph: 代表
    - paragraph: A さん
    - list:
      - listitem:
        - paragraph: B さん
    - text: 1 人を大きく
  - button "一覧":
    - paragraph: STAFF
    - heading "スタッフ紹介" [level=2]
    - paragraph: ご相談をうかがうスタッフです。気軽にお声がけください。
    - list:
      - listitem:
        - paragraph: A さん
        - paragraph: 代表
      - listitem:
        - paragraph: B さん
    - text: 一覧
  - button "上へ"
  - button "下へ" [disabled]
  - button "複製"
  - button "非表示"
  - button "削除"
- status
- alert
```

# Test source

```ts
  331 |   await photo.scrollIntoViewIfNeeded();
  332 |   await photo.hover();
  333 |   const chooser = page.waitForEvent("filechooser");
  334 |   await page.locator(`[data-lp-photo-tool="categories.${ci}.rows.0.photo"] button[data-lp-tools]`).first().click();
  335 |   await (await chooser).setFiles(png(250, 20, 20));
  336 |   await expect(page.locator(`[data-lp-photo-tool="categories.${ci}.rows.0.photo"] .lp-progress`)).toBeVisible();
  337 | }
  338 | const priceFrame = (page: Page, ci: number) => page.locator(`[data-section-id="pr"] [data-lp-item="categories.${ci}"]`);
  339 | 
  340 | test.describe("9. 必須 1: 親(料金表のカテゴリ)が動いても、別の項目へ入らない", () => {
  341 |   test("カテゴリ A の行の写真を待つあいだに A を B の後ろへ動かす: 動いた先の A の行に入る(B の行の写真は変わらない)", async ({ page }) => {
  342 |     await priceWithPhotos(page, [priceCat("A", [priceRow("a1", A)]), priceCat("B", [priceRow("b1", B)])]);
  343 |     const gate = await holdUploads(page);
  344 |     await startReplacingPriceRow(page, 0);
  345 |     await priceFrame(page, 0).focus();
  346 |     await page.keyboard.press("Alt+ArrowDown");
  347 |     // 動いた先(2 番目)の A の上に、保存中の線が付いてくる
  348 |     await expect(page.locator('[data-lp-photo-tool="categories.1.rows.0.photo"] .lp-progress')).toBeVisible();
  349 |     gate.release();
  350 |     await expect.poll(async () => (await priceCats()).map((c) => [c.name, c.rows[0].photo]), { timeout: 15_000 }).toEqual([["B", B], ["A", NEW]]);
  351 |   });
  352 | 
  353 |   test("A を消したら入れずに案内する(B の行の写真は変わらない)", async ({ page }) => {
  354 |     await priceWithPhotos(page, [priceCat("A", [priceRow("a1", A)]), priceCat("B", [priceRow("b1", B)])]);
  355 |     const gate = await holdUploads(page);
  356 |     await startReplacingPriceRow(page, 0);
  357 |     await priceFrame(page, 0).focus();
  358 |     await page.keyboard.press("Delete");
  359 |     // 保存待ちのあいだは下書きの保存も待つので、画面で確かめる
  360 |     await expect(page.locator('[data-section-id="pr"] [data-lp-item^="categories."]:not([data-lp-item*=".rows"])')).toHaveCount(1);
  361 |     gate.release();
  362 |     await expect(page.locator("[data-lp-notice]")).toContainText("入れる場所が変わったため、入れていません", { timeout: 15_000 });
  363 |     await expect.poll(async () => (await priceCats()).map((c) => [c.name, c.rows[0].photo]), { timeout: 15_000 }).toEqual([["B", B]]);
  364 |   });
  365 | 
  366 |   test("A と B の行がまったく同じ中身(同じ写真・同じ名前)のとき、A を動かしたら見分けられない: 入れずに案内する(どちらの行も変わらない)", async ({ page }) => {
  367 |     await priceWithPhotos(page, [priceCat("A", [priceRow("同じ", A)]), priceCat("B", [priceRow("同じ", A)])]);
  368 |     const gate = await holdUploads(page);
  369 |     await startReplacingPriceRow(page, 0);
  370 |     await priceFrame(page, 0).focus();
  371 |     await page.keyboard.press("Alt+ArrowDown");
  372 |     const order = () => page.locator('[data-section-id="pr"] [data-lp-item^="categories."]:not([data-lp-item*=".rows"])').evaluateAll((els) => els.map((e) => e.querySelector("[contenteditable]")?.textContent));
  373 |     await expect.poll(order).toEqual(["B", "A"]); // 画面では動いた(保存待ちのあいだは下書きの保存も待つ)
  374 |     gate.release();
  375 |     await expect(page.locator("[data-lp-notice]")).toContainText("入れる場所が変わったため、入れていません", { timeout: 15_000 });
  376 |     await expect.poll(async () => (await priceCats()).map((c) => [c.name, c.rows[0].photo]), { timeout: 15_000 }).toEqual([["B", A], ["A", A]]);
  377 |   });
  378 | });
  379 | 
  380 | test.describe("10. 必須 2: 保存が終わっても、別の場所へ移っていたフォーカスは取らない", () => {
  381 |   const frameOf = (page: Page, i: number) => page.locator(`[data-section-id="g"] [data-lp-photo="images.${i}.src"]`);
  382 |   const activePhoto = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute("data-lp-photo") ?? document.activeElement?.tagName ?? "");
  383 | 
  384 |   test("待っているあいだに別の写真(2 枚目)へフォーカスを移したら、終わってもそのまま(1 枚目へ戻らない)", async ({ page }) => {
  385 |     const gate = await holdUploads(page);
  386 |     await startReplacingFirst(page);
  387 |     await frameOf(page, 1).focus();
  388 |     gate.release();
  389 |     await expect.poll(images, { timeout: 15_000 }).toEqual([NEW, B, C]);
  390 |     await expect.poll(() => activePhoto(page)).toBe("images.1.src");
  391 |     await expect(page.locator('[data-lp-photo-tool="images.0.src"] .lp-progress')).toHaveCount(0);
  392 |     expect(await activePhoto(page)).toBe("images.1.src");
  393 |   });
  394 | 
  395 |   test("待っているあいだに別のセクションの文字の欄へ移したら、終わってもその欄のまま", async ({ page }) => {
  396 |     const gate = await holdUploads(page);
  397 |     await startReplacingFirst(page);
  398 |     const field = page.locator('[data-section-id="f"] [contenteditable]').first();
  399 |     await field.click();
  400 |     await expect(field).toBeFocused();
  401 |     gate.release();
  402 |     await expect.poll(images, { timeout: 15_000 }).toEqual([NEW, B, C]);
  403 |     await expect(field).toBeFocused();
  404 |   });
  405 | 
  406 |   test("何も移していなければ、終わったあと、その写真の枠(または操作の帯)へ戻る(body に落ちない)", async ({ page }) => {
  407 |     const gate = await holdUploads(page);
  408 |     await startReplacingFirst(page);
  409 |     gate.release();
  410 |     await expect.poll(images, { timeout: 15_000 }).toEqual([NEW, B, C]);
  411 |     await expect.poll(() => focused(page)).not.toBe("BODY");
  412 |   });
  413 | });
  414 | 
  415 | test.describe("11. 小さい丸い写真(人物のカード)の保存失敗は、道具を隠さない", () => {
  416 |   test("失敗の印だけが出て、「写真を変える」「写真を外す」は押せる。文言は下の知らせに出る", async ({ page }) => {
  417 |     await setSavedProp("direct2", "pe", "items", [
  418 |       { name: "A さん", role: "代表", bio: "", facts: ["", "", ""], photo: A, links: [] },
  419 |       { name: "B さん", role: "", bio: "", facts: ["", "", ""], photo: null, links: [] },
  420 |     ]);
  421 |     await page.reload();
  422 |     await selectSection(page, "pe");
  423 |     const photo = page.locator('[data-section-id="pe"] [data-lp-photo="items.0.photo"]');
  424 |     await photo.scrollIntoViewIfNeeded();
  425 |     const box = (await photo.boundingBox())!;
  426 |     expect(box.width).toBeLessThan(170); // 小さい写真
  427 |     await photo.hover();
  428 |     const chooser = page.waitForEvent("filechooser");
  429 |     await page.locator('[data-lp-photo-tool="items.0.photo"] button[data-lp-tools]').first().click();
  430 |     await (await chooser).setFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("これは画像ではありません") });
> 431 |     await expect(page.locator("[data-lp-photo-failed]")).toBeVisible({ timeout: 15_000 });
      |                                                          ^ Error: expect(locator).toBeVisible() failed
  432 |     await expect(page.locator("[data-lp-notice]")).toContainText("写真を保存できませんでした");
  433 |     await expect(page.locator('[data-lp-photo-tool="items.0.photo"] [role="alert"]')).toHaveCount(0); // 赤い帯は出さない
  434 |     // 道具が、赤いものに隠れていない(trial: 押せる状態かだけを確かめる)
  435 |     const change = page.getByRole("button", { name: /^写真を変える/ }).first();
  436 |     await change.click({ trial: true });
  437 |     await photo.click({ position: { x: 36, y: 64 } }); // マウスで写真を選ぶ(項目ではなく写真が選ばれて、「写真を外す」が出る。真ん中は「写真を変える」の下)
  438 |     await page.getByRole("button", { name: /^写真を外す/ }).click({ trial: true });
  439 |     // 印は、操作を受けない(上に乗っても、下の道具を押せる)
  440 |     expect(await page.locator("[data-lp-photo-failed]").evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
  441 |   });
  442 | });
  443 | 
  444 | test.describe("12. 「＋ 追加」: 選択を保つ・フォーカスを body に落とさない", () => {
  445 |   test("ギャラリーの「写真を追加」をマウスで押して 2 枚入れる: セクションの選択は残り、フォーカスは足した写真へ", async ({ page }) => {
  446 |     await selectSection(page, "g");
  447 |     const chip = page.locator('[data-lp-add="images"]');
  448 |     await chip.scrollIntoViewIfNeeded();
  449 |     const chooser = page.waitForEvent("filechooser");
  450 |     await chip.click(); // マウス(フォーカスは移らない押し方)
  451 |     await expect(page.locator('[data-section-id="g"][data-selected]')).toHaveCount(1); // 選択が外れない
  452 |     await (await chooser).setFiles([png(250, 20, 20), png(20, 250, 20)]);
  453 |     await expect.poll(images, { timeout: 20_000 }).toEqual([A, B, C, NEW, NEW]);
  454 |     await expect(page.locator('[data-section-id="g"][data-selected]')).toHaveCount(1);
  455 |     await expect(page.locator('[data-section-id="g"] [data-lp-photo="images.3.src"]')).toBeFocused();
  456 |   });
  457 | 
  458 |   test("ほかの「＋ 追加」(ステップ・料金表の行・カテゴリ): 押しても選択は外れず、新しい項目の入力欄に入る", async ({ page }) => {
  459 |     await selectSection(page, "f");
  460 |     await page.locator('[data-lp-add="steps"]').click();
  461 |     await expect(page.locator('[data-section-id="f"][data-selected]')).toHaveCount(1);
  462 |     await expect.poll(stepTitles).toHaveLength(5);
  463 |     await expect(page.locator('[data-section-id="f"] [data-lp-item="steps.4"] [contenteditable]').first()).toBeFocused();
  464 |     await selectSection(page, "pr");
  465 |     const rows = async () => (await priceCats())[0].rows.length;
  466 |     const before = await rows();
  467 |     await page.locator('[data-lp-add="categories.0.rows"]').click();
  468 |     await expect(page.locator('[data-section-id="pr"][data-selected]')).toHaveCount(1);
  469 |     await expect.poll(rows).toBe(before + 1);
  470 |     const cats = (await priceCats()).length;
  471 |     await page.locator('[data-lp-add="categories"]').click();
  472 |     await expect(page.locator('[data-section-id="pr"][data-selected]')).toHaveCount(1);
  473 |     await expect.poll(async () => (await priceCats()).length).toBe(cats + 1);
  474 |   });
  475 | });
  476 | 
  477 | test.describe("13. 通信の失敗は、写真が読めない失敗と分けて案内する", () => {
  478 |   test("保存の通信が途中で切れたら「通信がうまくいかず、保存できませんでした」(「写真を読み込めませんでした」ではない)", async ({ page }) => {
  479 |     await page.route(/\/admin\/lp-editor\/\d+/, (route) => {
  480 |       const req = route.request();
  481 |       if (req.method() === "POST" && (req.headers()["content-type"] ?? "").startsWith("multipart/form-data")) return route.abort("failed");
  482 |       return route.continue();
  483 |     });
  484 |     await selectSection(page, "g");
  485 |     await page.locator('[data-section-id="g"] [data-lp-photo="images.0.src"]').hover();
  486 |     const chooser = page.waitForEvent("filechooser");
  487 |     await page.getByRole("button", { name: "写真を変える（1 枚目）" }).click();
  488 |     await (await chooser).setFiles(png(250, 20, 20));
  489 |     await expect(page.getByRole("alert").filter({ hasText: "写真を保存できませんでした" })).toBeVisible({ timeout: 15_000 });
  490 |     await expect(page.locator("[data-lp-notice]")).toContainText("通信がうまくいかず、保存できませんでした");
  491 |     await expect(page.getByText("写真を読み込めませんでした")).toHaveCount(0);
  492 |     await expect.poll(images).toEqual([A, B, C]);
  493 |   });
  494 | });
  495 | 
  496 | test.describe("14. 料金表「2 段組」: 幅 1920・1100・390 で、「＋ 追加」が文字に重ならない", () => {
  497 |   for (const [width, variant] of [[1920, "columns"], [1100, "columns"], [390, "columns"], [1920, "list"], [1920, "photo"]] as const) {
  498 |     test(`${variant} 幅 ${width}`, async ({ page }) => {
  499 |       await setSavedVariant("pr", variant);
  500 |       await setSavedProp("direct2", "pr", "categories", ["A", "B", "C"].map((n) => priceCat(n, [priceRow(`${n}0`, null), priceRow(`${n}1`, null)])));
  501 |       await setSavedProp("direct2", "pr", "footnote", "キャンセル料・追加料金などの条件があれば、ここに書きます。");
  502 |       await page.setViewportSize({ width, height: 1000 });
  503 |       await page.reload();
  504 |       await selectSection(page, "pr");
  505 |       await page.locator('[data-section-id="pr"]').scrollIntoViewIfNeeded();
  506 |       await expect(page.locator('[data-lp-add="categories"]')).toBeVisible();
  507 |       const overlaps = await page.evaluate(() => {
  508 |         const rect = (e: Element) => e.getBoundingClientRect();
  509 |         const hit = (a: DOMRect, b: DOMRect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  510 |         const chips = [...document.querySelectorAll("[data-lp-add]")];
  511 |         const texts = [...document.querySelectorAll('[data-section-id="pr"] [contenteditable]')];
  512 |         const out: string[] = [];
  513 |         for (const c of chips) for (const t of texts) if (hit(rect(c), rect(t))) out.push(`${c.getAttribute("data-lp-add")} × ${t.textContent}`);
  514 |         for (const [i, c] of chips.entries()) for (const d of chips.slice(i + 1)) if (hit(rect(c), rect(d))) out.push("追加どうし");
  515 |         return out;
  516 |       });
  517 |       expect(overlaps).toEqual([]);
  518 |     });
  519 |   }
  520 | });
  521 | 
```