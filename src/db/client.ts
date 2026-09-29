import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

// ローカル: TURSO_DATABASE_URL 未設定なら file:local.db を使う
// 本番:     TURSO_DATABASE_URL=libsql://xxx.turso.io + TURSO_AUTH_TOKEN
const client = createClient({
  url: process.env.TURSO_DATABASE_URL ?? "file:local.db",
  authToken: process.env.TURSO_AUTH_TOKEN,
});

export const db = drizzle(client, { schema });
export type DB = typeof db;
