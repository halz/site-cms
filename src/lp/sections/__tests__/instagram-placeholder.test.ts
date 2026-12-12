// P10b: 画像が取れない Instagram の動画の代わりのタイル(src が null の投稿)。通常のタイルは今までどおり
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_LP_THEME, type LpDoc, type LpSection } from "@/lp/core/doc";
import type { LpData } from "@/lp/core/sources";
import { FULL_DATA, richSection } from "@/lp/core/__tests__/fixtures";
import { LpView } from "@/lp/ui/lp-view";

const doc = (sections: LpSection[]): LpDoc => ({
  v: 1,
  meta: { title: "", description: "" },
  theme: { ...DEFAULT_LP_THEME },
  fixedCta: { mode: "none", items: [] },
  header: { enabled: false } as unknown as LpDoc["header"],
  sections,
});
const normal = (n: number) => ({ id: `p${n}`, src: `/site-assets/ig/p${n}`, permalink: `https://www.instagram.com/p/p${n}/`, alt: `投稿 ${n}` });
const reel = (n: number, video = true, alt = "") => ({ id: `r${n}`, src: null, permalink: `https://www.instagram.com/reel/r${n}/`, alt, ...(video ? { video: true } : {}) });
const withPosts = (posts: NonNullable<LpData["instagram"]>["posts"]): LpData => ({ ...FULL_DATA, instagram: { ...FULL_DATA.instagram!, posts } });
const render = (variant: string, data: LpData) => renderToStaticMarkup(createElement(LpView, { doc: doc([richSection("instagram", variant, "ig")]), data }));

describe.each(["grid", "scroll"])("instagram(%s): 画像なしの動画のタイル", (variant) => {
  it("画像なしと通常を混ぜると、画像なしは別のタイル(img なし・投稿へのリンク・リール表示)、通常は今までどおり", () => {
    const html = render(variant, withPosts([normal(1), reel(1), normal(2)]));
    const ph = html.match(/<a [^>]*class="lp-ig-ph[^"]*"[^>]*>[\s\S]*?<\/a>/g) ?? [];
    expect(ph).toHaveLength(1);
    expect(ph[0]).toContain('href="https://www.instagram.com/reel/r1/"');
    expect(ph[0]).toContain('target="_blank"');
    expect(ph[0]).toContain('rel="noopener noreferrer"');
    expect(ph[0]).toContain('aria-label="Instagram の動画を開く"');
    expect(ph[0]).toContain("リール");
    expect(ph[0]).not.toContain("<img");
    expect(ph[0]).toContain('aria-hidden="true"'); // 再生マークは読み上げない
    expect(html.match(/<img /g)).toHaveLength(2); // 通常の 2 枚だけ
    expect(html).toContain('aria-label="Instagram の投稿: 投稿 1"');
    expect(html).toContain('src="/site-assets/ig/p2"');
  });
  it("読み上げ名: 文があれば「Instagram の動画を開く: 文」(ふつうのタイルの「Instagram の投稿: 文」と同じ形)、無ければ「Instagram の動画を開く」", () => {
    const html = render(variant, withPosts([reel(1, true, "新作のネイルです"), reel(2), normal(1)]));
    expect(html).toContain('aria-label="Instagram の動画を開く: 新作のネイルです"');
    expect(html).toContain('aria-label="Instagram の動画を開く"');
    expect(html).toContain('aria-label="Instagram の投稿: 投稿 1"');
  });
  it("「リール」は動画のときだけ。video が無ければ付けない", () => {
    expect(render(variant, withPosts([reel(1, false)]))).not.toContain("リール");
    expect(render(variant, withPosts([reel(1, true)]))).toContain("リール");
  });
  it("全部が画像なしでも、そのまま並べる", () => {
    const html = render(variant, withPosts([reel(1), reel(2), reel(3)]));
    expect(html.match(/class="lp-ig-ph /g)).toHaveLength(3);
    expect(html).not.toContain("<img");
  });
  it("通常の投稿だけのときは、画像なしの印(lp-ig-ph)が 1 つも出ない", () => {
    const html = render(variant, withPosts([normal(1), normal(2), normal(3)]));
    expect(html).not.toContain("lp-ig-ph");
    expect(html).not.toContain("リール");
  });
});
