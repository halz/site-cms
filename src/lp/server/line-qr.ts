import "server-only";
import { eq } from "drizzle-orm";
import { db, settings } from "@/lp/host/db";
import { LINE_QR_PATH } from "@/lp/core/sns";

// 「SNS・連絡先」の LINE の QR 画像の中身。「シェアしたときの画像」と同じ作り: 画像のバイト列は設定の本体に入れず、
// settings テーブルの別の行に置く(新しいテーブルは作らない)。設定の本体には URL(/site-assets/line-qr/<ID>)だけを持つ
const KEY = "lp-line-qr";

type Stored = { id: string; contentType: string; data: string };

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 20).replace(/[^A-Za-z0-9]/g, "a");

/** 画像を保存して、その URL(設定の本体に持つ値)を返す。差し替えるたびに ID が変わる(古いキャッシュが残らないように) */
export async function saveLineQr(contentType: string, bytes: Uint8Array): Promise<string> {
  const id = newId();
  const value: Stored = { id, contentType, data: Buffer.from(bytes).toString("base64") };
  await db.insert(settings).values({ key: KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  return `${LINE_QR_PATH}/${id}`;
}

export async function deleteLineQr(): Promise<void> {
  await db.delete(settings).where(eq(settings.key, KEY));
}

/** 保存してある画像。ID が合わなければ(古い URL)null */
export async function getLineQr(id: string): Promise<{ contentType: string; data: Uint8Array } | null> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, KEY) });
  const v = row?.value as Partial<Stored> | undefined;
  if (!v || v.id !== id || typeof v.data !== "string" || typeof v.contentType !== "string") return null;
  return { contentType: v.contentType, data: new Uint8Array(Buffer.from(v.data, "base64")) };
}
