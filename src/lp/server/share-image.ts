import "server-only";
import { eq } from "drizzle-orm";
import { db, settings } from "@/lp/host/db";
import { SHARE_IMAGE_PATH } from "@/lp/core/seo-settings";

// サイトの設定「シェアしたときの画像」の中身。画像のバイト列は、設定の本体(getLpSettings。公開ページを開くたびに読む)に入れず、
// settings テーブルの別の行に置く(設定の本体を小さく保つため。新しいテーブルは作らない)。
// 設定の本体には、その画像の URL(/site-assets/share/<ID>)と大きさだけを持つ
const KEY = "lp-share-image";

type Stored = { id: string; contentType: string; data: string };

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 20).replace(/[^A-Za-z0-9]/g, "a");

/** 画像を保存して、その URL(設定の本体に持つ値)を返す。差し替えるたびに ID が変わる(古いキャッシュが残らないように) */
export async function saveShareImage(contentType: string, bytes: Uint8Array): Promise<string> {
  const id = newId();
  const value: Stored = { id, contentType, data: Buffer.from(bytes).toString("base64") };
  await db.insert(settings).values({ key: KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  return `${SHARE_IMAGE_PATH}/${id}`;
}

export async function deleteShareImage(): Promise<void> {
  await db.delete(settings).where(eq(settings.key, KEY));
}

/** 保存してある画像。ID が合わなければ(古い URL)null */
export async function getShareImage(id: string): Promise<{ contentType: string; data: Uint8Array } | null> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, KEY) });
  const v = row?.value as Partial<Stored> | undefined;
  if (!v || v.id !== id || typeof v.data !== "string" || typeof v.contentType !== "string") return null;
  return { contentType: v.contentType, data: new Uint8Array(Buffer.from(v.data, "base64")) };
}
