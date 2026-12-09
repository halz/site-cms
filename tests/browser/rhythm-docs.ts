// 余白・帯のテストが使う、ページの内容の作り方(下書きを画面を通さずに入れる・プレビューを開く)
import type { Page } from "@playwright/test";
import { type LpSection, newSection } from "@/lp/core/doc";
import type { LpStyleId } from "@/lp/core/style";
import { expect, openDb } from "./fixtures";
import { PAGE_ID, type PageKind, pageDoc } from "./docs";

const props = (s: LpSection) => s.props as Record<string, unknown>;
export const sec = (type: Parameters<typeof newSection>[0], id: string, variant: string | null, patch: Record<string, unknown> = {}): LpSection => {
  const s = newSection(type, id) as LpSection;
  if (variant) s.variant = variant;
  Object.assign(props(s), patch);
  return s;
};
export const words = (n: number) => "あ".repeat(n);

/** 下書きのセクションとスタイルを、画面を通さずに入れる */
export async function install(kind: PageKind, sections: LpSection[], theme: Record<string, unknown>) {
  const base = pageDoc(kind);
  const doc = { ...base, theme: { ...base.theme, ...theme }, sections };
  const c = await openDb();
  await c.execute({ sql: "update lp_pages set draft = ?, published = null, published_at = null where id = ?", args: [JSON.stringify(doc), PAGE_ID[kind]] });
  c.close();
}
export async function preview(page: Page, kind: PageKind, width: number, height = 900) {
  await page.setViewportSize({ width, height });
  await page.goto(`/admin/lp-preview/${PAGE_ID[kind]}`);
  await expect(page.locator("[data-lp-root]")).toBeVisible();
}

/** 余白・帯を見る、内容が決まったページ(ヒーロー → 数字 → 短い 2 つ → 長い → カード 2 つ) */
export const rhythmSections = () => [
  sec("hero", "h", "center"),
  sec("stats", "n", "row", { items: [{ value: "8", unit: "年", label: "営業", caption: "" }, { value: "4", unit: "席", label: "席数", caption: "" }, { value: "92", unit: "%", label: "再来店", caption: "" }] }),
  sec("concept", "c1", "center", { heading: "コンセプト", body: "短い文章です。" }),
  sec("concept", "c2", "center", { heading: "もうひとつ", body: "これも短い文章です。" }),
  sec("faq", "f", "list", { items: Array.from({ length: 6 }, (_, i) => ({ q: `質問 ${i + 1}`, a: "答えです。" })) }),
  sec("reasons", "r1", "cards", { items: Array.from({ length: 3 }, (_, i) => ({ title: `理由 ${i + 1}`, body: words(70) })) }),
  sec("reasons", "r2", "cards", { items: Array.from({ length: 3 }, (_, i) => ({ title: `理由 ${i + 1}`, body: words(70) })) }),
];
/** 上の並びの期待: id → [サイズ, 帯, merge, compact] */
export const EXPECT: Record<string, ["s" | "m" | "l", "a" | "b" | null, boolean, boolean]> = {
  h: ["m", null, false, false],
  n: ["s", "a", false, true],
  c1: ["s", "a", true, false],
  c2: ["s", "b", false, false],
  f: ["l", "a", false, false],
  r1: ["m", "b", false, false],
  r2: ["m", "a", false, false],
};


export async function setStyleAll(style: LpStyleId, color: unknown, extra: Record<string, unknown> = {}) {
  const base = pageDoc("styleAll");
  const doc = { ...base, theme: { ...base.theme, style, color, font: "style", ...extra } };
  const c = await openDb();
  await c.execute({ sql: "update lp_pages set draft = ?, published = null, published_at = null where id = ?", args: [JSON.stringify(doc), PAGE_ID.styleAll] });
  c.close();
}
