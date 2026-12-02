// LP が使う DB(サロンの管理画面と同じ DB の中の、LP のテーブルと設定の行)。
// テーブルの定義は src/db/schema.ts(マイグレーションをサロンのアプリと一緒に管理するため)
export { db } from "@/db/client";
export { lpAssets, lpPages, lpPageVersions, settings } from "@/db/schema";
