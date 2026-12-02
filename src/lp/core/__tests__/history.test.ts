import { describe, expect, it } from "vitest";
import { AUTO_CHECKPOINT_MINUTES, changedFields, checkpointLabel, isVersionKind, shouldAutoCheckpoint } from "../history";

describe("LP の履歴", () => {
  const now = new Date("2026-11-18T10:00:00Z");
  it("自動の保存点: 履歴が無い、または最後から 30 分以上たっていたら作る", () => {
    expect(shouldAutoCheckpoint(null, now)).toBe(true);
    expect(shouldAutoCheckpoint(new Date(now.getTime() - (AUTO_CHECKPOINT_MINUTES - 1) * 60_000).toISOString(), now)).toBe(false);
    expect(shouldAutoCheckpoint(new Date(now.getTime() - AUTO_CHECKPOINT_MINUTES * 60_000).toISOString(), now)).toBe(true);
    expect(shouldAutoCheckpoint("broken", now)).toBe(true);
  });
  it("保存点の名前と種類", () => {
    expect(checkpointLabel("  春の 案  ")).toBe("春の 案");
    expect(checkpointLabel("")).toBeNull();
    expect(checkpointLabel("あ".repeat(50))).toHaveLength(40);
    expect(isVersionKind("manual")).toBe(true);
    expect(isVersionKind("other")).toBe(false);
  });
});

describe("変わった項目(操作の記録に残す)", () => {
  it("変わった項目だけを [前, 後] で返す。改行コードの違いは変更にしない", () => {
    expect(changedFields({ title: "春", slug: "spring", metaDescription: "a\nb" }, { title: "春のキャンペーン", slug: "spring", metaDescription: "a\r\nb" })).toEqual({ title: ["春", "春のキャンペーン"] });
    expect(changedFields({ title: "春" }, { title: "春" })).toEqual({});
  });
});
