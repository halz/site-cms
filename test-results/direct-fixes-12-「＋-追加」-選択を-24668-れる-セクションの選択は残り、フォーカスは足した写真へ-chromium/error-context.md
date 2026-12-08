# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: direct-fixes.spec.ts >> 12. 「＋ 追加」: 選択を保つ・フォーカスを body に落とさない >> ギャラリーの「写真を追加」をマウスで押して 2 枚入れる: セクションの選択は残り、フォーカスは足した写真へ
- Location: tests/browser/direct-fixes.spec.ts:445:7

# Error details

```
Error: expect(locator).toHaveCount(expected) failed

Locator:  locator('[data-section-id="g"][data-selected]')
Expected: 1
Received: 0
Timeout:  8000ms

Call log:
  - Expect "toHaveCount" locator('[data-section-id="g"][data-selected]') with timeout 8000ms
  - waiting for locator('[data-section-id="g"][data-selected]')
    20 × locator resolved to 0 elements
       - unexpected value "0"

```

# Page snapshot

```yaml
- generic [ref=e1]:
  - generic [ref=e2]:
    - banner [ref=e3]:
      - button "LP の画面に戻る" [ref=e4]
      - generic [ref=e7]:
        - paragraph [ref=e8]: テスト direct2
        - paragraph [ref=e9]: 下書きに保存済み
      - generic [ref=e10]: 下書き
      - group "表示の幅" [ref=e12]:
        - button "PC" [pressed] [ref=e13]
        - button "スマホ" [ref=e17]
      - generic [ref=e20]:
        - button "元に戻す" [disabled] [ref=e21]
        - button "やり直す" [disabled] [ref=e25]
        - button "履歴" [ref=e29]
        - link "プレビュー" [ref=e34] [cursor=pointer]:
          - /url: /admin/lp-preview/6
        - button "公開する" [ref=e35]
    - generic [ref=e36]:
      - generic [ref=e38]:
        - generic [ref=e39]:
          - generic [ref=e40]:
            - banner [ref=e41] [cursor=pointer]:
              - generic "設定 → 店舗情報で店名を入れると、ここに出ます" [ref=e43]: 店名が未設定です（設定 → 店舗情報）
            - button "ここに追加" [ref=e47]
            - generic [ref=e53]:
              - button "写真を選ぶ(コンセプトの写真)" [ref=e55]
              - generic [ref=e56]:
                - textbox "見出しを入力" [ref=e57]
                - textbox "本文を入力" [ref=e59]
            - button "ここに追加" [ref=e62]
            - generic [ref=e65]:
              - generic [ref=e68]:
                - generic [ref=e69]:
                  - textbox "見出しを入力" [active] [ref=e70]
                  - textbox "説明文を入力" [ref=e71]
                - list [ref=e72]:
                  - group "写真 1" [ref=e73]:
                    - button "写真を変える(1 枚目)" [ref=e75]
                    - textbox "写真の説明（空なら表示しません）" [ref=e76]
                  - group "写真 2" [ref=e77]:
                    - button "写真を変える(2 枚目)" [ref=e79]
                    - textbox "写真の説明（空なら表示しません）" [ref=e80]
                  - group "写真 3" [ref=e81]:
                    - button "写真を変える(3 枚目)" [ref=e83]
                    - textbox "写真の説明（空なら表示しません）" [ref=e84]
              - generic:
                - text: ギャラリー
                - generic: ・グリッド
            - button "ここに追加" [ref=e87]
            - generic [ref=e93]:
              - generic [ref=e94]:
                - textbox "小見出し" [ref=e95]
                - textbox "見出しを入力" [ref=e96]
                - textbox "説明文を入力" [ref=e97]
              - list [ref=e98]:
                - group "ステップ 1" [ref=e99]:
                  - generic [aria-hidden] [ref=e100]: "1"
                  - generic [ref=e102]:
                    - textbox "ステップの名前" [ref=e103]
                    - textbox "説明を入力" [ref=e104]
                    - 'textbox "所要時間（例: 約 10 分）" [ref=e106]'
                - group "ステップ 2" [ref=e107]:
                  - generic [aria-hidden] [ref=e108]: "2"
                  - generic [ref=e110]:
                    - textbox "ステップの名前" [ref=e111]
                    - textbox "説明を入力" [ref=e112]
                    - 'textbox "所要時間（例: 約 10 分）" [ref=e114]'
                - group "ステップ 3" [ref=e115]:
                  - generic [aria-hidden] [ref=e116]: "3"
                  - generic [ref=e118]:
                    - textbox "ステップの名前" [ref=e119]
                    - textbox "説明を入力" [ref=e120]
                    - 'textbox "所要時間（例: 約 10 分）" [ref=e122]'
                - group "ステップ 4" [ref=e123]:
                  - generic [aria-hidden] [ref=e124]: "4"
                  - generic [ref=e125]:
                    - textbox "ステップの名前" [ref=e126]
                    - textbox "説明を入力" [ref=e127]
                    - 'textbox "所要時間（例: 約 10 分）" [ref=e129]'
            - button "ここに追加" [ref=e132]
            - generic [ref=e138]:
              - generic [ref=e140]:
                - textbox "小見出し" [ref=e141]
                - textbox "見出しを入力" [ref=e142]
                - textbox "説明文を入力" [ref=e143]
              - generic [ref=e144]:
                - group "カテゴリ 1" [ref=e146]:
                  - generic [ref=e147]:
                    - 'textbox "カテゴリ名（例: カット）" [ref=e148]'
                    - textbox "カテゴリの補足（空なら表示しません）" [ref=e149]
                  - list [ref=e150]:
                    - group "品目 1" [ref=e151]:
                      - generic [ref=e152]:
                        - textbox "品名" [ref=e154]
                        - 'textbox "価格（例: ¥3,000）" [ref=e157]'
                      - generic [ref=e158]:
                        - 'textbox "所要時間（例: 約 60 分）" [ref=e159]'
                        - textbox "説明（空なら表示しません）" [ref=e160]
                    - group "品目 2" [ref=e161]:
                      - generic [ref=e162]:
                        - textbox "品名" [ref=e164]
                        - generic [ref=e166]:
                          - 'textbox "価格（例: ¥3,000）" [ref=e167]'
                          - generic [ref=e168]: 〜
                      - generic [ref=e169]:
                        - 'textbox "所要時間（例: 約 60 分）" [ref=e170]'
                        - textbox "説明（空なら表示しません）" [ref=e171]
                    - group "品目 3" [ref=e172]:
                      - generic [ref=e173]:
                        - textbox "品名" [ref=e175]
                        - 'textbox "価格（例: ¥3,000）" [ref=e178]'
                      - generic [ref=e179]:
                        - 'textbox "所要時間（例: 約 60 分）" [ref=e180]'
                        - textbox "説明（空なら表示しません）" [ref=e181]
                - textbox "注記（空なら表示しません）" [ref=e182]
            - button "ここに追加" [ref=e185]
            - generic [ref=e191]:
              - generic [ref=e192]:
                - textbox "小見出し" [ref=e193]
                - textbox "見出しを入力" [ref=e194]
                - textbox "説明文を入力" [ref=e195]
              - list [ref=e196]:
                - group "人 1" [ref=e197]:
                  - button "写真を選ぶ(1 人目)" [ref=e198]: お
                  - generic [ref=e199]:
                    - 'textbox "肩書（例: 店長）" [ref=e200]'
                    - textbox "名前（空なら表示しません）" [ref=e201]
                    - textbox "紹介文（空なら表示しません）" [ref=e202]
                    - list [ref=e204]:
                      - listitem [ref=e205]:
                        - 'textbox "札（例: 経験 14 年）" [ref=e206]'
                      - listitem [ref=e207]:
                        - 'textbox "札（例: 経験 14 年）" [ref=e208]'
                      - listitem [ref=e209]:
                        - 'textbox "札（例: 経験 14 年）" [ref=e210]'
                - group "人 2" [ref=e211]:
                  - button "写真を選ぶ(2 人目)" [ref=e212]: お
                  - generic [ref=e213]:
                    - 'textbox "肩書（例: 店長）" [ref=e214]'
                    - textbox "名前（空なら表示しません）" [ref=e215]
                    - textbox "紹介文（空なら表示しません）" [ref=e216]
                    - list [ref=e218]:
                      - listitem [ref=e219]:
                        - 'textbox "札（例: 経験 14 年）" [ref=e220]'
                      - listitem [ref=e221]:
                        - 'textbox "札（例: 経験 14 年）" [ref=e222]'
                      - listitem [ref=e223]:
                        - 'textbox "札（例: 経験 14 年）" [ref=e224]'
                - group "人 3" [ref=e225]:
                  - button "写真を選ぶ(3 人目)" [ref=e226]: お
                  - generic [ref=e227]:
                    - 'textbox "肩書（例: 店長）" [ref=e228]'
                    - textbox "名前（空なら表示しません）" [ref=e229]
                    - textbox "紹介文（空なら表示しません）" [ref=e230]
                    - list [ref=e232]:
                      - listitem [ref=e233]:
                        - 'textbox "札（例: 経験 14 年）" [ref=e234]'
                      - listitem [ref=e235]:
                        - 'textbox "札（例: 経験 14 年）" [ref=e236]'
                      - listitem [ref=e237]:
                        - 'textbox "札（例: 経験 14 年）" [ref=e238]'
            - button "ここに追加" [ref=e241]
            - paragraph [ref=e245]: フッターは、「設定 → 店舗情報」に店名・住所・電話を入れると自動で出ます
          - generic:
            - paragraph: 上下の矢印で前後の項目へ。Alt と上下の矢印で並べ替え。Enter で入力。Delete で削除。プラスで下に追加。Esc で戻る。
            - button "写真を選ぶ（コンセプトの写真）" [ref=e246]: 写真を選ぶ
            - button "写真を選ぶ（1 人目）" [ref=e250]
            - button "写真を選ぶ（2 人目）" [ref=e254]
            - button "写真を選ぶ（3 人目）" [ref=e258]
        - paragraph [ref=e262]: 文字はクリックすると、その場で書き換えられます。変更は自動で下書きに保存されます。
      - complementary "編集パネル" [ref=e263]:
        - generic [ref=e264]:
          - heading "ページ全体" [level=2] [ref=e266]
          - generic [ref=e267]:
            - paragraph [ref=e268]: 左のページの部分（セクション）をクリックすると、その部分のデザインと内容を変えられます。文字はクリックすると、その場で書き換えられます。
            - generic [ref=e269]:
              - heading "配色" [level=3] [ref=e270]
              - generic [ref=e271]:
                - button "リネン（生成り × こげ茶）" [pressed] [ref=e272]
                - button "モノトーン（白 × 黒）" [ref=e278]
                - button "セージ（淡い緑）" [ref=e284]
                - button "ローズ（ピンクベージュ）" [ref=e290]
                - button "ネイビー（白 × 紺）" [ref=e296]
            - generic [ref=e302]:
              - heading "書体" [level=3] [ref=e303]
              - generic [ref=e304]:
                - button "毎日を、ていねいに ゴシック体" [pressed] [ref=e305]:
                  - generic [ref=e306]: 毎日を、ていねいに
                  - generic [ref=e307]: ゴシック体
                - button "毎日を、ていねいに 明朝体" [ref=e308]:
                  - generic [ref=e309]: 毎日を、ていねいに
                  - generic [ref=e310]: 明朝体
            - generic [ref=e311]:
              - heading "レイアウト" [level=3] [ref=e312]
              - generic [ref=e313]:
                - button "標準" [pressed] [ref=e314]
                - button "パララックス" [ref=e320]
              - paragraph [ref=e325]: セクションを上から順に並べます
            - generic [ref=e326]:
              - heading "動き" [level=3] [ref=e327]
              - generic [ref=e328]:
                - button "なし" [ref=e329]
                - button "上品" [pressed] [ref=e336]
                - button "軽やか" [ref=e343]
              - paragraph [ref=e350]: ゆっくり、ふわっと現れます（おすすめ）。編集画面では動きません。上の「プレビュー」で確かめられます
            - generic [ref=e351]:
              - heading "ページの構成" [level=3] [ref=e352]
              - button "ヘッダー 最初の画面を過ぎたら" [ref=e353]:
                - generic [ref=e354]: ヘッダー
                - generic [ref=e355]: 最初の画面を過ぎたら
              - button "固定ボタン（予約・電話） 下の帯" [ref=e356]:
                - generic [ref=e357]: 固定ボタン（予約・電話）
                - generic [ref=e358]: 下の帯
              - list [ref=e359]:
                - listitem [ref=e360]:
                  - button "1 コンセプト 写真付き" [ref=e361]:
                    - generic [ref=e362]: "1"
                    - generic [ref=e363]: コンセプト
                    - generic [ref=e364]: 写真付き
                  - button "コンセプトを上へ" [disabled] [ref=e365]
                  - button "コンセプトを下へ" [ref=e368]
                - listitem [ref=e371]:
                  - button "2 ギャラリー グリッド" [ref=e372]:
                    - generic [ref=e373]: "2"
                    - generic [ref=e374]: ギャラリー
                    - generic [ref=e375]: グリッド
                  - button "ギャラリーを上へ" [ref=e376]
                  - button "ギャラリーを下へ" [ref=e379]
                - listitem [ref=e382]:
                  - button "3 流れ 縦に並べる" [ref=e383]:
                    - generic [ref=e384]: "3"
                    - generic [ref=e385]: 流れ
                    - generic [ref=e386]: 縦に並べる
                  - button "流れを上へ" [ref=e387]
                  - button "流れを下へ" [ref=e390]
                - listitem [ref=e393]:
                  - button "4 料金・メニュー表 一覧" [ref=e394]:
                    - generic [ref=e395]: "4"
                    - generic [ref=e396]: 料金・メニュー表
                    - generic [ref=e397]: 一覧
                  - button "料金・メニュー表を上へ" [ref=e398]
                  - button "料金・メニュー表を下へ" [ref=e401]
                - listitem [ref=e404]:
                  - button "5 人・スタッフ カード" [ref=e405]:
                    - generic [ref=e406]: "5"
                    - generic [ref=e407]: 人・スタッフ
                    - generic [ref=e408]: カード
                  - button "人・スタッフを上へ" [ref=e409]
                  - button "人・スタッフを下へ" [disabled] [ref=e412]
              - button "セクションを追加" [ref=e415]
              - button "セクションを並べ替える" [ref=e418]
            - generic [ref=e421]:
              - paragraph [ref=e422]:
                - text: "公開ページの URL:"
                - generic [ref=e423]: http://localhost:3151/t-direct2（まだ公開していません）
              - paragraph [ref=e424]:
                - text: URL 名や、検索結果に出すタイトル・説明は
                - link "LP の基本の設定" [ref=e425] [cursor=pointer]:
                  - /url: /admin/lp/6
                - text: で変えられます。
              - paragraph [ref=e426]: 住所・電話・営業時間は「設定 → 店舗情報」の内容が自動で入ります。表示はPCの幅です。
    - status
  - alert [ref=e427]
```

# Test source

```ts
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
> 451 |     await expect(page.locator('[data-section-id="g"][data-selected]')).toHaveCount(1); // 選択が外れない
      |                                                                        ^ Error: expect(locator).toHaveCount(expected) failed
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