import { describe, expect, it } from "vitest";
import { ageOn } from "../time";

describe("ageOn", () => {
  it("誕生日の当日に 1 つ上がる", () => {
    expect(ageOn("1990-01-06", "2026-01-05")).toBe(35);
    expect(ageOn("1990-01-06", "2026-01-06")).toBe(36);
    expect(ageOn("1990-01-06", "2026-11-04")).toBe(36);
  });
  it("2/29 生まれは、うるう年でない年は 3/1 に 1 つ上がる", () => {
    expect(ageOn("2004-02-29", "2026-02-28")).toBe(21);
    expect(ageOn("2004-02-29", "2026-03-01")).toBe(22);
  });
  it("不正・未来の日付は null", () => {
    expect(ageOn(null, "2026-11-04")).toBeNull();
    expect(ageOn("1990-13-01", "2026-11-04")).toBeNull();
    expect(ageOn("2030-01-01", "2026-11-04")).toBeNull();
  });
});
