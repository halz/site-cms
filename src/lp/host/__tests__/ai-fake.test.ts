// 偽の AI は、サーバー起動時の環境変数 LP_AI_FAKE=1 のときだけ有効。Vercel の上では LP_AI_FAKE があっても有効にならない
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/db/client", () => ({ db: {} }));

import { isFakeAiEnabled } from "../ai-fake";

describe("isFakeAiEnabled", () => {
  it("何も無ければ無効(本番・お試しの既定)", () => {
    expect(isFakeAiEnabled({})).toBe(false);
  });
  it("LP_AI_FAKE=1 のときだけ有効。それ以外の値は無効", () => {
    expect(isFakeAiEnabled({ LP_AI_FAKE: "1" })).toBe(true);
    for (const v of ["", "0", "true", "yes", "on", " 1"]) expect(isFakeAiEnabled({ LP_AI_FAKE: v }), v).toBe(false);
  });
  it("Vercel の上(VERCEL / VERCEL_ENV がある)では、LP_AI_FAKE=1 でも無効", () => {
    expect(isFakeAiEnabled({ LP_AI_FAKE: "1", VERCEL: "1" })).toBe(false);
    expect(isFakeAiEnabled({ LP_AI_FAKE: "1", VERCEL_ENV: "production" })).toBe(false);
    expect(isFakeAiEnabled({ LP_AI_FAKE: "1", VERCEL_ENV: "preview" })).toBe(false);
    expect(isFakeAiEnabled({ LP_AI_FAKE: "1", VERCEL_ENV: "" })).toBe(true); // ブラウザテストのサーバー(VERCEL_ENV は空に上書きしてある)
  });
});
