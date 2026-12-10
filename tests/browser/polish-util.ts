// P8 の前の修正(design/polish-spec-before-p8.md)のテストが共有する、色の測り方
import type { Locator, Page } from "@playwright/test";
export type Rgba = { r: number; g: number; b: number; a: number };
const lum = (c: Rgba) => {
  const f = (x: number) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
};
/** コントラスト比(WCAG) */
export const ratio = (a: Rgba, b: Rgba) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
/** 色 a を地 b に重ねた色(a の不透明度で混ぜる) */
export const over = (a: Rgba, b: Rgba): Rgba => ({ r: a.r * a.a + b.r * (1 - a.a), g: a.g * a.a + b.g * (1 - a.a), b: a.b * a.a + b.b * (1 - a.a), a: 1 });

/** ブラウザの中で使う: 色の文字列 → 0〜1 の rgba・要素が接している地(祖先をたどって、不透明になるまで重ねる) */
export const BROWSER_COLOR = `
  const parse = (c) => {
    const probe = document.createElement("canvas").getContext("2d");
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = "#000"; probe.fillStyle = c; 
    probe.fillRect(0, 0, 1, 1);
    const d = probe.getImageData(0, 0, 1, 1).data;
    return { r: d[0] / 255, g: d[1] / 255, b: d[2] / 255, a: d[3] / 255 };
  };
  const mix = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
  const bgOf = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c.a > 0) layers.push(c); if (c.a > 0.99) break; }
    let out = { r: 1, g: 1, b: 1, a: 1 };
    for (const l of layers.reverse()) out = mix(l, out);
    return out;
  };
`;

/** 要素に、関数の文字列(`(el) => {...}`)を実行して結果を返す(Locator.evaluate は、文字列の関数を呼ばないため) */
export const measureEl = <T>(loc: Locator, fnSrc: string): Promise<T> => loc.evaluate((el, src) => (new Function("return " + src))()(el), fnSrc);
/** ページに、関数の文字列(`(arg) => {...}`)を実行して結果を返す */
export const measurePage = <T>(page: Page, fnSrc: string, arg: unknown): Promise<T> => page.evaluate(([src, a]) => (new Function("return " + (src as string)))()(a), [fnSrc, arg] as const);
