// Vercel のビルド時に実行: DB マイグレーション → 初期メニュー投入(メニューが空の時だけ)。
// - 本番: 常に実行
// - プレビュー(PR ごとのデプロイ): Preview 用の環境変数に PREVIEW_DB=1 と「本番とは別の」Turso DB を
//   設定した時だけ実行し、空の DB ならデモデータも入れる。未設定なら DB には触らない
const env = process.env.VERCEL_ENV;
const previewDb = env === "preview" && process.env.PREVIEW_DB === "1";

if (env && env !== "production" && !previewDb) {
  console.log(`[deploy] VERCEL_ENV=${env}: DB の更新はスキップします(プレビュー用 DB を使う場合は PREVIEW_DB=1)`);
} else {
  if (env && !process.env.TURSO_DATABASE_URL) {
    console.error("[deploy] TURSO_DATABASE_URL が未設定です。Vercel の Environment Variables に設定してください");
    process.exit(1);
  }
  await import("./migrate.mjs");
  await import("./seed.mjs");
  if (previewDb) {
    const { db } = await import("./client.js");
    const { customers } = await import("./schema.js");
    const [first] = await db.select({ id: customers.id }).from(customers).limit(1);
    if (!first) await import("./seed-demo.mjs");
  }
}
