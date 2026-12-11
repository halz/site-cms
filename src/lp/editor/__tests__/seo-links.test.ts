import { describe, expect, it } from "vitest";
import type { SeoFix } from "@/lp/core/seo-check";
import { seoFixHref, seoSettingsHref } from "../seo-links";

describe("seo-links: 「直す」の行き先", () => {
  const from = { kind: "lp", id: 4 } as const;
  it("設定の画面へは ?from= と欄の目印を付ける", () => {
    expect(seoSettingsHref("shop", "shopName", from)).toBe("/admin/settings?from=lp-4#shopName");
    expect(seoSettingsHref("search", "indexable", { kind: "lpd", id: 9 })).toBe("/admin/settings/search?from=lpd-9#seo-indexable-switch");
    expect(seoSettingsHref("instagram", null, from)).toBe("/admin/settings/instagram?from=lp-4");
  });
  it("種類ごとの行き先", () => {
    const fix = (f: SeoFix) => seoFixHref(f, 4, from);
    expect(fix({ kind: "settings", to: "instagram", anchor: "instagram" })).toBe("/admin/settings/instagram?from=lp-4#instagramHandle");
    expect(fix({ kind: "section", sectionId: "s1", path: "title" })).toBe("/admin/lp-editor/4?fix=section%3As1%3Atitle");
    expect(fix({ kind: "add", type: "faq" })).toBe("/admin/lp-editor/4?fix=add%3Afaq");
    expect(fix({ kind: "gbp" })).toBeNull();
    expect(fix({ kind: "input", field: "title" })).toBeNull();
  });
});
