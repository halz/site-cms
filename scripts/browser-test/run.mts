// 実ブラウザでの自動テスト(npm run test:browser)。先に npm run build しておく。
//   1. 使い捨ての DB(OS の一時フォルダー。終わったら消す)を作り、マイグレーションと見本のページを入れる
//   2. 本番と同じ起動(next start)を 3170 番(BROWSER_TEST_PORT で変更)で立てる
//   3. Playwright(Chromium)で、tests/browser の確かめを動かす
//   4. サーバーを止めて、一時フォルダーを消す(失敗・中断のときも)
// 外へは通信しない: ブラウザは localhost・127.0.0.1 以外へのリクエストを止める(tests/browser/fixtures.ts)。
// ログインのパスワードと署名の鍵は、実行のたびにランダムに作って、画面にもログにも出さない。本番・試用サイトの DB・環境変数には触れない
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";

const port = Number(process.env.BROWSER_TEST_PORT ?? 3170);
const root = process.cwd();
if (!existsSync(join(root, ".next", "BUILD_ID"))) {
  console.error("先に npm run build を実行してください(本番と同じ起動で確かめます)");
  process.exit(2);
}

const dir = mkdtempSync(join(tmpdir(), "site-cms-browser-"));
const secret = () => randomBytes(24).toString("base64url");
const password = secret();
const staffPassword = secret(); // 通常(スタッフ)のログイン用。権限が足りない人の画面を確かめるテストにだけ渡す
const env: NodeJS.ProcessEnv = {
  ...process.env,
  // 使い捨ての DB だけを使う(.env.local に本物の接続先があっても、ここで上書きする)
  TURSO_DATABASE_URL: `file:${join(dir, "test.db")}`,
  TURSO_AUTH_TOKEN: "",
  ADMIN_PASSWORD: staffPassword,
  GOD_PASSWORD: password,
  SESSION_SECRET: secret(),
  CRON_SECRET: secret(),
  // 外へ通信する機能は、鍵を空にして使えなくする
  ANTHROPIC_API_KEY: "",
  NEXT_TELEMETRY_DISABLED: "1",
  VERCEL_ENV: "",
  // 「AI で下書き」のテスト用の偽の AI。このテスト用サーバーを起動するときだけ有効にする(本番・お試しの設定には無い。VERCEL / VERCEL_ENV があると効かない)
  LP_AI_FAKE: "1",
};

let server: ChildProcess | null = null;
let code = 1;
const cleanup = () => {
  server?.kill("SIGTERM");
  server = null;
  rmSync(dir, { recursive: true, force: true });
};
for (const sig of ["SIGINT", "SIGTERM"] as const)
  process.on(sig, () => {
    cleanup();
    process.exit(130);
  });

const run = (cmd: string, args: string[], extra: Record<string, string> = {}) => spawnSync(cmd, args, { cwd: root, env: { ...env, ...extra }, stdio: "inherit" });

try {
  if (run("npx", ["tsx", "src/db/migrate.mts"]).status !== 0) throw new Error("マイグレーションに失敗しました");
  // WAL: テストが読んでいる間も、アプリが書ける(読み書きが重なって「database is locked」にならないように)
  const c = createClient({ url: `file:${join(dir, "test.db")}` });
  await c.execute("PRAGMA journal_mode = WAL");
  c.close();
  if (run("npx", ["tsx", "tests/browser/seed.mts"]).status !== 0) throw new Error("見本のページを入れられませんでした");
  // next を直接(node で)起動する。npx 経由だと、止めるときの SIGTERM が間の npx にしか届かず、next の本体が残ることがある(名前で探して止める操作を使わずに済ませる)
  // 偽の MyCRM(手元の http)と、本番と同じ守りの経路で話せるように、このサーバーにだけ、名前の解決と https の接続の差し替え(tests/browser/net-preload.cjs)を読み込ませる。
  // 製品のコード・ビルドには入らない。NODE_ENV=production のままで、手元の宛先を許す設定は、製品のコードには無い
  const preload = join(root, "tests", "browser", "net-preload.cjs");
  server = spawn(process.execPath, [join(root, "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(port), "-H", "localhost"], {
    cwd: root,
    env: { ...env, NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${preload}`].filter(Boolean).join(" ") },
    stdio: ["ignore", "ignore", "inherit"],
  });
  server.on("exit", (c) => {
    if (server) console.error(`サーバーが止まりました(コード ${c})`);
  });
  const base = `http://localhost:${port}`;
  let ready = false;
  for (let i = 0; i < 120 && !ready; i++) {
    try {
      ready = (await fetch(`${base}/admin/login`)).ok;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  if (!ready) throw new Error("サーバーが起動しませんでした");
  const args = ["playwright", "test", ...process.argv.slice(2)];
  code = run("npx", args, { BROWSER_TEST_BASE: base, BROWSER_TEST_PASSWORD: password, BROWSER_TEST_STAFF_PASSWORD: staffPassword, BROWSER_TEST_DB: join(dir, "test.db"), BROWSER_TEST_DIR: dir }).status ?? 1;
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  code = 1;
} finally {
  cleanup();
}
process.exit(code);
