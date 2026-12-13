# SNS予約投稿（Instagram・Facebook・X）

管理画面の「口コミ・集客 → SNS予約投稿」で使います。既存のInstagramギャラリー・Google取り込みとは独立しています。アカウント管理はオーナー専用、下書き・承認・取消はLP公開権限が必要です。

1. オーナーが **投稿アカウント** から接続。Facebookは公開権限のあるページのみ対象です。
2. 投稿先を1件選び、本文（手書きまたは既存LP AIを使った下書き）を確認して保存。
3. 表示された内容と投稿先を確認し、日本時間の日時を指定して承認。下書きの保存では外部に投稿されません。
4. 予約実行後、状態と投稿IDを確認。要確認の場合は各SNSで公開されていないことを確認してから、新しい下書きを作成します。既存投稿は削除しません。

| 投稿先 | 初版で対応 |
| --- | --- |
| Instagramプロアカウント | 本文と公開HTTPSのJPEG画像1枚。Reels・カルーセル・Storiesは対象外 |
| Facebookページ | テキスト、または公開HTTPSの画像1枚。個人プロフィールは対象外 |
| X | テキスト（リンクは本文）。画像添付は対象外。日本語・URLはX独自の文字数制限も適用 |

## デプロイ前の設定

- 店舗ごとの既存Tursoを利用します。新規DBは不要です。従来通り `TURSO_DATABASE_URL`、`TURSO_AUTH_TOKEN`、既存の `vercel-build` による Drizzle マイグレーションを利用します。[基本デプロイ手順](cms-deploy.md)
- `.env.example` 末尾のSNS投稿用環境変数を設定します。 `SOCIAL_ENCRYPTION_KEY` は `openssl rand -hex 32` で生成し、環境別に保管します。キー変更は既存の暗号化トークンを無効にするため、先に接続の解除と予約の整理が必要です。クライアントシークレット・トークンをGitHubに入れないでください。
- `SOCIAL_PUBLISH_ORIGIN` に実際の管理画面のHTTPSオリジン（末尾スラッシュなし）を設定します。各プロバイダーのポータルに、管理画面に表示される戻り先（`/api/social-publishing/{instagram,facebook,x}/callback`）を正確に登録します。
- **Instagram**: [Instagram Login](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login) の `instagram_business_basic` と `instagram_business_content_publish`。直接ログイン用のアプリID/シークレットを設定します。統合ログインを構成済みなら `INSTAGRAM_CONFIG_ID` と対応アプリ資格情報を使えます。その場合は `instagram_basic` と `instagram_content_publish` を構成で許可してください。
- **Facebook**: [Pages API](https://developers.facebook.com/docs/pages-api/) に対応するMetaアプリと `pages_show_list`、`pages_read_engagement`、`pages_manage_posts`。Facebook Login for Businessを使う場合、ユーザーアクセストークン用の構成IDを設定します。Metaで外部の顧客アカウントを扱う場合は、アプリ審査・必要なアクセスレベルを確認します。
- **X**: [OAuth 2.0](https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code) を有効にしたWeb App。クライアントID/シークレットおよびユーザー権限 `tweet.read tweet.write users.read offline.access` が必要です。Xの契約・残高で投稿APIを利用できることを確認してください。

## 予約処理の有効化

1. テストアカウントでOAuthと権限を確認。テスト用画像は公開HTTPSで、画像サーバーがMetaからの取得を許可するものを使用します。
2. `CRON_SECRET` を設定。初期状態の自動送信はオフ。公開先を確認してから `SOCIAL_PUBLISH_ENABLED=1` を設定します。Vercel Previewでは投稿処理は有効になりません。
3. **Vercel Pro**: `vercel.json` の既存 `crons` を残し、`{"path":"/api/cron/publish","schedule":"* * * * *"}` を追加します。**Hobby**: 日次制限のため分単位のCronを追加せず、認証ヘッダーを送れる外部スケジューラで `GET /api/cron/publish` を呼びます。ヘッダーは `Authorization: Bearer <CRON_SECRET>`。秘密をURLに含めないでください。[Vercel Cronの制限](https://vercel.com/docs/cron-jobs/usage-and-pricing)
4. 1回に最大3件、同一アカウントでは同時に1件処理します。予定は最短の送信可能時刻であり、外部の制限や順番待ちで遅れる場合があります。送信中のまま15分経過した予約は次の実行で「要確認」になります。二重投稿防止のため自動再送しません。接続解除は未投稿の予約と下書きを取り消します。

`feat/social-publishing` は自動デプロイを無効にしてあります。既存の本番ブランチ設定と日次Cronはこの変更では切り替えません。
