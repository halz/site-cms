import { describe, expect, it } from "vitest";
import type { SeoItem } from "../seo-check";
import { editorFixParam, parseEditorFix, parseSeoFrom, seoAnchorId, seoFromBack, seoFromParam, seoItemForFix } from "../seo-from";

describe("parseSeoFrom: ?from= は決まった形だけ", () => {
  it("lp-数字 / lpd-数字 を読む", () => {
    expect(parseSeoFrom("lp-12")).toEqual({ kind: "lp", id: 12 });
    expect(parseSeoFrom("lpd-3")).toEqual({ kind: "lpd", id: 3 });
  });
  it.each(["", "lp-", "lp-0", "lp-1a", "lp--1", "lp-1234567890", "//evil.example", "https://evil.example", "/admin/lp-editor/1", "javascript:alert(1)", "LP-1", " lp-1", "lp-1\n", "x-1", "lp-1,lpd-2"])("無視する: %j", (v) => {
    expect(parseSeoFrom(v)).toBeNull();
  });
  it("文字列以外・配列は無視する", () => {
    expect(parseSeoFrom(undefined)).toBeNull();
    expect(parseSeoFrom(["lp-1"])).toBeNull();
    expect(parseSeoFrom(5)).toBeNull();
  });
  it("戻り先と名前", () => {
    expect(seoFromBack({ kind: "lp", id: 7 })).toEqual({ href: "/admin/lp-editor/7", label: "← ページの編集に戻る" });
    expect(seoFromBack({ kind: "lpd", id: 7 })).toEqual({ href: "/admin/lp/7#seo", label: "← 検索のチェックに戻る" });
    expect(seoFromParam({ kind: "lpd", id: 7 })).toBe("lpd-7");
  });
});

describe("seoAnchorId", () => {
  it("決めた欄だけ。知らない名前は null", () => {
    expect(seoAnchorId("shopName")).toBe("shopName");
    expect(seoAnchorId("indexable")).toBe("seo-indexable-switch");
    expect(seoAnchorId("shareImage")).toBe("seo-shareImage");
    expect(seoAnchorId("instagram")).toBe("instagramHandle");
    expect(seoAnchorId("googleVerification")).toBe("seo-googleVerification");
    expect(seoAnchorId("constructor")).toBeNull();
    expect(seoAnchorId("<script>")).toBeNull();
    expect(seoAnchorId(null)).toBeNull();
  });
});

describe("?fix=", () => {
  const ids = ["s1", "s2"];
  const types = ["hero", "faq"];
  it("作る形と読む形が往復する", () => {
    expect(editorFixParam({ kind: "section", sectionId: "s1", path: "title" })).toBe("section:s1:title");
    expect(editorFixParam({ kind: "section", sectionId: "s1", path: null })).toBe("section:s1:");
    expect(editorFixParam({ kind: "add", type: "faq" })).toBe("add:faq");
    expect(editorFixParam({ kind: "gbp" })).toBeNull();
    expect(parseEditorFix("section:s1:title", ids, types)).toEqual({ kind: "section", sectionId: "s1", path: "title" });
    expect(parseEditorFix("section:s2:", ids, types)).toEqual({ kind: "section", sectionId: "s2", path: null });
    expect(parseEditorFix("section:s1:items.2.photoAlt", ids, types)).toEqual({ kind: "section", sectionId: "s1", path: "items.2.photoAlt" });
    expect(parseEditorFix("add:faq", ids, types)).toEqual({ kind: "add", type: "faq" });
  });
  it.each(["section:zz:title", "section:s1:a b", "section:s1:a:b", "add:nope", "add:faq:x", "bogus", "", `section:s1:${"a".repeat(300)}`, "section:s1:<img>"])("無視する: %j", (v) => {
    expect(parseEditorFix(v, ids, types)).toBeNull();
  });
  it("文字列以外は無視する", () => {
    expect(parseEditorFix(undefined, ids, types)).toBeNull();
    expect(parseEditorFix(["add:faq"], ids, types)).toBeNull();
  });
});

describe("seoItemForFix(詳細の「直す」で開いたとき、戻り先の項目を決める)", () => {
  const item = (id: SeoItem["id"], ok: boolean, fix: SeoItem["fix"]): SeoItem => ({ id, group: "page", priority: "high", ok, label: id, reason: "", fix }) as SeoItem;
  const items = [
    item("headline", false, { kind: "section", sectionId: "s1", path: "title" }),
    item("faq", false, { kind: "add", type: "faq" }),
    item("button", false, { kind: "section", sectionId: "s2", path: null }),
    item("alt", true, null),
    item("map", false, { kind: "add", type: "access" }),
  ];
  it("検証を通った「直す」の行き先と同じ、要改善の項目を返す", () => {
    expect(seoItemForFix(items, { kind: "section", sectionId: "s1", path: "title" })).toBe("headline");
    expect(seoItemForFix(items, { kind: "section", sectionId: "s2", path: null })).toBe("button");
    expect(seoItemForFix(items, { kind: "add", type: "faq" })).toBe("faq");
    expect(seoItemForFix(items, { kind: "add", type: "access" })).toBe("map");
  });
  it("行き先が違う・良い項目・無い行き先は null", () => {
    expect(seoItemForFix(items, { kind: "section", sectionId: "s1", path: null })).toBeNull();
    expect(seoItemForFix(items, { kind: "section", sectionId: "s9", path: "title" })).toBeNull();
    expect(seoItemForFix(items, { kind: "add", type: "hero" })).toBeNull();
    expect(seoItemForFix([item("alt", true, { kind: "section", sectionId: "s1", path: "title" })], { kind: "section", sectionId: "s1", path: "title" })).toBeNull();
  });
  it("同じ行き先が複数あるときは、並びが先の項目", () => {
    const two = [item("button", false, { kind: "section", sectionId: "s1", path: null }), item("alt", false, { kind: "section", sectionId: "s1", path: null })];
    expect(seoItemForFix(two, { kind: "section", sectionId: "s1", path: null })).toBe("button");
  });
});
