// 新しいお店を Vercel に立ち上げる: npm run new-site(質問に答えると、Turso の DB → Vercel のプロジェクト・環境変数・ドメイン → デプロイまで進む)
// 引数でも渡せる(Claude などが動かすとき): npm run new-site -- --yes --name "お店" --project shop-example --mode cms --branch main --no-domain --secrets-out ./secrets.txt
// くわしくは docs/cms-deploy.md
import { parseArgs } from "node:util";
import { runNewSite, type Options } from "./flow";
import { TerminalIo } from "./io";

const HELP = `使い方: npm run new-site [-- 引数]

引数(省略した項目は質問します。--yes のときは既定値で進め、既定値の無い項目は引数が必要です)
  --name <名前>           お店の名前(表示用)
  --project <名前>        Vercel のプロジェクト名(英小文字・数字・ハイフン。URL の一部になる)
  --mode cms|salon        CMS モード / サロン版
  --branch <ブランチ>     デプロイするブランチ(既定: main)
  --repo <owner/repo>     GitHub のリポジトリ(既定: git の origin)
  --vercel-team <slug>    Vercel のチーム(slug か ID。個人なら personal)
  --turso-org <slug>      Turso の組織
  --turso-group <名前>    Turso のグループ(無ければ東京に default を作る)
  --db <名前>             Turso の DB の名前(既定: プロジェクト名)
  --reuse-db              同じ名前の DB があれば、それを使う
  --domain <ドメイン>     カスタムドメイン(カンマ区切りで複数)
  --no-domain             カスタムドメインを使わない(Vercel の URL で続ける)
  --secrets-out <ファイル> 自動で作ったパスワードを、画面に出さずにこのファイルへ書く(権限 600)
  --dry-run               DB を作ったところで止め、残りの内容を表示する
  --yes                   質問せずに進める(Claude・CI 向け)

ログイン: Turso は turso auth login(または環境変数 TURSO_API_TOKEN)、Vercel は npx vercel login(または VERCEL_TOKEN)。
足りなければ、ログインするかを質問します。`;

const { values } = parseArgs({
  options: {
    name: { type: "string" },
    project: { type: "string" },
    mode: { type: "string" },
    branch: { type: "string" },
    repo: { type: "string" },
    "vercel-team": { type: "string" },
    "turso-org": { type: "string" },
    "turso-group": { type: "string" },
    db: { type: "string" },
    "reuse-db": { type: "boolean" },
    domain: { type: "string" },
    "no-domain": { type: "boolean" },
    "secrets-out": { type: "string" },
    "dry-run": { type: "boolean" },
    yes: { type: "boolean", short: "y" },
    help: { type: "boolean", short: "h" },
  },
  strict: true,
});

if (values.help) {
  console.log(HELP);
  process.exit(0);
}
if (values.mode && values.mode !== "cms" && values.mode !== "salon") {
  console.error("--mode は cms か salon です");
  process.exit(2);
}

const opts: Options = {
  name: values.name,
  project: values.project,
  mode: values.mode as Options["mode"],
  branch: values.branch,
  repo: values.repo,
  vercelTeam: values["vercel-team"],
  tursoOrg: values["turso-org"],
  tursoGroup: values["turso-group"],
  db: values.db,
  reuseDb: values["reuse-db"],
  domains: values.domain,
  noDomain: values["no-domain"],
  secretsOut: values["secrets-out"],
  dryRun: values["dry-run"],
};

const io = new TerminalIo(!values.yes && Boolean(process.stdin.isTTY));
const code = await runNewSite(opts, { io, env: process.env });
io.close();
process.exit(code);
