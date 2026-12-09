# src/lp — LP 作成(サイト管理の中心の機能)

LP 作成の機能を、アプリの他の部分から切り離せるようにまとめたフォルダです。
いまはこのサイト管理アプリに組み込んで動かしていますが、別のアプリに載せる・単体のサービスにするときは、
`host/` の中身(差し込み口の実装)を差し替えます。

## フォルダ

| フォルダ | 中身 | 読んでよいもの |
|---|---|---|
| `core/` | 純粋な処理。ページの型(`doc.ts`)・編集操作(`edit.ts`)・AI 編集(`ai.ts`)・履歴・URL・差し込み口の形(`ports.ts`) | `core/` と、セクションの定義(`sections/**/def.ts`)だけ |
| `sections/` | セクションの種類。1 種類 = 1 フォルダ(下の「種類を足す」) | `core/`・`ui/section-kit`・`host/format`。編集フォームは `editor/` も |
| `ui/` | 公開ページの表示(`lp-view`・ヘッダー・動き・CSS) | `core/`・`sections/views`・`host/format` |
| `editor/` | 編集画面(ブラウザ側)と Server Action | `core/`・`sections/`・`ui/`・`server/`・`host/` |
| `server/` | DB への保存(`store.ts`)・設定・権限の確認・キャッシュ | `core/`・`host/` |
| `templates/` | **見本(テンプレート)**。業種ごとの「セクションの並び + デザイン案 + サンプルの文章 + 配色」(`LpTemplate`)と、見本からページの内容を作る関数(`buildTemplateDoc`)。純粋なデータ。ページを作る画面(`app/admin/(app)/lp/new`)が読む | `core/` |
| `host/` | **差し込み口の実装**。ここだけが、アプリの機能(`@/lib/…` など)を読める | 何でも |
| `public.ts` / `public-edge.ts` | **アプリの側が LP を使う入口**。LP の外のコードは、この 2 つ以外を読まない | — |

画面の入口(ルート)は `src/app/` に残しています: `lp-editor`・`lp-preview`・`site`・`site-assets`・`(app)/lp`。

このうち次の 4 つは ESLint(`eslint.config.mjs` の `lpBoundaries`)で確かめていて、違反するとエラーになります。

1. LP の外のコードは、`public.ts`・`public-edge.ts` だけを読む
2. LP の中のコードは、`host/` 以外でアプリの機能を読まない
3. `core/` とセクションの定義(`def.ts`)は、画面・サーバー・DB を読まない
4. セクションの表示(`view.tsx`)は `"use client"` にしない(お店のデータがまるごと公開ページの HTML に載るため)

## 差し込み口(載っているアプリに頼むこと)

形は `core/ports.ts` の `LpHost`、実装は `host/`。

- `auth` — ログイン中の人が LP でできること、操作の記録に残す「だれが」
- `audit` — 操作の記録(監査ログ)
- `ai` — AI 編集の状態(使えるか・今月の残り)と、AI への問い合わせ
- `data` — お店のデータ(店舗情報・Instagram・Google。メニュー・スタッフ・プロモーションはサロン時代のもので、いまは空)。
  `host/data-map.ts` で **LP に出す項目だけを 1 つずつ写します**(原価・連絡先・メモなどは渡しません。テストで固定)
- `site` — 決まった値(AI への前提「日本の◯◯」の既定「お店」、管理画面へのリンク)

アプリの側でお店のデータを保存したら `invalidateLpInAction()`(`public.ts`)を呼ぶと、公開ページにすぐ反映されます。

## セクションの種類を足す

`sections/<パック>/<種類>/` に 4 つのファイルを作り、それぞれの対応表に 1 行足します(足し忘れは型のエラーになります)。

| ファイル | 中身 | 対応表 |
|---|---|---|
| `def.ts` | 名前・デザイン案・既定の内容・正規化・使うデータ(`needs`)・AI に直してもらえる場所 | `sections/defs.ts`(パックと並び順) |
| `view.tsx` | 表示(フックを使わない。`"use client"` にしない) | `sections/views.tsx` |
| `fields.tsx` | 編集画面の「内容」の欄 | `sections/fields.tsx` |
| `ai-schema.ts` | AI の答えの形(zod) | `sections/ai-schemas.ts` |

- パックは 3 つ: `core`(どの業種でも使える。料金・メニュー表 `price`、基本情報の表 `info`、数字で見る `stats`、流れ `flow`、人・スタッフ `people`、お知らせ `news`、予約・問い合わせ `contact` もここ。中身は DB ではなくセクションの内容に持つ)・`salon`(メニュー・スタッフ・プロモーション。サロン時代の保存済みページのために残していて、新しく置けない)・`social`(Instagram・Google)
- 表示が受け取るお店のデータは、`needs` に書いたものだけです(書いていないデータを読むと型のエラー)。
  店舗情報と予約(ボタンの行き先)は、どの種類にも渡ります
- 保存されている文書の形(`v`)を変えるときは、`normalize` で古い値を受けられるようにします
- 一覧の中の項目(例: 料金表の行)を AI に直してもらうときは、`ai.parts` で直せる場所を返します。AI の答えは、項目の中の書き換え対象でない値(価格・写真など)を壊さずに重ねて使われます
- `core/__tests__/fixtures.ts` の `LEGACY_TYPES`(段階 1B より前の 14 種類)は、保存済みページの表示が変わっていないことを固定するテスト用です。新しい種類は `NEW_TYPES`・`NEW_TYPES_B`(段階 1B 後半の 3 種類)と各種類のテストで確かめます
- 連絡手段(電話・LINE・外部の予約サイト・メール・Instagram)は、サイトの設定(`LpSettings.contacts`)の 1 か所に持ちます。`contact` セクションと画面に固定するボタン(`LpDoc.fixedCta`、`ui/lp-fixed-cta.tsx`)は、ここから選びます(`core/contacts.ts`)。既存の予約ボタンの行き先(`bookingUrl`)は、そのまま自動で「ネット予約」になります
- 日付で変わる表示(お知らせの「古くなったら隠す」)の「今日」(`data.today`)は、公開ページではキャッシュの中ではなく、表示のたびに `getPublicLp`(`server/store.ts`)が日本時間で重ねます(`core/today.ts`)。公開データは 60 秒キャッシュされ、期限が切れた直後の 1 回は古い値を返すため
- 画面に固定するボタンは `position: fixed` にせず、高さ 0 の sticky の枠に重ねます(LpRoot がコンテナクエリの基準で、fixed の基準にもなってしまうため。ヘッダーと同じ作り)

## 確かめ方

```
npx tsc --noEmit -p .
npx eslint src
npx vitest run
```

`core/__tests__/golden.test.ts` と `ui/__tests__/render.test.ts` は、いまの動き(既定値・正規化・AI の形・表示の HTML)を
スナップショットで固定しています。わざと変えたときは `npx vitest run -u` で更新し、差分を確かめてください。

本物のブラウザでの確かめ(入力・Enter・貼り付け・元に戻す・日本語入力の近似・太字とリンク・直接編集の操作)は `npm run test:browser`(`tests/browser`、Playwright)。
`npm test` には入らない別のコマンドで、CI でも別のジョブ。先に `npm run build`。使い捨ての DB で `next start` を立てて動かし、終わると片付ける(`scripts/browser-test/run.mts`)。
日本語入力は、CDP の `Input.imeSetComposition` で変換のイベントを出させる近似(OS の日本語入力そのものではない)。

## 太字とリンク(段階 1)

- 保存する文字列は `**太字**` と `[文字](URL)`。HTML は保存も表示もしない。解釈は `core/rich.ts` の `parseRich` / `serializeRich`(純関数)1 か所。公開側(`ui/rich.tsx`)・編集画面・保存時の正規化(`normalizeRich`)が同じものを通る。
- 使える欄は、セクションの `def.ts` の `rich`(欄のパス。`items.*.a` の形)で決める。複数行の文章の欄だけ(見出し・ボタンの文字・名前・料金などは対象外。hero の `lead` は写真の上の文字色が決まっているので対象外)。
- リンクの行き先は `safeHref` が決める: `https:` `http:` `tel:` `mailto:` ページ内の `#`・このサイトのページ(`/`)だけ。`javascript:` `data:` などは、リンクにせず文字だけ出す。外部リンクは `target="_blank" rel="noopener noreferrer"` と「新しいタブで開きます」(読み上げ用)。
- 画面上の欄(`EditableText` の `rich`)は、フォーカスの間だけ記号を見せ、外れると見た目どおりに描く(`editor/rich-dom.ts`)。選択すると `RichToolbar`(太字・リンク。`position: fixed` なし)が出る。段階 2(記号を隠したまま編集)は作っていない。
- このサイトのページへのリンクは、保存値に `page:<ID>` で持ち(`[予約](page:3)`。roadmap 7 章決定 2)、表示のとき(`resolvePageLinks`。`LpSiteView.pageLinks` = `pageLinkMap`)に URL へ直す: 公開ページは `/` か `/<URL 名>`(公開中のページだけ)、プレビュー・編集画面は `/admin/lp-preview/<ID>`。同じタブ。行き先のページが無い(消えた・未公開)ときは文字だけ。ポップオーバーは `<select>` の値に `page:<ID>` を入れ、確認の 1 行には `/` や `/<URL 名>` を出す。手で打った `/` から始まる行き先は、これまでどおり URL として使える。
- 道具・札・ポップオーバー(`rich-toolbar.tsx` の `Floating`)は、実測した大きさを、キャンバスの見えている範囲(スクロールする枠のうち、下の編集パネルに隠れていない部分)の内側に置く(`placeFloating`。タッチは下を先に、収まらなければ上、それも収まらなければ範囲の内側へ寄せる)。
- 文字数の上限は、記号を含む保存値の字数で数える。「サンプルのまま」の判定だけは、記号を除いた見える文字で見る(`sampleLeft`。装飾を付けただけでは数も黄色い目印も変わらず、文字を変えると外れる)。AI の編集は、今の内容にある記号を残し、リンクの URL を新しく作らせない(`applyProposal` の `keepKnownLinks`)。
- 記号を持たない文字列は、解釈しても 1 バイトも変わらない(公開 HTML も保存値も同じ)。`**` や `[ ]( )` がたまたま入っていた文章は、形が正しければ太字・リンクとして出る。
- 書き戻し(`serializeRich`)は、`parseRich(serializeRich(nodes))` が `nodes` と同じになる(乱数を含むテスト `rich-roundtrip.test.ts`)。装飾を外した結果、文字として書いた `**B**`・`[B](/menu)` だけが残るときは、「\」を足しても読み替えが無効の文章では「\」が見えてしまうため、最初の 1 文字を使えない行き先のリンク `[字](#)` で包む(リンクにならず、字だけが出る)。

## 見本(テンプレート)と「サンプルのまま」の数え方

- 見本は `templates/<業種>-<名前>.ts` に 1 つずつ置き、`templates/index.ts` の `LP_TEMPLATES` に足す。ID は固定(作ったページの `doc.sample.template` に残る)。
  今あるセクションとデザイン案だけで作る(足りない種類は、先にセクションを足す)。写真は持たない(写真なしで成り立つデザイン案を選ぶ)。
  見本の本文に、お店の人向けの指示文(「書き換えてください」「例文です」など)は入れない(公開ページに出てしまうため。案内は、編集画面の帯・目印・公開時の確認だけ。テストが探す)。
  人の欄は、写真なしで頭文字の丸が人ごとに変わる名前(「A さん(例)」など)にする。
  文章の数字・固有名詞は「◯」で伏せるか「例:」で始める。文字数・項目数の上限は、各セクションの `def.normalize` と同じ(テストが、正規化で 1 文字も切られないことを確かめる)
- 配色は、いまある 5 配色・2 書体・動きの中の一番近いもの(`LpTemplate.theme`)。設計の値(スタイル・店の色・余白)は `LpTemplate.design` に残してある(店の色・書体の系統・余白ができたときに置き換える)
- 見本から作ると、`doc.sample = { template, hashes }`(セクション ID と場所ごとの、作成時の文章の指紋)が付く。`core/sample.ts` の `sampleLeft(doc)` が、
  ① 指紋と同じ文章 ② 全角の「◯」が残っている文章 を数える(非表示のセクションは数えない)。見本のコードを後から直しても、作成済みのページの数え方は変わらない。
  例外は 1 つだけ: 前後の空白を除いて **ちょうど「◯」1 文字だけ** の文字は数えない(「あり」の印として使う)。「◯」を含むほかの文章は、すべて数える
  (見本から作っていない既存のページ・あとから足した項目・複製したセクションも、見本の文章を写した項目も、同じ。ページが見本から作られたかどうかは見ない)。
  指紋を取るのは、書き換えてほしい長めの文章だけ(`SAMPLE_MIN_LENGTH`。短い見出し・ラベル・英字の小見出しは数えない)
- `doc.sample` は編集画面だけが読む。公開ページの表示(`view.tsx`)には何も足さない。公開するときにサンプルが残っていれば、確認を出す(止めない)

## 複数ページ(サイト共通のナビ・フッター・ヘッダーの見た目)

- **設定**: `settings` テーブルの 1 行(key = `lp-site`)。新しいテーブル・マイグレーションは無い。型・読み込み・純関数は `core/site.ts`、読み書きは `server/site.ts`(`updateLpSite` は保存の直前に読み直して変更を重ねる)。
  ナビに出すページは `page:<ID>` で持ち、表示のとき(`resolveNav`)に URL へ直す(URL 名を変えても切れない)。`lp-site` が無い・壊れているときは既定(`normalizeLpSite`)で、1 ページのサイトの公開 HTML は変わらない。
- **ナビを決める**: `resolveNav(site, pages, currentPageId, { preview })`。公開中のページだけ(プレビューは下書きも並べて `draft` の印)。ホームが先頭、そのあとは設定の並び。公開ページが 2 つ以上で、設定が「ページどうしのリンク」のときだけ `mode = "pages"`。それ以外は `"anchors"`(これまでと同じ出力)。
- **共通設定を使う条件**(`site.shared`): **`lp-site` が保存されていて、公開しているページが 2 つ以上**(`isSharedSite(saved, pages)`。`buildSiteView` が決め、公開・プレビュー・編集画面・ヘッダーのパネル・設定画面で同じ判定を使う)。
  ナビの項目数・プレビューの未公開ページ・ナビの形(ページの中のリンクでも)では決まらない。「ページどうしのナビを出すか」(`nav.mode = "pages"` = ナビに 2 項目以上)は別の判定で、ページ一覧・「本文へ移動」・`<main>` だけがそれに付く。
  共通のフッター(ひとこと・営業時間・SNS)とヘッダーの共通設定は `shared` で効き、ページ一覧だけが「ページ間のナビ」で効く。公開 1 ページ・`lp-site` なし(保存されていない)は、これまでと 1 バイトも変わらない。
- **ヘッダーの見た目は全ページ共通**(共通設定を使うサイト = `shared` のとき。ロードマップ 7 章の決定 1・9): オン/オフ・形・色・出すとき・ボタン・電話・営業時間など `doc.header` の見た目すべて。
  持ち方は `lp-site.header`(`LpSiteHeader` = `LpHeader` からページ内のリンク `links` を除いたもの。新しいテーブルは無い)。設定する場所は `/admin/lp/site/header`(編集画面のヘッダーのパネルからも開ける。複数ページのとき、パネルでは直せない)。
  決め方(`sharedHeaderOf`): `lp-site.header` → ホームの**公開中の** `doc.header`(`server/site.ts` の `getHomeHeader`。設定画面の出発点にもなる)→ 既定。公開・プレビュー・編集画面は同じ `buildSiteView` の結果(`site.header`)を `headerFor(doc, site)` で使う。
  ページごとの「ヘッダーを出さない」は、共通設定を使うサイトでは効かない。ページ内のリンク(`links`)・配色・書体はページごとのまま(ナビがページ間のときは、ヘッダーのリンクはページどうしのリンク)。
- **自動で直す**(`server/nav.ts`): 初めて公開したページを末尾へ足す(`autoAdd`。7 件でいっぱいで足せなかったときは、公開した画面でお知らせ)/ホームを付け替える・外すとき、元のホームを新しいホームがいた位置に入れる(ナビから消えない。7 件で入らないときだけ外れて、画面でお知らせ)/削除したページの行を外す。
  **lp-site を自動の書き込みで初めて作るとき**(`createSharedSite`。lp-site が無いサイト = main で作ったサイトで、初めての公開・ホームの付け替えのとき、公開ページが 2 つ以上なら): ナビには公開中のページをすべて入れる(ホームが先頭、あとはページ一覧の順、`LP_NAV_MAX` まで。入りきらないぶんは入れず、`left` で知らせる。`initialNav`)。ホームの公開中ヘッダーも同じ書き込みで写す。共通のヘッダー・ナビ・フッターに切り替わったことは、詳しい画面(`?navShared=<ページ数>&navLeft=<数>`、ホームの付け替えは `&navBy=home`)と編集画面(`navShared`)でお知らせする。lp-site がすでにあるときは、これまでどおり(上書きしない・初めて公開したページを末尾に足すだけ)。
  **共通のヘッダーの写し**(`pinSharedHeader`): `lp-site.header` が無いまま公開が 2 ページ以上になるとき(公開のあと)と、ホームを付け替えるとき(付け替えの前)に、その時点のホームの**公開中**のヘッダーを `lp-site.header` に保存する。すでにあれば上書きしない。`lp-site` がまだ無いサイトは、どのみち `lp-site` を書くとき(初公開・ホームの付け替え)以外では作らない(公開 HTML を変えない)。
- **ヘッダー**(`ui/lp-header.tsx`): `pages` を渡すと、ページどうしのリンク(PC の横並び + メニューの面)になる。横並びにできるか(`fit`)は、ナビの数と字数で `navFit` が決める。画面の幅は CSS のコンテナクエリ(768px / 1024px)。
  メニューの面を開くと、ヘッダー以外を `inert` にして Tab を折り返す(Esc で閉じて、メニューのボタンへフォーカスを戻す)。`position: fixed` は使わない(`LpRoot` がコンテナのため)。
- **`<main>`**: ページ間のナビのときだけ、セクションを `<main class="contents">`(箱を作らない)で包み、先頭に「本文へ移動」の行き先を置く。動きの CSS・スクリプトは `> section` と `> main > section` の両方を見る。
  パララックスは、背景・カードの CSS とスクリプトが「ルートの直下のセクション」を前提にしているので、`<main>` で包まず、行き先の目印(`#lp-main`)だけを置く。
- **フッター**(`ui/lp-footer.tsx`): 店舗情報・ページ一覧・SNS のうち中身のあるものの数で、4 つの形(rich / split / simple / name)に自動で切り替わる(`footerForm`)。店舗情報が空でも、ページ一覧・SNS・ひとことがあれば出す。1 ページのサイトは、これまでの `LpFooter`(店名・住所・電話のどれかがあるときだけ)のまま。
- **横並びの目安**(`NAV_FIT_LIMITS`): ホームを含めて、幅 768px から 4 件・16 字まで、幅 1024px から 6 件・30 字まで(全角 1・半角 0.5 で数える)。それ以上はいつもメニューのボタンにまとめる。
  実際の書体(ゴシック・明朝)・5 配色・予約ボタン・電話・営業時間をすべて出し、とても長い店名で測って決めた値。6 件・30 字のときは、右側の営業時間と電話番号の文字を出さない(幅 1100px から電話番号だけ出す)。
- **ページの種類**(`templates/page-kinds.ts`): 2 つ目以降のページの入口。ホームの配色・書体・動き・ヘッダー・固定ボタンを、作る時点の 1 回だけ写す(パララックスだけは標準に直す)。先頭は `hero` の `compact`(写真・ボタンなし。AI のデザイン案の候補には出さない)。
  作り方は見本と同じ(`buildTemplateDoc`): `doc.sample = { template: "kind-<ID>", hashes }` が付き、見本から作ったページと同じ帯・目印・公開時の確認が働く(「サンプルのまま」の数え方は 1 つだけ)。
  文章は見本と同じ決まり(数字・固有名詞・料金は「◯」か「例:」。お店の人向けの指示文は入れない)。セクションの既定の文章(`def.ts`)には指示文が混じるものがあるので、種類で使う欄は、その種類の例文で置き換える。
- **管理画面**: `/admin/lp/site`(ナビ)・`/admin/lp/site/footer`(フッター)。保存は全ページに効くので、公開できる人だけ。画面を開いたときの値と比べて、変えた分だけを重ねる。

## スタイルの仕組み(段階 2A 前半・P5a)

ページごとの `LpTheme` に、省略できる `style`(minimal / natural / pop / classic / bold)・`color`(`{kind:"style"}` / `{kind:"preset",id}` / `{kind:"brand",hex}`)・`density`(tight / normal / airy)があり、書体 `font` に `"style"` が足されました。`v` は 1 のまま・DB の変更なし。

- **従来方式(`style` が無い)は、公開ページの HTML も見た目も 1 バイトも変えない**。`core/style.ts` の `resolveTheme` は、従来方式なら、これまでと同じ 7 つの色の変数 + 書体 + `color-scheme` だけを返す。セクションの表示(view.tsx)に付ける「役割の印」(下)も、従来方式では何も出さない(`LEGACY_LOOK`)。`ui/__tests__/render.test.ts` の要約が、そのまま通ることで固定している(`-u` で更新しない)。
- 正規化(`normalizeLpDoc`)は、知らない値を「省略」に落とし、お店の色は `#rrggbb`(7 文字)だけ受ける。`style` が無いのに `color`・`density` があれば捨てる(`font: "style"` はゴシック体に直す)。`color` を省略 = `{kind:"style"}`、`density` を省略 = スタイルの標準。
- **計算は `core/` の純関数**: `color.ts`(色の計算: OKLab/OKLCH・WCAG のコントラスト・`paletteFromBrand`・`finalizePalette`・`checkPalette`。参照実装 `reference/color.mjs` と同じ出力を `__tests__/style-reference.test.ts` で固定)、`style.ts`(5 つのスタイルの値・8 つの配色・密度・書体の役割・`resolveTheme`)、`palette.ts`(これまでの 5 配色と書体)。
- **出力**: `LpRoot` が、CSS 変数(`--lp-*`)と `data-lp-style`・`data-lp-density`・`data-lp-eyebrow`・`data-lp-num`・`data-lp-rule`・`data-lp-align`・`data-lp-card`・`data-lp-btnform`・`data-lp-label` を付ける。`ui/lp-style.css`(`globals.css` の最後に読む。セレクタ全体を 1 つの `:where()` で包んで詳細度 0。あとに書いたほうが勝つ。`fonts.test.ts` が全セレクタを確かめる。ヘッダー・固定ボタンの個別の CSS が変える値(太さ・角)は `:where()` に置いてある)が、その値で見た目を決める。コンテナクエリ(48rem = `@3xl`)で PC の値に切り替える。
- **セクションの表示は、色・余白・角を持たない**: `view.tsx` は、要素に役割の印を付けるだけ(`ui/section-kit.tsx` の `LpLook`: `k.at("sec" | "card" | "flush" | "shape" | "img" | "btn" | "chip" | "row" | "gap" | "stack" | "head")` = `data-lp-k`、`k.cls("lp-eyebrow" | "lp-lead" | "lp-body" | "lp-num" | "lp-latin" | "lp-h3" | "lp-strong" | "lp-stat" | "lp-nonum" | "lp-aligned")` = クラス)。従来方式の `className` は触らない。セクションの props・`def.ts` に色・余白の項目は無い。
- **文字の役割**: `lp-h3` = 項目の見出し(カード・ステップ・人の名前・カテゴリ名。`--lp-fs-h3` + 見出しの書体・太さ)、`lp-strong` = 行の名前・問い・お知らせの題(太さだけ `--lp-fw-strong`)、`lp-stat` = 「数字で見る」の数字の枠(大きさは `min(--lp-fs-num, --lp-stat-fit)`。`--lp-stat-fit` は個数と幅から決まる「列に収まる大きさ」で、はみ出し止めの上限)、`lp-latin` = 数字・価格(英字の書体。料金の価格を含む)、`lp-aligned` = 注・空の案内(見出しを左寄せにするスタイルでは左寄せ)、`lp-nonum` = メインビジュアルの英字ラベル(和の章の番号を付けない)。新しい項目の見出し・数字を足すときは、`text-[…]` で大きさを決めず、この役割を付ける(`ui/__tests__/style-render.test.ts` と `tests/browser/style-fixes.spec.ts` が、計算後の大きさを 5 スタイルで確かめる)。
- **蛍光マーカー(`--lp-hl`)**: 地に使う所(番号の丸・見出しのマーカー)の上の文字は `--lp-fg`。`checkPalette` が 4.5:1 を見張り、`style-render.test.ts` が `lp-style.css` の中の使い所を洗い出す(足したら止まる)。
- **和の章の番号(其の一…)**: CSS のカウンター。ルート(`LpRoot`)は `@container` = style containment で、ルート自身の `counter-reset` は効かない(全部「其の一」になる)ので、ルートの `::before` で 0 にする。数えるのは英字ラベル(`lp-eyebrow`)があるセクションだけ(メインビジュアル `lp-nonum`・編集画面の非表示のセクション `data-lp-hidden` は数えない。公開ページには出ないため)。
- **書体**: `font: "style"` は、役割(明朝・ゴシック・丸ゴシック・英字)に合う端末標準の並び(`LP_FONT_ROLE_STACKS`)が基本で、Web フォントを読み込む役割は先頭に Web フォント名を足す(`fontStack(role, web)`)。`font` が `sans` / `serif` の新方式・従来方式は、端末標準のまま(下の Web フォントは何も読み込まない)。
- **Web フォント(P5b。`core/fonts.ts`)**: 仕様 5 章の 8 種(Shippori Mincho・Zen Old Mincho・Noto Sans JP・Zen Kaku Gothic New・Zen Maru Gothic・Cormorant Garamond・Jost・Oswald)を、**自分のサイトから配る**(訪問者のブラウザーは Google などへ通信しない)。
  - 読み込むのは、`style` があり `font: "style"` のページだけ。`LpRoot` が `<link rel="stylesheet" href="/site-assets/fonts/v1-<style>.css" precedence="lp-fonts">` を 1 本置く(`<head>` へ移り、同じ CSS は 1 回だけ。スタイルごとに CSS が別なので、ほかのスタイルのフォントの宣言・ファイルは、そのページに来ない)。従来方式・`sans`/`serif` のページには `<link>` も `data-lp-webfont` も出ず、HTML は変わらない。
  - 何を読むかは `LP_WEB_PLAN`(スタイル → 見出し・本文・英字のフォントと太さ)。見出し(日本語)と英字を読み、**本文は端末標準を基本にする**(日本語のフォントは 1 本の CSS が約 25〜30KB(gzip)で、見出し + 本文を両方読むと表示をふさぐ CSS が 50KB を超えるため)。**本文まで読むのは 2 系統だけ**で、その系統に限り CSS の上限を 60KB(gzip)にゆるめる(`LP_WEB_CSS_MAX_KB_WITH_BODY`):
    - 力強い・カタログ: 見出し(900)と本文(400/700)が同じ Noto Sans JP の可変フォント 1 つ(約 30KB)。
    - 親しみ・ポップ: 見出し 700 + 本文 500 の Zen Maru Gothic(Windows・Android には日本語の丸ゴシックが無く、本文だけ普通のゴシックになるため)。**字は絞らず、配られているスライスを全部読む**(人名などのまれな漢字だけ別の書体になるのを避ける)。CSS は約 57KB(gzip)。本文中の太字は、読み込み済みの 700 で出す。`--lp-font-body` は Web フォントを読むとき `"Zen Maru Gothic"` が先頭。
  - **太字の合成**: `font-synthesis-weight: none` は、Web フォントで描く役割(見出し・項目の見出し・ボタン・ヘッダーと固定ボタン・英字ラベル・番号・価格)だけにかける。端末の書体で描く本文(`strong`・`lp-strong`・行の名前)には付けない(端末の書体に太字が無いとき、ブラウザーが太字を作る。付けると本文中の太字が太字に見えなくなる)。`tests/browser/style-fonts.spec.ts` が、5 スタイルで計算後の太さ・合成・描いた書体を確かめる。見出しの太字(ボタンなどの `--lp-fw-strong`)は、読んだ 1 本の太さで出す。
  - ファイルは `public/site-assets/fonts/`(`/site-assets/` はログイン不要・独自ドメインでも出る)。Google Fonts が配っている woff2 を**加工せずに**置き、CSS は Google の返した `@font-face`(`unicode-range` で日本語を 120 本ほどに分割)の `url()` だけを自分のパスにしたもの。**取り込みは `npm run fonts:build`(`scripts/fonts/build.mts`。ネットワークが要る。ビルド・CI・デプロイでは動かさない)**。フォントを足す・太さを変えるときは、`fonts.ts` の `LP_WEB_PLAN` を直して、これを動かす。
  - **取得元とハッシュ(`scripts/fonts/manifest.json`)**: フォントごとの Google Fonts の CSS の URL・取得日、ファイルごとの取得元 URL(fonts.gstatic.com)・sha256・大きさ、スタイルごとの CSS・ライセンス全文の sha256 を、`fonts:build` が書く。`src/lp/core/__tests__/fonts-manifest.test.ts` が、置いたファイルと一覧を照らし合わせ、1 本でも増減・変更があれば落ちる。
  - **版を上げる決まり**: ファイルと CSS は 1 年の immutable キャッシュで配る(名前に版 `LP_WEB_FONT_VERSION` が入る)。**main に入ったあとは、フォントを足す・変える・取り込み直すたびに、`LP_WEB_FONT_VERSION`(いまは `v1`)を上げてから `fonts:build` を動かす**(新しい版のフォルダー・CSS ができる。古い版のフォルダーは、新しい版を配ってから消す)。同じ版のまま中身が変わるときは、`fonts:build` が書かずに止まる(上書きの禁止)。**まだ main に入っていない版を直すときだけ** `npm run fonts:build -- --force` で上書きする。
  - ライセンス(SIL OFL 1.1): 各フォントの `OFL.txt`(著作権表示 + 全文)を並べた `/site-assets/fonts/LICENSE.txt`(`LP_FONT_LICENSE_PATH`)を配る。編集画面の「書体」の欄からリンクする。公開ページのフッターには出さない。
  - `next/font/google` にしなかった理由: CSS が「その部品を描いたか」ではなく「そのルートから辿れるか」で付くため、5 スタイル分(約 360KB gzip)が全ページ(従来方式を含む)に載り、従来方式の HTML の `<head>` も変わる。
  - 文字が消えない: `font-display: swap`(届くまで端末の書体で出す)。日本語は全角・行の高さは数値(`line-height: 1.9` など)なので、入れ替わっても行の位置はほとんど変わらない。`tests/browser/style-fonts.spec.ts` は、フォントの応答を止めて端末の書体で描かれたことを確かめてから測り始め、応答を流して入れ替わったあとのずれ(CLS)を測る(測り始める前に入れ替わっていたら失敗。しきい値 0.005、実測 0.0004〜0.0012)。
  - **数字・番号(Cormorant Garamond を使うナチュラル・和)**: 時刻・電話・日付・営業時間の数字は、英字の書体ではなく本文の書体 + 桁をそろえる数字(`lp-time`。5 スタイルとも)。英字ラベル(15px)・番号・流れの丸(ナチュラル 32px)と四角(和 34px)の中の数字(16px)は、`[data-lp-webfont]` のときだけ大きくする(端末の書体のページは変わらない)。価格・番号・大きな数字・英字ラベルは並び数字(`lining-nums`。配られているファイルに `lnum` があり効く)。

- **従来方式のリンクの文字色**: 太字・リンク(`lp-rich.css`)は `--lp-accent-text` を使う(無ければ `--lp-accent`)。従来の配色のうち、強調色が地・面に 4.5:1 に足りないのはローズだけで、リンクがあるページ(`docHasRichLink`)に限り、`LpRoot` が `--lp-accent-text` を足す(リンクの無いページの HTML は変わらない)。
- **新しい空のページの既定**(`NEW_PAGE_LP_THEME`): スタイル「ナチュラル」・色「スタイルの色」・書体「スタイルの書体」。見本(`templates/`)の 4 つは、従来の値のまま(`doc.theme.style` なし)。ページの種類(`page-kinds.ts`)は、ホームのスタイル・色・密度・書体を写す。
- **編集画面**: ページ全体の「スタイル・色・余白の密度・書体」は `editor/style-panel.tsx`(従来方式の配色・書体も、スタイルを選んでいないときだけここ)。1 つだけ選ぶ組は、ラジオグループ(`editor/radio-group.tsx`。`role="radiogroup"` / `radio`、矢印キー・Home・End で動かして選ぶ。Tab で入るのは選んでいる 1 つ)。`core/edit.ts` の `setStyle`(`null` = これまでの見た目へ戻す)・`setColor`・`setDensity`。お店の色は `apply` の key で続けた操作を「元に戻す」1 回にまとめる。
- AI の編集(`core/ai.ts`)は、セクションの内容だけを変える。`theme` は触らないので、新しい 3 項目は消えも書き換えもされない。
- まだ作っていない(段階 P6〜P8): スカスカ防止の規則(短いセクションの余白・帯の色・メインビジュアルの高さ・自動の列数。P6)、業種のセクション(P7)、12 の見本(P8)、従来のページの自動移行。
