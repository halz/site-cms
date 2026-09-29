import { describe, expect, it } from "vitest";
import { INITIAL_GUARD, LOCK_MS, lockRemaining, MAX_FAILURES, recordFailure, recordSuccess } from "../login-guard";

describe("login guard", () => {
  it(`${MAX_FAILURES}回連続で失敗するとロックされ、時間が経つと解除される`, () => {
    let s = INITIAL_GUARD;
    for (let i = 0; i < MAX_FAILURES - 1; i++) s = recordFailure(s, 1000);
    expect(lockRemaining(s, 1000)).toBe(0);
    s = recordFailure(s, 1000);
    expect(lockRemaining(s, 1000)).toBe(LOCK_MS);
    expect(lockRemaining(s, 1000 + LOCK_MS)).toBe(0);
  });
  it("成功するとリセット", () => {
    let s = recordFailure(INITIAL_GUARD, 0);
    s = recordSuccess();
    expect(s).toEqual({ failures: 0, lockedUntil: null });
  });
});
