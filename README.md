# Rota Hair 管理システム

ワンオペ美容室のバックオフィス業務を「入力は1回、あとは自動」で回すための Web アプリです。

- PC は業務カテゴリ別の左サイドバー（幅はドラッグで調整）、スマホはヘッダーの ☰ から同じメニューを開きます
- `⌘K` / `Ctrl+K`（またはヘッダーの検索）で顧客・今後の予約・画面・操作をまとめて検索
- ヘッダーの通知ベルに、送信待ちの連絡・会計待ち・未締めの日報をまとめて表示
- ライト / ダーク / 端末に合わせる、をサイドバー下部で切替

## できること

| 画面 | 内容 | 自動化されること |
|---|---|---|
| ホーム（ダッシュボード） | 本日の予約タイムライン・KPI・次のお客様・やることリスト | 空き時間の表示、現在時刻ライン、前回カルテの表示、対応が必要な連絡・未締め日報の集約 |
| 予約 | 日/週表示、登録・変更、来店→会計の状態管理 | メニュー選択で所要時間・終了時刻・料金（セット割反映）を自動計算。放置時間中の並行施術は同時2名まで自動で許可し、超える場合は確認のうえ登録（上限は設定で変更可） |
| 顧客 | 顧客情報、来店履歴、カルテ（施術・薬剤・メモ） | 来店回数・平均単価・最終来店日の自動集計 |
| 連絡 | 前日リマインド・来店お礼・再来店フォロー・誕生月の送信キュー | 送る相手と文面を自動作成 → SMS / メール / コピーでワンタップ送信 |
| 会計待ち | 施術中・未会計の予約一覧 | — |
| プロモーション | セット価格（mix & match: 各枠から1つずつ選ぶと成立。枠内は複数メニュー可）、期間・有効/停止 | 会計時に条件を満たすと自動で割引行を追加（お客様ごとに外せる）、利用回数・割引額の集計 |
| 売上 | 日報・月次・CSV 出力 | 会計から売上を自動記録、支払方法別・新規/再来集計、毎朝の日報自動締め |
| 設定 | 店舗情報・営業時間・定休日・メニュー・文面テンプレート | — |

## 技術構成

- Next.js 16 (App Router) + TypeScript + Tailwind CSS v4
- DB: [Turso](https://turso.tech)（libSQL / SQLite 互換）+ Drizzle ORM。ローカルは `local.db` ファイル
- 定期処理: Vercel Cron（毎朝 7:00 JST に `/api/cron/daily`）。画面を開いたときにも送信キューを更新するので、Cron 未設定でも動きます
- 認証: オーナー1名用のパスワード + 署名付き Cookie

## ローカルで動かす

```bash
npm install
cp .env.example .env.local   # ADMIN_PASSWORD と SESSION_SECRET を設定
npm run db:migrate           # テーブル作成（local.db）
npm run db:seed              # 初期メニュー
npm run db:seed-demo         # （任意）デモ用の顧客・予約
npm run dev                  # http://localhost:3000
```

## 本番公開（Vercel + Turso）

### 1. 用意するもの

| 項目 | 内容 |
|---|---|
| Vercel | 既存アカウントを利用。店舗の業務利用なので **Pro プラン**を推奨（Hobby は個人・非商用向け） |
| Turso | turso.tech に GitHub でサインアップし、DB を **Tokyo リージョン**で作成（例: `rota`） |
| 環境変数 | 下表の 5 つ（+ 任意 2 つ） |

| 変数 | 入れる値 | 取得方法 |
|---|---|---|
| `TURSO_DATABASE_URL` | `libsql://rota-xxxx.turso.io` | Turso の DB 画面 → Connect |
| `TURSO_AUTH_TOKEN` | 長いトークン文字列 | Turso の DB 画面 → Connect → Create Token |
| `ADMIN_PASSWORD` | ログインパスワード（12 文字以上・使い回し禁止） | 自分で決める |
| `SESSION_SECRET` | 32 文字以上のランダム文字列 | パスワード生成ツール / `openssl rand -base64 32` |
| `CRON_SECRET` | 32 文字以上のランダム文字列（上とは別の値） | 同上 |
| `RESEND_API_KEY`（任意） | Resend の API キー | メール自動送信を使う場合。送信ドメインの DNS 認証が必要 |
| `MAIL_FROM`（任意） | 例: `Rota Hair <info@example.jp>` | 同上 |

> パスワードやトークンはチャットや Git に書かず、Vercel の
> **Project → Settings → Environment Variables（Production）** に直接入力してください。

### 2. 公開手順

1. Vercel で **Add New → Project** から GitHub リポジトリをインポート（main ブランチ）
2. 上記の環境変数を **Production** に入力して **Deploy**
   - ビルド時に `vercel-build` が DB のテーブル作成（マイグレーション）と初期メニューの投入を自動で行います
   - プレビュー環境（PR ごとのデプロイ）では本番 DB を変更しません
3. 発行された URL にログインし、**設定**から店舗情報・営業時間・定休日・メニューを入力
4. Vercel の **Settings → Cron Jobs** に `/api/cron/daily`（毎朝 7:00 JST）が登録されていることを確認
5. スマホのブラウザで「ホーム画面に追加」するとアプリのように起動できます

サーバーは東京リージョン（`hnd1`）で動作します（`vercel.json`）。
ログインは 5 回連続で失敗すると 15 分間ロックされます。

### 3. 運用メモ

- 顧客の個人情報（氏名・電話・誕生日・カルテ）を扱います。来店時に「予約確認・ご案内の連絡に使用します」等の
  利用目的を伝え、店頭などに掲示してください（個人情報保護法）。
- 月に 1 回「月次 → CSV」で売上データを保存しておくと安心です。
- スキーマを変更したら `npm run db:generate` でマイグレーションを作成してコミットします（次回デプロイ時に自動適用）。

## 開発コマンド

```bash
npm run lint
npm run typecheck
npm test          # 集計・重複判定・フォロー抽出などのロジックのテスト
```

## ディレクトリ

```
src/app/(app)/        画面（ダッシュボード・予約・顧客・会計・連絡・売上・設定）
src/app/api/          cron・CSV 出力
src/components/       共通 UI（DayTimeline など）
src/db/               スキーマ・接続・マイグレーション/シード
src/lib/domain/       純粋ロジック（時刻・空き枠・集計・フォロー抽出・テンプレート）
src/lib/data/         DB アクセス
src/lib/notify/       送信チャネル（SMS リンク / メール。LINE は今後追加）
```

## 今後の拡張（Phase 2）

- LINE Messaging API による自動送信（`src/lib/notify` にチャネル追加）
- Google カレンダーとの同期
- お客様自身が予約できる Web 予約ページ
- カルテへの写真添付（Vercel Blob）
- 物販（商品マスタ）を含むプロモーション
