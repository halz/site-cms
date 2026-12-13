# site-cms

お店のサイト（LP）を作って、独自ドメインで公開するための管理画面です。
お店ごとに Vercel のプロジェクト 1 つ・Turso の DB 1 つ・独自ドメインでデプロイします（`docs/cms-deploy.md`）。

Rota Hair（美容室のバックオフィス）の `feature/next-idea` ブランチから、履歴ごと切り出しました。

## できること

| 画面 | 内容 |
|---|---|
| LP 作成 | ページを作る・編集・AI で文章を整える・プレビュー・公開・履歴から戻す |
| 口コミ・集客 | Google の口コミ・返信（AI の下書き）・実績、Instagram の状況 |
| SNS予約投稿 | Instagram・Facebookページ・Xの下書き、承認、予約。[設定手順](docs/social-publishing.md) |
| 店舗情報 | 店舗名・電話・住所・営業時間・定休日・ファビコン、サイトの設定（業種・予約ボタンの行き先） |
| Instagram 連携・Google 連携 | アカウント名・地図・投稿と口コミの取り込み |
| AI 連携（オーナーだけ） | AI の接続先と API キー、LP の AI 編集のオン・オフと月の上限 |
| API（オーナーだけ） | サロン時代から残している API のオン・オフ（既定はすべてオフ） |
| 権限（オーナーだけ） | スタッフに LP の編集・公開を許可するか |
| 監査ログ（オーナーだけ） | 操作の記録 |

URL: `/` はホームに指定した公開 LP、`/<URL 名>` はその LP、`/admin` は管理画面（ログインが必要）。

## API のオン・オフ

サロン時代の API は残してあり、設定 → API（オーナーだけ）で 1 つずつオンにできます。オフの API は 404 を返します。

| 切り替え | パス |
|---|---|
| LINE ログイン | `/api/auth/line/*` |
| 予約の写真 | `/api/book/*` |
| チェックイン | `/api/checkin/*` |
| CSV 出力 | `/api/export/{cash,customers,daily,inventory,sales}` |
| 仕入伝票の写真 | `/api/purchases/*` |
| SMS の配信結果 | `/api/sms/*` |

Instagram・Google の接続（`/api/social`）、毎朝の定期処理（`/api/cron/daily`）、ファビコン、バージョン、監査ログの CSV はいつも使えます。
一覧は `src/lib/domain/api-switches.ts`、ルートでの確認は `src/lib/api-guard.ts`。
「予約の写真」「仕入伝票の写真」だけが、環境変数 `BLOB_READ_WRITE_TOKEN`（Vercel Blob）を読みます。オンにしないなら設定は要りません（`.env.example` の末尾）。

## 技術構成

- Next.js 16 (App Router) + TypeScript + Tailwind CSS v4
- DB: [Turso](https://turso.tech)（libSQL / SQLite 互換）+ Drizzle ORM。ローカルは `local.db` ファイル
- 定期処理: Vercel Cron（毎朝 7:00 JST に `/api/cron/daily`。Instagram・Google の取り込み）
- 認証: オーナー（`GOD_PASSWORD`）とスタッフ（`ADMIN_PASSWORD`）のパスワード + 署名付き Cookie
- DB のテーブルとマイグレーションは、サロン時代のものもそのまま残しています（既存のお店の DB とずらさないため）

## ローカルで動かす

```bash
npm install
cp .env.example .env.local   # ADMIN_PASSWORD・GOD_PASSWORD・SESSION_SECRET を設定
npm run db:migrate           # テーブル作成（local.db）
npm run dev                  # http://localhost:3000/admin
```

## 開発コマンド

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:browser  # 実ブラウザ(Chromium)での自動テスト。先に npm run build。初回だけ npx playwright install chromium
npm run new-site  # 新しいお店を Vercel に立ち上げる（docs/cms-deploy.md）
```

`main` は全店の本番です（push すると全店の Vercel が再デプロイされます）。変更はブランチ + PR で入れます。
PR と `main` への push のたびに、GitHub Actions（`.github/workflows/ci.yml`）が上の `typecheck`・`lint`・`test`・`build` と、別のジョブで `test:browser` を流します。
`test:browser` は、使い捨ての DB（OS の一時フォルダー。終わると消えます）と本番と同じ起動（`next start`、3170 番。`BROWSER_TEST_PORT` で変更）を立てて、本物の Chromium で操作を確かめます（外へは通信しません）。CI が通ってからマージしてください。
CI では、`test:browser` を 5 つに分けて同時に流します（`tests/browser/shards.json`。どのファイルをどの分割に入れるか。新しい `*.spec.ts` を足したら、どれかに足してください。下のフォルダーの spec は `sub/a.spec.ts` のように、`tests/browser` からの相対パスで書きます。足し忘れ・二重登録・存在しないファイル・空の分割・空白などを含むファイル名・分割の数の食い違いがあると、CI が失敗します。検査は `scripts/browser-test/shard-files.mjs`、そのテストは `npm test` の `scripts/browser-test/__tests__/`）。時間は、テスト本体（`test:browser` の部分だけ）と、ジョブ全体（準備を含む）を分けて見ます。テスト本体は、5 つの分割の合計が約 25〜26 分で、分割ごとは約 4〜6 分です（直近の CI の実測）。1 本で流すとこの合計がそのままかかります。分けると、分割のジョブ全体は約 6〜8 分で、テスト本体のほかに、準備（`node_modules` とブラウザーの復元・ビルド）が約 1.5〜2 分かかります（キャッシュが無いときは `npm ci` とブラウザーのダウンロードが加わって約 2.5 分）。手元は分けず、`npm run test:browser` で全部、`npm run test:browser -- tests/browser/density.spec.ts` で 1 ファイルだけ流れます。
