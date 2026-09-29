# Reta Hairsalon 管理システム

ワンオペ美容室のバックオフィス業務を「入力は1回、あとは自動」で回すための Web アプリです。スマホでは下部タブ、PC では業務カテゴリ別の左メニューで操作します。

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

## 本番デプロイ（Vercel + Turso）

1. Turso で DB を作成
   ```bash
   turso db create reta
   turso db show reta --url        # → TURSO_DATABASE_URL
   turso db tokens create reta     # → TURSO_AUTH_TOKEN
   ```
2. マイグレーションと初期メニューを本番 DB に適用
   ```bash
   TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... npm run db:migrate
   TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... npm run db:seed
   ```
3. Vercel にリポジトリをインポートし、環境変数を設定
   `ADMIN_PASSWORD` / `SESSION_SECRET` / `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` / `CRON_SECRET`（任意で `RESEND_API_KEY` / `MAIL_FROM`）
4. `vercel.json` の Cron が毎朝自動実行されます（`CRON_SECRET` を設定すると Vercel が認証ヘッダーを付与）

スキーマを変更したら `npm run db:generate` でマイグレーションを作成し、`npm run db:migrate` で適用します。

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
