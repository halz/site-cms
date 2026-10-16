import { describe, expect, it } from "vitest";
import { findBlobCredential } from "../blob";

describe("findBlobCredential", () => {
  it("標準の BLOB_READ_WRITE_TOKEN を優先する", () => {
    const c = findBlobCredential({ BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_a_b", ROTA_READ_WRITE_TOKEN: "vercel_blob_rw_c_d" });
    expect(c).toEqual({ kind: "token", name: "BLOB_READ_WRITE_TOKEN", token: "vercel_blob_rw_a_b" });
  });
  it("プレフィックス付きの名前でも見つける", () => {
    const c = findBlobCredential({ ROTA_READ_WRITE_TOKEN: "vercel_blob_rw_c_d" });
    expect(c).toEqual({ kind: "token", name: "ROTA_READ_WRITE_TOKEN", token: "vercel_blob_rw_c_d" });
  });
  it("Blob のトークンでない値は無視する", () => {
    expect(findBlobCredential({ UPSTASH_READ_WRITE_TOKEN: "abc", VERCEL: "1", OTHER_STORE_ID: "x" })).toBeNull();
  });
  it("Vercel 上ならストア ID だけ(OIDC)でも使える", () => {
    expect(findBlobCredential({ VERCEL: "1", BLOB_STORE_ID: "store_123" })).toEqual({ kind: "oidc", name: "BLOB_STORE_ID", storeId: "store_123" });
    expect(findBlobCredential({ BLOB_STORE_ID: "store_123" })).toBeNull();
  });
  it("何も無ければ null", () => {
    expect(findBlobCredential({})).toBeNull();
  });
});
