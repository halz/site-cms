/**
 * Vercel Blob の認証情報を見つける。
 * Blob ストアをプロジェクトに接続するとき「環境変数のプレフィックス」を変えると
 * `BLOB_READ_WRITE_TOKEN` ではなく `XXX_READ_WRITE_TOKEN` という名前になるので、
 * 名前に依存せず「値が vercel_blob_rw_ で始まる *_READ_WRITE_TOKEN」も探す。
 * 新しいストアは OIDC(`*_STORE_ID` + Vercel が実行時に渡す OIDC トークン)でも使える。
 */
export type BlobCredential = { kind: "token"; name: string; token: string } | { kind: "oidc"; name: string; storeId: string };

export function findBlobCredential(env: Record<string, string | undefined> = process.env): BlobCredential | null {
  const direct = env.BLOB_READ_WRITE_TOKEN;
  if (direct) return { kind: "token", name: "BLOB_READ_WRITE_TOKEN", token: direct };
  for (const [name, value] of Object.entries(env)) {
    if (name.endsWith("_READ_WRITE_TOKEN") && value?.startsWith("vercel_blob_rw_")) return { kind: "token", name, token: value };
  }
  // OIDC: ストア ID だけが入っていて、Vercel 上(または OIDC トークンが手元にある)なら使える
  if (env.VERCEL_OIDC_TOKEN || env.VERCEL) {
    if (env.BLOB_STORE_ID) return { kind: "oidc", name: "BLOB_STORE_ID", storeId: env.BLOB_STORE_ID };
    for (const [name, value] of Object.entries(env)) {
      if (name.endsWith("_STORE_ID") && value?.startsWith("store_")) return { kind: "oidc", name, storeId: value };
    }
  }
  return null;
}

export const isBlobReady = () => findBlobCredential() !== null;

/** @vercel/blob の put / get / del にそのまま渡すオプション */
export function blobOptions(): { token?: string; storeId?: string } {
  const c = findBlobCredential();
  if (!c) return {};
  return c.kind === "token" ? { token: c.token } : { storeId: c.storeId };
}
