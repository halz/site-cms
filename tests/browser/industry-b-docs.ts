// 業種向けセクション(P7b: 施工事例 works・年表 timeline)のブラウザテストが共有する、ページの内容の作り方と測り方
import type { Page } from "@playwright/test";
import { PIXEL } from "./industry-docs";
import { sec } from "./rhythm-docs";

export const TYPES_B = ["works", "timeline"] as const;
export const VARIANTS_B: Record<(typeof TYPES_B)[number], string[]> = { works: ["grid", "table", "compare"], timeline: ["vertical", "story", "photo"] };

const A = ["住宅", "店舗", "公共"];
const B = ["内装", "外装"];
/** 施工事例 1 件。i = 0 始まり。絞り込みの札(業種 3 種類 × 種類 2 種類)・仕様 4 行・写真(photo = 完成の写真・before = BEFORE の写真) */
export const workItem = (i: number, o: { photo?: boolean; before?: boolean; tags?: boolean; no?: string } = {}) => ({
  title: `事例 ${i + 1} の題名`,
  tagA: o.tags === false ? "" : A[i % 3],
  tagB: o.tags === false ? "" : B[i % 2],
  spec: [`お客様 ${i + 1}`, "渋谷区", "壁と床の張り替えを、1 行で書きます。", `${i + 2} 日`],
  image: o.photo && i % 2 === 0 ? PIXEL : null,
  imageBefore: o.before && i % 2 === 0 ? PIXEL : null,
  no: o.no ?? "",
});
const YEARS = ["1998", "2003", "2008", "2011", "2015", "2018", "2020", "2022", "2023", "2024", "2025", "2026"];
export const tlItem = (i: number, o: { photo?: boolean; long?: boolean } = {}) => ({ year: YEARS[i % YEARS.length], title: `出来事 ${i + 1}`, body: o.long ? "どんな出来事だったかを、少し長めに書きます。".repeat(3) : "どんな出来事だったかを書きます。", image: o.photo && i % 2 === 0 ? PIXEL : null });

export const worksSec = (variant: string, n: number, id = `w-${variant}`, patch: Record<string, unknown> = {}) =>
  sec("works", id, variant, { heading: `T-works-${variant}`, lead: "実際の事例をご紹介します", items: Array.from({ length: n }, (_, i) => workItem(i, { photo: variant !== "table", before: variant === "compare" })), ...patch });
export const timelineSec = (variant: string, n: number, id = `t-${variant}`, patch: Record<string, unknown> = {}) =>
  sec("timeline", id, variant, { heading: `T-timeline-${variant}`, lead: "これまでの歩みです", items: Array.from({ length: n }, (_, i) => tlItem(i, { photo: variant === "photo", long: variant === "story" })), ...patch });

/** 2 種類 × 3 デザイン案(6 セクション)。施工事例は 9 件(絞り込みの札・「ほかの事例」が出る)・年表は 6 件(文章は 2 段組・写真つきは 3 列) */
export const matrixB = () => [...VARIANTS_B.works.map((v) => worksSec(v, 9)), ...VARIANTS_B.timeline.map((v) => timelineSec(v, 6))];
export const NAMES_B = [...VARIANTS_B.works.map((v) => `works-${v}`), ...VARIANTS_B.timeline.map((v) => `timeline-${v}`)];

/** 業種向けのセクション(クラス lp-ind)ごとの、はみ出し・重なり・箱の外の測定(横スクロールの箱の中は、はみ出しに数えない) */
export async function measureB(page: Page) {
  return page.evaluate(() => {
    const out: { id: string; right: number; overlap: string[]; clipped: string[] }[] = [];
    const clippedBy = (el: HTMLElement, root: HTMLElement) => {
      for (let p = el.parentElement; p && p !== root; p = p.parentElement) if (getComputedStyle(p).overflowX !== "visible") return true;
      return false;
    };
    for (const s of document.querySelectorAll<HTMLElement>("[data-lp-root] section.lp-ind")) {
      let right = 0;
      for (const el of s.querySelectorAll<HTMLElement>("*")) {
        if (el.offsetParent === null || clippedBy(el, s)) continue;
        if (el.getBoundingClientRect().width <= 1) continue; // 見えない(sr-only)
        right = Math.max(right, el.getBoundingClientRect().right);
      }
      const overlap: string[] = [];
      for (const list of s.querySelectorAll<HTMLElement>("ul, ol, tbody, .lp-ind-tl-wrap")) {
        const kids = [...list.children].filter((c) => (c as HTMLElement).offsetParent !== null).map((c) => c.getBoundingClientRect());
        for (let i = 0; i < kids.length; i++)
          for (let j = i + 1; j < kids.length; j++) {
            const a = kids[i];
            const b = kids[j];
            if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlap.push(`${list.className}:${i}/${j}`);
          }
      }
      const clipped: string[] = [];
      for (const el of s.querySelectorAll<HTMLElement>("li, h3, p, span, td, th, dd, dt")) {
        const w = el.clientWidth;
        if (w > 1 && el.scrollWidth > w + 1 && getComputedStyle(el).display !== "inline" && !clippedBy(el, s)) clipped.push(`${el.tagName}.${el.className}`.slice(0, 60));
      }
      out.push({ id: s.className, right, overlap, clipped });
    }
    return { sections: out, overflowX: document.documentElement.scrollWidth - window.innerWidth };
  });
}
