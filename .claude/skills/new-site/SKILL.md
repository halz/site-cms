---
name: new-site
description: 新しいお店(CMS モードまたはサロン版)を Vercel に立ち上げる。Turso の DB 作成 → Vercel のプロジェクト・環境変数・カスタムドメイン → デプロイ → 確認を、scripts/new-site(npm run new-site)で行う。「新しいお店を立ち上げて」「新しくデプロイしたい」「CMS を別のお店に出したい」と頼まれたときに使う。
---

# 新しいお店を立ち上げる

中身は `scripts/new-site/`(`npm run new-site`)が行う。Claude は質問・ログイン・ネットワークの準備をして、スクリプトを引数つきで動かす。
人が自分の PC で動かすなら `npm run new-site` だけでよい(質問に答えると最後まで進む)。手作業の手順は `docs/cms-deploy.md`。

## 守ること

- **既存のお店(本番のプロジェクト・DB)には触れない。** 作るのは新しい名前のものだけ。スクリプトは、同じ名前の Vercel プロジェクトがあれば DB を作る前に止まる
- **秘密の値をチャット・ログ・Git に出さない。** トークンをチャットに貼ってもらわない。パスワードは `--secrets-out` のファイルに書かせ、Claude は中身を読まずにファイルとして渡す(SendUserFile)
- Vercel のログイン保護などのセキュリティ設定は変えない
- 実行の前に、作るもの(プロジェクト名・DB 名・ドメイン・ブランチ)をオーナーに確かめる。実際に作るのは、オーナーがそのお店での立ち上げを頼んだときだけ

## 手順

### 1. 聞くこと(AskUserQuestion。わかっているものは聞かない)

1. お店の名前と、プロジェクト名(英小文字・数字・ハイフン。`https://<名前>.vercel.app` になる)
2. モード: CMS モード(ホームページの作成と公開だけ)/ サロン版
3. ブランチ: 既定は main。CMS モードと /admin がまだ main に入っていないうちは `feature/next-idea`(`git log origin/main --oneline -- src/lib/app-mode.ts` が空なら main にはまだ無い)
4. カスタムドメインの有無。あれば値(例: `example.jp, www.example.jp`)。無ければ Vercel の URL で続ける

### 2. ネットワーク(クラウドのセッションだけ)

`api.turso.tech`・`api.vercel.com`・`vercel.com` に出られないときは、get_environment で確かめてから update_environment で許可を足す(オーナーの承認が出る。理由を 1 文で伝える)。

### 3. ログイン(足りなければ聞く)

- **Vercel**:
  1. `npx -y vercel@66.5.0 api /v2/user --raw` が通ればログイン済み
  2. 通らなければ、`npx -y vercel@66.5.0 login` を Bash の run_in_background で動かす。出力に出る URL とコードを、オーナーに伝える(「この URL を開いて、コードを確かめて承認してください」)。承認されると、コマンドが終わる
  3. ブラウザのログインが使えないときだけ、request_credential(ホスト `api.vercel.com`、Bearer)でトークンをもらう。作り方は vercel.com → Account Settings → Tokens。このときは `VERCEL_TOKEN=from-proxy` を付けて動かす。値はプロキシが送るときに入れる
- **Turso**:
  - 手元の PC(人が自分で動かすとき): `turso auth login`(ブラウザ)。スクリプトが聞く
  - クラウドのセッション: Turso のブラウザログインはクラウドに戻れない。request_credential(ホスト `api.turso.tech`、Bearer)で API トークンをもらう。作り方は turso.tech → Settings → API Tokens → Create。このときは `TURSO_API_TOKEN=from-proxy` を付けて動かす

### 4. 実行

聞いた内容で動かす(カスタムドメインがあれば `--no-domain` の代わりに `--domain "example.jp,www.example.jp"`):

```bash
TURSO_API_TOKEN=from-proxy npm run -s new-site -- --yes \
  --name "お店の名前" --project shop-example --mode cms --branch feature/next-idea \
  --no-domain --secrets-out <スクラッチパッド>/shop-example-passwords.txt
```

- Vercel のチームが複数あるときは `--vercel-team <slug>`、Turso の組織が複数あるときは `--turso-org <slug>` を付ける(止まって、候補を表示する)
- 同じ名前の DB があると止まる。オーナーに聞いて、別の名前(`--db`)か、その DB を使う(`--reuse-db`)
- デプロイは数分かかる。run_in_background で動かし、終わったら出力を読む

### 5. 伝えること

- 管理画面 `https://<…>.vercel.app/admin` とサイトのトップ、独自ドメイン(DNS 待ちなら、入れるレコード: スクリプトの出力の「DNS に次を入れてください」)
- パスワードのファイルを SendUserFile で渡し、「安全な場所に移して消してください」と伝える
- 本番ブランチを自動で変えられなかったと出たら、その画面の場所(Settings → Environments → Production → Branch Tracking)
- 次にすること: `docs/cms-deploy.md` の「4. 最初のログインと設定」
