import { describe, expect, it } from "vitest";
import { DEFAULT_PERMISSIONS, mayEditSale, mayManageSms, mayVoidSale, normalizePermissions, type PermissionSettings } from "../permissions";

const P = (o: Partial<PermissionSettings>): PermissionSettings => ({ ...DEFAULT_PERMISSIONS, ...o });

describe("権限", () => {
  it("Godmode は常に修正・削除できる", () => {
    expect(mayEditSale("god", DEFAULT_PERMISSIONS)).toBe(true);
    expect(mayVoidSale("god", DEFAULT_PERMISSIONS)).toBe(true);
  });
  it("スタッフは許可したものだけ", () => {
    expect(mayEditSale("staff", DEFAULT_PERMISSIONS)).toBe(false);
    expect(mayVoidSale("staff", DEFAULT_PERMISSIONS)).toBe(false);
    const p = P({ staffCanEditSale: true });
    expect(mayEditSale("staff", p)).toBe(true);
    expect(mayVoidSale("staff", p)).toBe(false);
    expect(mayVoidSale("staff", P({ staffCanVoidSale: true }))).toBe(true);
  });
  it("ログインしていなければ何もできない", () => {
    expect(mayEditSale(null, P({ staffCanEditSale: true, staffCanVoidSale: true }))).toBe(false);
  });
  it("SMS 連携の設定: Godmode は常に、スタッフは SMS オン + 許可のときだけ", () => {
    expect(mayManageSms("god", DEFAULT_PERMISSIONS, false)).toBe(true);
    expect(mayManageSms("staff", P({ staffCanManageSms: true }), false)).toBe(false);
    expect(mayManageSms("staff", P({ staffCanManageSms: false }), true)).toBe(false);
    expect(mayManageSms("staff", P({ staffCanManageSms: true }), true)).toBe(true);
    expect(mayManageSms(null, P({ staffCanManageSms: true }), true)).toBe(false);
  });
  it("保存値の正規化(true 以外は false)", () => {
    expect(normalizePermissions(null)).toEqual(DEFAULT_PERMISSIONS);
    expect(normalizePermissions({ staffCanEditSale: "true", staffCanVoidSale: true, staffCanManageSms: true })).toEqual({ staffCanEditSale: false, staffCanVoidSale: true, staffCanManageSms: true });
  });
});
