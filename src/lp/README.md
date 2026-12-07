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

## 見本(テンプレート)と「サンプルのまま」の数え方

- 見本は `templates/<業種>-<名前>.ts` に 1 つずつ置き、`templates/index.ts` の `LP_TEMPLATES` に足す。ID は固定(作ったページの `doc.sample.template` に残る)。
  今あるセクションとデザイン案だけで作る(足りない種類は、先にセクションを足す)。写真は持たない(写真なしで成り立つデザイン案を選ぶ)。
  文章の数字・固有名詞は「◯」で伏せるか「例:」で始める。文字数・項目数の上限は、各セクションの `def.normalize` と同じ(テストが、正規化で 1 文字も切られないことを確かめる)
- 配色は、いまある 5 配色・2 書体・動きの中の一番近いもの(`LpTemplate.theme`)。設計の値(スタイル・店の色・余白)は `LpTemplate.design` に残してある(店の色・書体の系統・余白ができたときに置き換える)
- 見本から作ると、`doc.sample = { template, hashes }`(セクション ID と場所ごとの、作成時の文章の指紋)が付く。`core/sample.ts` の `sampleLeft(doc)` が、
  ① 指紋と同じ文章 ② 全角の「◯」が残っている文章 を数える(非表示のセクションは数えない)。見本のコードを後から直しても、作成済みのページの数え方は変わらない。
  指紋を取るのは、書き換えてほしい長めの文章だけ(`SAMPLE_MIN_LENGTH`。短い見出し・ラベル・英字の小見出しは数えない)
- `doc.sample` は編集画面だけが読む。公開ページの表示(`view.tsx`)には何も足さない。公開するときにサンプルが残っていれば、確認を出す(止めない)
