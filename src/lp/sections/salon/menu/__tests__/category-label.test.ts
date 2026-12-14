// MyCRM から来るカテゴリ名は、どんな文字でもよい。`__proto__`・`constructor`・`toString` のような名前でも、公開ページと編集画面が落ちず、その文字のまま出ること
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FULL_DATA, richSection } from "@/lp/core/__tests__/fixtures";
import type { LpData, LpDoc } from "@/lp/core/doc";
import { LpSectionView } from "@/lp/sections/views";
import { menuCategoryLabel } from "@/lp/host/format";
import { MenuFields } from "../fields";
import { groupMenus } from "../view";

vi.mock("server-only", () => ({}));

const NAMES = ["__proto__", "constructor", "toString", "hasOwnProperty", "valueOf"];
const menu = (id: number, category: string) => ({ id, name: `メニュー${id}`, category, price: 1000, durationMin: 30, description: null });
const dataWith = (categories: string[], managedBy?: "mycrm"): LpData => ({ ...FULL_DATA, managedBy, menus: categories.map((c, i) => menu(i + 101, c)) });
const noop = () => {};

describe("カテゴリ名のラベル", () => {
  it("知っている名前は日本語、それ以外(辞書の継承項目を含む)は、その文字のまま", () => {
    expect(menuCategoryLabel("cut")).toBe("カット");
    expect(menuCategoryLabel("other")).toBe("その他");
    for (const n of NAMES) expect(menuCategoryLabel(n)).toBe(n);
    expect(menuCategoryLabel("nail")).toBe("nail");
  });

  it.each([true, false])("groupMenus のラベルは必ず文字(届いた順=%s)", (received) => {
    for (const n of NAMES) {
      const g = groupMenus(dataWith([n]).menus, [], received);
      expect(g).toHaveLength(1);
      expect(g[0].label).toBe(n);
    }
  });
});

describe("公開の 3 つの見た目(list / columns / cards)", () => {
  it.each(["list", "columns", "cards"])("%s: 変わったカテゴリ名でも落ちず、その文字のまま出る(つないでいる・いない)", (variant) => {
    for (const managedBy of ["mycrm", undefined] as const) {
      const section = richSection("menu", variant, "m1");
      const html = renderToStaticMarkup(createElement(LpSectionView, { section, data: dataWith(NAMES, managedBy), editing: false, text: ({ value }: { value: unknown }) => createElement("span", null, String(value)) } as never));
      for (const n of NAMES) expect(html, `${variant} ${n}`).toContain(`>${n}</h3>`);
      expect(html).not.toContain("[object");
    }
  });
});

describe("編集画面の「載せるメニュー」一覧", () => {
  it("つないでいるとき: 変わったカテゴリ名でも落ちず、その文字のまま出る", () => {
    const section = richSection("menu", "list", "m1");
    const doc = { theme: { style: undefined } } as unknown as LpDoc;
    const html = renderToStaticMarkup(createElement(MenuFields, { section, doc, data: dataWith(NAMES, "mycrm"), ops: {} as never, pageId: 1, set: noop } as never));
    for (const n of NAMES) expect(html, n).toContain(`>${n}</p>`);
    expect(html).not.toContain("[object");
  });
});
