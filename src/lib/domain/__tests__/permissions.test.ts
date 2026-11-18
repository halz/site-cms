import { describe, expect, it } from "vitest";
import { DEFAULT_PERMISSIONS, mayEditLp, mayEditSale, mayManageSms, mayPublishLp, mayVoidSale, mayViewLp, normalizePermissions, type PermissionSettings } from "../permissions";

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
    expect(normalizePermissions({ staffCanEditSale: "true", staffCanVoidSale: true, staffCanManageSms: true, staffCanEditLp: 1, staffCanPublishLp: true })).toEqual({
      staffCanEditSale: false,
      staffCanVoidSale: true,
      staffCanManageSms: true,
      staffCanEditLp: false,
      staffCanPublishLp: true,
    });
  });
  it("LP: 機能がオフなら誰もできない(Godmode も)。オンなら Godmode は全部、スタッフは許可したものだけ", () => {
    const all = P({ staffCanEditLp: true, staffCanPublishLp: true });
    expect(mayEditLp("god", all, false)).toBe(false);
    expect(mayPublishLp("god", all, false)).toBe(false);
    expect(mayViewLp("staff", all, false)).toBe(false);
    expect(mayEditLp("god", DEFAULT_PERMISSIONS, true)).toBe(true);
    expect(mayPublishLp("god", DEFAULT_PERMISSIONS, true)).toBe(true);
    expect(mayViewLp("staff", DEFAULT_PERMISSIONS, true)).toBe(false);
    // 編集だけ許可: 下書きまで。公開はできない
    const editOnly = P({ staffCanEditLp: true });
    expect(mayEditLp("staff", editOnly, true)).toBe(true);
    expect(mayPublishLp("staff", editOnly, true)).toBe(false);
    expect(mayViewLp("staff", editOnly, true)).toBe(true);
    // 公開だけ許可: 画面は開けるが編集はできない
    const publishOnly = P({ staffCanPublishLp: true });
    expect(mayEditLp("staff", publishOnly, true)).toBe(false);
    expect(mayPublishLp("staff", publishOnly, true)).toBe(true);
    expect(mayViewLp("staff", publishOnly, true)).toBe(true);
    expect(mayViewLp(null, all, true)).toBe(false);
  });
});
