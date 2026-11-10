import { describe, expect, it } from "vitest";
import { DEFAULT_PERMISSIONS, mayEditSale, mayVoidSale, normalizePermissions } from "../permissions";

describe("権限", () => {
  it("Godmode は常に修正・削除できる", () => {
    expect(mayEditSale("god", DEFAULT_PERMISSIONS)).toBe(true);
    expect(mayVoidSale("god", DEFAULT_PERMISSIONS)).toBe(true);
  });
  it("スタッフは許可したものだけ", () => {
    expect(mayEditSale("staff", DEFAULT_PERMISSIONS)).toBe(false);
    expect(mayVoidSale("staff", DEFAULT_PERMISSIONS)).toBe(false);
    const p = { staffCanEditSale: true, staffCanVoidSale: false };
    expect(mayEditSale("staff", p)).toBe(true);
    expect(mayVoidSale("staff", p)).toBe(false);
    expect(mayVoidSale("staff", { staffCanEditSale: false, staffCanVoidSale: true })).toBe(true);
  });
  it("ログインしていなければ何もできない", () => {
    expect(mayEditSale(null, { staffCanEditSale: true, staffCanVoidSale: true })).toBe(false);
  });
  it("保存値の正規化(true 以外は false)", () => {
    expect(normalizePermissions(null)).toEqual(DEFAULT_PERMISSIONS);
    expect(normalizePermissions({ staffCanEditSale: "true", staffCanVoidSale: true })).toEqual({ staffCanEditSale: false, staffCanVoidSale: true });
  });
});
