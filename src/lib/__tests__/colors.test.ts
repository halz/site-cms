import { describe, expect, it } from "vitest";
import { categoryColor, DEFAULT_CATEGORY_COLORS, normalizeCategoryColors, normalizeColor } from "../labels";

describe("normalizeColor", () => {
  it("#rrggbb はそのまま(小文字に)", () => expect(normalizeColor("#AABBCC")).toBe("#aabbcc"));
  it("#rgb は #rrggbb に広げる", () => expect(normalizeColor("#abc")).toBe("#aabbcc"));
  it("以前のプリセット名は色コードに読み替える", () => expect(normalizeColor("blue")).toBe(DEFAULT_CATEGORY_COLORS.cut));
  it("それ以外は null", () => {
    expect(normalizeColor("red;")).toBeNull();
    expect(normalizeColor("url(x)")).toBeNull();
    expect(normalizeColor(12)).toBeNull();
  });
});

describe("normalizeCategoryColors / categoryColor", () => {
  it("古いプリセット名の設定も新しい色コード指定も混在できる", () => {
    const c = normalizeCategoryColors({ cut: "red", color: "#123456", perm: "bogus" });
    expect(c.cut).toBe(normalizeColor("red"));
    expect(c.color).toBe("#123456");
    expect(c.perm).toBe(DEFAULT_CATEGORY_COLORS.perm);
  });
  it("カテゴリ不明はその他の色", () => expect(categoryColor("zzz", DEFAULT_CATEGORY_COLORS)).toBe(DEFAULT_CATEGORY_COLORS.other));
});
