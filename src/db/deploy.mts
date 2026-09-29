// Vercel のビルド時に実行: DB マイグレーション → 初期メニュー投入(メニューが空の時だけ)。
// プレビュー環境(PR ごとのデプロイ)では本番 DB を変更しないようスキップする。
const env = process.env.VERCEL_ENV;

if (env && env !== "production") {
  console.log(`[deploy] VERCEL_ENV=${env}: DB の更新はスキップします`);
} else {
  if (env === "production" && !process.env.TURSO_DATABASE_URL) {
    console.error("[deploy] TURSO_DATABASE_URL が未設定です。Vercel の Environment Variables に設定してください");
    process.exit(1);
  }
  await import("./migrate.mjs");
  await import("./seed.mjs");
}
