import { describe, expect, it } from "vitest";
import { estimateSegments, monthStartIso, smsErrorLabel, smsLength, toSmsNumber } from "../sms";

describe("toSmsNumber", () => {
  it("携帯番号に直す", () => {
    expect(toSmsNumber("090-1234-5678")).toBe("09012345678");
    expect(toSmsNumber("０８０ １２３４ ５６７８")).toBe("08012345678");
    expect(toSmsNumber("+81 90-1234-5678")).toBe("09012345678");
    expect(toSmsNumber("070(1234)5678")).toBe("07012345678");
    expect(toSmsNumber("02012345678")).toBe("02012345678");
  });
  it("携帯以外は null", () => {
    expect(toSmsNumber("03-1234-5678")).toBeNull();
    expect(toSmsNumber("0800-123-4567")).toBeNull();
    expect(toSmsNumber("0901234567")).toBeNull();
    expect(toSmsNumber("")).toBeNull();
    expect(toSmsNumber(null)).toBeNull();
  });
});

describe("smsLength / estimateSegments", () => {
  it("改行は 2 文字、絵文字は 2 文字", () => {
    expect(smsLength("あいう")).toBe(3);
    expect(smsLength("a\nb")).toBe(4);
    expect(smsLength("a\r\nb")).toBe(4);
    expect(smsLength("😀")).toBe(2);
  });
  it("70 文字までは 1 通、超えると分割", () => {
    expect(estimateSegments(0)).toBe(0);
    expect(estimateSegments(70)).toBe(1);
    expect(estimateSegments(71)).toBe(2);
    expect(estimateSegments(132)).toBe(2);
    expect(estimateSegments(133)).toBe(3);
  });
});

describe("misc", () => {
  it("エラーの日本語と月初", () => {
    expect(smsErrorLabel("DeviceUnreachable")).toContain("圏外");
    expect(smsErrorLabel(null, "x")).toBe("x");
    expect(monthStartIso("2026-11-16")).toBe("2026-10-31T15:00:00.000Z");
  });
});
