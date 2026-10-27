import { describe, expect, it } from "vitest";
import { DEFAULT_CONSENT_TYPES, isSignatureDataUrl, MAX_SIGNATURE_BYTES, missingConsentTypes, normalizeConsentTypes, requiredConsentTypes, type ConsentType } from "../consent";

const types: ConsentType[] = [
  { id: "color", title: "カラー同意書", body: "...", menuIds: [3, 4] },
  { id: "perm", title: "パーマ同意書", body: "...", menuIds: [5] },
  { id: "none", title: "未紐付け", body: "...", menuIds: [] },
];

describe("requiredConsentTypes / missingConsentTypes", () => {
  it("予約のメニューに紐付く種類だけが必要", () => {
    expect(requiredConsentTypes([{ menuId: 1 }, { menuId: 3 }], types).map((t) => t.id)).toEqual(["color"]);
    expect(requiredConsentTypes([{ menuId: 3 }, { menuId: 5 }], types).map((t) => t.id)).toEqual(["color", "perm"]);
    expect(requiredConsentTypes([{ menuId: null }], types)).toEqual([]);
  });
  it("署名済みの種類は未署名から除く", () => {
    expect(missingConsentTypes([{ menuId: 3 }, { menuId: 5 }], types, ["color"]).map((t) => t.id)).toEqual(["perm"]);
    expect(missingConsentTypes([{ menuId: 3 }], types, ["color"])).toEqual([]);
  });
});

describe("normalizeConsentTypes", () => {
  it("壊れた種類を落とし、メニュー id を整数だけに正規化する", () => {
    expect(
      normalizeConsentTypes([
        { id: "a", title: " カラー ", body: " 本文 ", menuIds: [3, 3, "x", -1, 4.5, 7] },
        { id: "b", title: "", body: "x" },
        { id: "a", title: "重複", body: "x" },
        { id: "bad id!", title: "x", body: "x" },
      ]),
    ).toEqual([{ id: "a", title: "カラー", body: "本文", menuIds: [3, 7] }]);
    expect(normalizeConsentTypes(null)).toBe(DEFAULT_CONSENT_TYPES);
  });
});

describe("isSignatureDataUrl", () => {
  const png = `data:image/png;base64,${"A".repeat(400)}==`;
  it("PNG の data URL だけ受け付ける", () => {
    expect(isSignatureDataUrl(png)).toBe(true);
    expect(isSignatureDataUrl(`data:image/jpeg;base64,${"A".repeat(400)}`)).toBe(false);
    expect(isSignatureDataUrl("data:image/png;base64,<script>")).toBe(false);
    expect(isSignatureDataUrl("data:image/png;base64,AAAA")).toBe(false);
    expect(isSignatureDataUrl(42)).toBe(false);
  });
  it("上限を超える大きさは拒否", () => {
    expect(isSignatureDataUrl(`data:image/png;base64,${"A".repeat(Math.ceil((MAX_SIGNATURE_BYTES * 4) / 3) + 8)}`)).toBe(false);
  });
});
