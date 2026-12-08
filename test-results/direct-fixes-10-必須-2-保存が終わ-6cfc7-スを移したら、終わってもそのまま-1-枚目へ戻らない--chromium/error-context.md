# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: direct-fixes.spec.ts >> 10. 必須 2: 保存が終わっても、別の場所へ移っていたフォーカスは取らない >> 待っているあいだに別の写真(2 枚目)へフォーカスを移したら、終わってもそのまま(1 枚目へ戻らない)
- Location: tests/browser/direct-fixes.spec.ts:384:7

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: "images.1.src"
Received: "images.0.src"
```

# Page snapshot

```yaml
- generic [ref=e1]:
  - generic [ref=e2]:
    - banner [ref=e3]:
      - button "LP の画面に戻る" [ref=e4]
      - generic [ref=e7]:
        - paragraph [ref=e8]: テスト direct2
        - paragraph [ref=e9]: 編集中…
      - generic [ref=e10]: 下書き
      - group "表示の幅" [ref=e12]:
        - button "PC" [pressed] [ref=e13]
        - button "スマホ" [ref=e17]
      - generic [ref=e20]:
        - button "元に戻す" [ref=e21]
        - button "やり直す" [disabled] [ref=e25]
        - button "履歴" [ref=e29]
        - link "プレビュー" [ref=e34] [cursor=pointer]:
          - /url: /admin/lp-preview/6
        - button "公開する" [ref=e35]
    - generic [ref=e36]:
      - generic [ref=e38]:
        - generic [ref=e39]:
          - generic [ref=e40]:
            - button "ここに追加" [ref=e43]
            - generic [ref=e49]:
              - button "写真を選ぶ(コンセプトの写真)" [ref=e51]
              - generic [ref=e52]:
                - textbox "見出しを入力" [ref=e53]
                - textbox "本文を入力" [ref=e55]
            - button "ここに追加" [ref=e58]
            - generic [ref=e61]:
              - generic [ref=e64]:
                - generic [ref=e65]:
                  - textbox "見出しを入力" [ref=e66]
                  - textbox "説明文を入力" [ref=e67]
                - list [ref=e68]:
                  - group "写真 1" [ref=e69]:
                    - button "写真を変える(1 枚目)" [active] [ref=e71]
                    - textbox "写真の説明（空なら表示しません）" [ref=e72]
                  - group "写真 2" [ref=e73]:
                    - button "写真を変える(2 枚目)" [ref=e75]
                    - textbox "写真の説明（空なら表示しません）" [ref=e76]
                  - group "写真 3" [ref=e77]:
                    - button "写真を変える(3 枚目)" [ref=e79]
                    - textbox "写真の説明（空なら表示しません）" [ref=e80]
              - generic:
                - text: ギャラリー
                - generic: ・グリッド
              - generic [ref=e81]:
                - button "移動（ドラッグ。キーボードでは Enter で並べ替えモード）" [ref=e82]:
                  - generic [ref=e90]: 移動
                - button "上へ" [ref=e91]
                - button "下へ" [ref=e94]
                - button "複製" [ref=e97]
                - button "非表示にする" [ref=e101]
                - button "削除" [ref=e105]
            - button "ここに追加" [ref=e110]
            - generic [ref=e116]:
              - generic [ref=e117]:
                - textbox "小見出し" [ref=e118]
                - textbox "見出しを入力" [ref=e119]
                - textbox "説明文を入力" [ref=e120]
              - list [ref=e121]:
                - group "ステップ 1" [ref=e122]:
                  - generic [aria-hidden] [ref=e123]: "1"
                  - generic [ref=e125]:
                    - textbox "ステップの名前" [ref=e126]
                    - textbox "説明を入力" [ref=e127]
                    - 'textbox "所要時間（例: 約 10 分）" [ref=e129]'
                - group "ステップ 2" [ref=e130]:
                  - generic [aria-hidden] [ref=e131]: "2"
                  - generic [ref=e133]:
                    - textbox "ステップの名前" [ref=e134]
                    - textbox "説明を入力" [ref=e135]
                    - 'textbox "所要時間（例: 約 10 分）" [ref=e137]'
                - group "ステップ 3" [ref=e138]:
                  - generic [aria-hidden] [ref=e139]: "3"
                  - generic [ref=e141]:
                    - textbox "ステップの名前" [ref=e142]
                    - textbox "説明を入力" [ref=e143]
                    - 'textbox "所要時間（例: 約 10 分）" [ref=e145]'
                - group "ステップ 4" [ref=e146]:
                  - generic [aria-hidden] [ref=e147]: "4"
                  - generic [ref=e148]:
                    - textbox "ステップの名前" [ref=e149]
                    - textbox "説明を入力" [ref=e150]
                    - 'textbox "所要時間（例: 約 10 分）" [ref=e152]'
            - button "ここに追加" [ref=e155]
            - generic [ref=e161]:
              - generic [ref=e163]:
                - textbox "小見出し" [ref=e164]
                - textbox "見出しを入力" [ref=e165]
                - textbox "説明文を入力" [ref=e166]
              - generic [ref=e167]:
                - group "カテゴリ 1" [ref=e169]:
                  - generic [ref=e170]:
                    - 'textbox "カテゴリ名（例: カット）" [ref=e171]'
                    - textbox "カテゴリの補足（空なら表示しません）" [ref=e172]
                  - list [ref=e173]:
                    - group "品目 1" [ref=e174]:
                      - generic [ref=e175]:
                        - textbox "品名" [ref=e177]
                        - 'textbox "価格（例: ¥3,000）" [ref=e180]'
                      - generic [ref=e181]:
                        - 'textbox "所要時間（例: 約 60 分）" [ref=e182]'
                        - textbox "説明（空なら表示しません）" [ref=e183]
                    - group "品目 2" [ref=e184]:
                      - generic [ref=e185]:
                        - textbox "品名" [ref=e187]
                        - generic [ref=e189]:
                          - 'textbox "価格（例: ¥3,000）" [ref=e190]'
                          - generic [ref=e191]: 〜
                      - generic [ref=e192]:
                        - 'textbox "所要時間（例: 約 60 分）" [ref=e193]'
                        - textbox "説明（空なら表示しません）" [ref=e194]
                    - group "品目 3" [ref=e195]:
                      - generic [ref=e196]:
                        - textbox "品名" [ref=e198]
                        - 'textbox "価格（例: ¥3,000）" [ref=e201]'
                      - generic [ref=e202]:
                        - 'textbox "所要時間（例: 約 60 分）" [ref=e203]'
                        - textbox "説明（空なら表示しません）" [ref=e204]
                - textbox "注記（空なら表示しません）" [ref=e205]
            - button "ここに追加" [ref=e208]
            - generic [ref=e214]:
              - generic [ref=e215]:
                - textbox "小見出し" [ref=e216]
                - textbox "見出しを入力" [ref=e217]
                - textbox "説明文を入力" [ref=e218]
              - list [ref=e219]:
                - group "人 1" [ref=e220]:
                  - button "写真を選ぶ(1 人目)" [ref=e221]: お
                  - generic [ref=e222]:
                    - 'textbox "肩書（例: 店長）" [ref=e223]'
                    - textbox "名前（空なら表示しません）" [ref=e224]
                    - textbox "紹介文（空なら表示しません）" [ref=e225]
                    - list [ref=e227]:
                      - listitem [ref=e228]:
                        - 'textbox "札（例: 経験 14 年）" [ref=e229]'
                      - listitem [ref=e230]:
                        - 'textbox "札（例: 経験 14 年）" [ref=e231]'
                      - listitem [ref=e232]:
                        - 'textbox "札（例: 経験 14 年）" [ref=e233]'
                - group "人 2" [ref=e234]:
                  - button "写真を選ぶ(2 人目)" [ref=e235]: お
                  - generic [ref=e236]:
                    - 'textbox "肩書（例: 店長）" [ref=e237]'
                    - textbox "名前（空なら表示しません）" [ref=e238]
                    - textbox "紹介文（空なら表示しません）" [ref=e239]
                    - list [ref=e241]:
                      - listitem [ref=e242]:
                        - 'textbox "札（例: 経験 14 年）" [ref=e243]'
                      - listitem [ref=e244]:
                        - 'textbox "札（例: 経験 14 年）" [ref=e245]'
                      - listitem [ref=e246]:
                        - 'textbox "札（例: 経験 14 年）" [ref=e247]'
                - group "人 3" [ref=e248]:
                  - button "写真を選ぶ(3 人目)" [ref=e249]: お
                  - generic [ref=e250]:
                    - 'textbox "肩書（例: 店長）" [ref=e251]'
                    - textbox "名前（空なら表示しません）" [ref=e252]
                    - textbox "紹介文（空なら表示しません）" [ref=e253]
                    - list [ref=e255]:
                      - listitem [ref=e256]:
                        - 'textbox "札（例: 経験 14 年）" [ref=e257]'
                      - listitem [ref=e258]:
                        - 'textbox "札（例: 経験 14 年）" [ref=e259]'
                      - listitem [ref=e260]:
                        - 'textbox "札（例: 経験 14 年）" [ref=e261]'
            - button "ここに追加" [ref=e264]
            - paragraph [ref=e268]: フッターは、「設定 → 店舗情報」に店名・住所・電話を入れると自動で出ます
          - generic:
            - paragraph: 上下の矢印で前後の項目へ。Alt と上下の矢印で並べ替え。Enter で入力。Delete で削除。プラスで下に追加。Esc で戻る。
            - button "写真を選ぶ（コンセプトの写真）" [ref=e269]: 写真を選ぶ
            - generic:
              - button "写真を変える（1 枚目）" [ref=e273]: 写真を変える
              - button "写真を外す（1 枚目）" [ref=e277]
            - button "写真を選ぶ（1 人目）" [ref=e280]
            - button "写真を選ぶ（2 人目）" [ref=e284]
            - button "写真を選ぶ（3 人目）" [ref=e288]
            - toolbar "写真 1 の道具" [ref=e292]:
              - button "写真 1 を上へ" [disabled]
              - button "写真 1 を下へ" [ref=e301]
              - button "写真 1 の下に追加" [ref=e305]: 下に追加
              - button "写真 1 を削除" [ref=e308]
            - button "写真を追加（複数可） （3 / 24）" [ref=e311]:
              - generic [ref=e314]: 写真を追加（複数可）
              - generic [ref=e315]: （3 / 24）
        - paragraph [ref=e316]: 文字はクリックすると、その場で書き換えられます。変更は自動で下書きに保存されます。
      - complementary "編集パネル" [ref=e317]:
        - generic [ref=e318]:
          - generic [ref=e319]:
            - button "ページ全体に戻る" [ref=e320]
            - heading "ギャラリー" [level=2] [ref=e323]
          - tablist [ref=e324]:
            - tab "デザイン" [selected] [ref=e325]
            - tab "内容" [ref=e326]
          - generic [ref=e328]:
            - paragraph [ref=e329]: デザインを選ぶと、すぐ左のページに反映されます。文章や写真はそのまま引き継がれます。
            - button "グリッド" [pressed] [ref=e330]:
              - generic [ref=e331]:
                - generic:
                  - generic:
                    - generic:
                      - generic:
                        - generic:
                          - heading "ギャラリー" [level=2]
                        - list:
                          - listitem
                          - listitem
                          - listitem
            - button "横に流す" [ref=e336]:
              - generic [ref=e337]:
                - generic:
                  - generic:
                    - generic:
                      - generic:
                        - generic:
                          - heading "ギャラリー" [level=2]
                        - list:
                          - listitem
                          - listitem
                          - listitem
          - generic [ref=e339]:
            - button "上へ" [ref=e340]
            - button "下へ" [ref=e343]
            - button "複製" [ref=e346]
            - button "非表示" [ref=e350]
            - button "削除" [ref=e354]
    - status
  - alert [ref=e357]
```

# Test source

```ts
  292 |   });
  293 | });
  294 | 
  295 | test.describe("8. 空の一覧の案内", () => {
  296 |   test("空の一覧は「〜はまだありません」。古い「サイドバーの「内容」で追加」は出ない", async ({ page }) => {
  297 |     await setSavedProp("direct2", "f", "steps", []);
  298 |     await page.reload();
  299 |     const hint = page.locator('[data-section-id="f"] [data-lp-empty="steps"]');
  300 |     await expect(hint).toHaveText("ステップはまだありません");
  301 |     await expect(page.getByText("サイドバーの「内容」で追加")).toHaveCount(0);
  302 |   });
  303 | });
  304 | 
  305 | // ---- 2 回目の修正(PR #10 のレビュー・QA の指摘) ----
  306 | 
  307 | /** セクションのデザイン案(variant)を、保存済みの下書きで変える */
  308 | async function setSavedVariant(sectionId: string, variant: string) {
  309 |   const c = await openDb();
  310 |   const r = await c.execute({ sql: "select draft from lp_pages where id = ?", args: [PAGE_ID.direct2] });
  311 |   const doc = JSON.parse(String(r.rows[0].draft)) as { sections: { id: string; variant: string }[] };
  312 |   doc.sections.find((x) => x.id === sectionId)!.variant = variant;
  313 |   await c.execute({ sql: "update lp_pages set draft = ? where id = ?", args: [JSON.stringify(doc), PAGE_ID.direct2] });
  314 |   c.close();
  315 | }
  316 | const priceRow = (name: string, photo: string | null) => ({ name, price: "¥1,000", from: false, unit: "", duration: "", desc: "", tag: "", photo });
  317 | const priceCat = (name: string, rows: ReturnType<typeof priceRow>[]) => ({ name, note: "", rows });
  318 | type PriceCat = ReturnType<typeof priceCat>;
  319 | const priceCats = async () => (await savedProps("direct2", "pr")).categories as PriceCat[];
  320 | const png = (r: number, g: number, b: number) => ({ name: "n.png", mimeType: "image/png", buffer: colorPng(r, g, b) });
  321 | /** 写真つきの料金表(行ごとの写真)にして、画面を開き直す */
  322 | async function priceWithPhotos(page: Page, cats: PriceCat[]) {
  323 |   await setSavedVariant("pr", "photo");
  324 |   await setSavedProp("direct2", "pr", "categories", cats);
  325 |   await page.reload();
  326 |   await selectSection(page, "pr");
  327 | }
  328 | /** 料金表の、カテゴリ ci の 1 行目の写真を選び直して、保存待ちにする */
  329 | async function startReplacingPriceRow(page: Page, ci: number) {
  330 |   const photo = page.locator(`[data-section-id="pr"] [data-lp-photo="categories.${ci}.rows.0.photo"]`);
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
> 392 |     expect(await activePhoto(page)).toBe("images.1.src");
      |                                     ^ Error: expect(received).toBe(expected) // Object.is equality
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
  431 |     await expect(page.locator("[data-lp-photo-failed]")).toBeVisible({ timeout: 15_000 });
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
```