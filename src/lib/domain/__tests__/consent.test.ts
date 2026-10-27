import { describe, expect, it } from "vitest";
import { isSignatureDataUrl, MAX_SIGNATURE_BYTES, needsConsent } from "../consent";

describe("needsConsent", () => {
  it("対象分類のメニューがあるときだけ必要", () => {
    expect(needsConsent([{ category: "cut" }, { category: "color" }], ["color"])).toBe(true);
    expect(needsConsent([{ category: "cut" }], ["color"])).toBe(false);
    expect(needsConsent([{ category: "color" }], [])).toBe(false);
  });
});

describe("isSignatureDataUrl", () => {
  const png = `data:image/png;base64,${"A".repeat(400)}==`;
  it("PNG の data URL だけ受け付ける", () => {
    expect(isSignatureDataUrl(png)).toBe(true);
    expect(isSignatureDataUrl(`data:image/jpeg;base64,${"A".repeat(400)}`)).toBe(false);
    expect(isSignatureDataUrl("data:image/png;base64,<script>")).toBe(false);
    expect(isSignatureDataUrl("data:image/png;base64,AAAA")).toBe(false); // 短すぎる(空の署名)
    expect(isSignatureDataUrl(42)).toBe(false);
  });
  it("上限を超える大きさは拒否", () => {
    expect(isSignatureDataUrl(`data:image/png;base64,${"A".repeat(Math.ceil((MAX_SIGNATURE_BYTES * 4) / 3) + 8)}`)).toBe(false);
  });
});
