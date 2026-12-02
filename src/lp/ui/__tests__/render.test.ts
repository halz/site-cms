// いまの表示を固定するテスト(公開ページの HTML)。
// 14 種類 × すべてのデザイン案を、公開と編集中、設定が入ったお店と空のお店で描き、HTML の要約(長さとハッシュ)を固定する。
// HTML そのものは大きいので残さない。差が出たときは LP_RENDER_DUMP=<フォルダ> を付けて前後を書き出し、diff で見る:
//   LP_RENDER_DUMP=/tmp/before npx vitest run src/lp/ui   (直す前のコードで)
//   LP_RENDER_DUMP=/tmp/after  npx vitest run src/lp/ui   (直したあと)
// わざと表示を変えたときは `npx vitest run -u` で更新する
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type LpData, LP_SECTIONS, type LpSection, newSection } from "@/lp/core/doc";
import { ALL_CASES, allTypesDoc, EMPTY_DATA, FULL_DATA, richSection } from "@/lp/core/__tests__/fixtures";
import { LpView } from "../lp-view";
import { LpSectionView } from "@/lp/sections/views";
import { LpFooter, plainText } from "../section-kit";

const DUMP = process.env.LP_RENDER_DUMP;

/** HTML の要約。DUMP があれば HTML も書き出す */
function digest(name: string, html: string) {
  if (DUMP) {
    mkdirSync(DUMP, { recursive: true });
    writeFileSync(join(DUMP, `${name}.html`), html.replaceAll("><", ">\n<"));
  }
  return `${html.length} ${createHash("sha256").update(html).digest("hex").slice(0, 16)}`;
}

const section = (s: LpSection, data: LpData, editing: boolean) => renderToStaticMarkup(createElement(LpSectionView, { section: s, data, text: plainText, editing }));

describe("セクションの表示(種類 × デザイン案)", () => {
  it.each(ALL_CASES)("$type / $variant", ({ type, variant }) => {
    const rich = richSection(type, variant, "x1");
    const plain = { ...newSection(type, "x1"), variant } as LpSection;
    expect({
      public: digest(`${type}.${variant}.public`, section(rich, FULL_DATA, false)),
      editing: digest(`${type}.${variant}.editing`, section(rich, FULL_DATA, true)),
      // 既定の内容のまま・何も設定していないお店(連携なし・メニューなし)
      emptyPublic: digest(`${type}.${variant}.empty-public`, section(plain, EMPTY_DATA, false)),
      emptyEditing: digest(`${type}.${variant}.empty-editing`, section(plain, { ...EMPTY_DATA, map: { ...EMPTY_DATA.map, live: false } }, true)),
    }).toMatchSnapshot();
  });
});

describe("ページ全体の表示", () => {
  it.each(["standard", "parallax"] as const)("14 種類を並べたページ(%s)", (layout) => {
    const doc = allTypesDoc(layout);
    expect({
      moving: digest(`page.${layout}.moving`, renderToStaticMarkup(createElement(LpView, { doc, data: FULL_DATA, motion: true }))),
      still: digest(`page.${layout}.still`, renderToStaticMarkup(createElement(LpView, { doc, data: FULL_DATA }))),
      empty: digest(`page.${layout}.empty`, renderToStaticMarkup(createElement(LpView, { doc, data: EMPTY_DATA }))),
    }).toMatchSnapshot();
  });

  it("フッター", () => {
    expect([
      digest("footer.full", renderToStaticMarkup(createElement(LpFooter, { data: FULL_DATA }))),
      digest("footer.empty", renderToStaticMarkup(createElement(LpFooter, { data: EMPTY_DATA }))),
    ]).toMatchSnapshot();
  });
});

it("デザイン案は種類ごとに 2 つ以上ある", () => {
  for (const def of Object.values(LP_SECTIONS)) expect(def.variants.length).toBeGreaterThanOrEqual(2);
});
