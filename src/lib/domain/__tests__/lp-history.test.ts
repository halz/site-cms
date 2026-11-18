import { describe, expect, it } from "vitest";
import { AUTO_CHECKPOINT_MINUTES, checkpointLabel, isVersionKind, shouldAutoCheckpoint } from "../lp-history";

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
